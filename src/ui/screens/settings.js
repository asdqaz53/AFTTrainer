// 설정 (설계 8.9, 8.6): 프로필, 헬스장·기구, 세팅 메모, 자세 확인, 알림, 화면, 백업, 전체 삭제
import { h, clear, button, chips, card, numberInput, confirmDialog, toast } from '../components.js';
import { validateProfile, placeLabel } from '../../core/profile.js';
import { exerciseName } from '../history.js';
import { VERSION } from '../../version.js';

function toggleRow(ctx, key, label, desc, { onEnable } = {}) {
  return h('div', { class: 'stack', dataset: { setting: key } },
    h('div', { class: 'row' }, h('div', { class: 'grow' }, h('p', { text: label }), desc ? h('p', { class: 'muted small', text: desc }) : null)),
    chips([{ value: 'off', label: '끔' }, { value: 'on', label: '켬' }], ctx.settings[key] ? 'on' : 'off', {
      label,
      onChange: async (v) => {
        const on = v === 'on';
        if (on && onEnable) await onEnable();
        await ctx.saveSettings({ [key]: on });
      },
    }));
}

function gymEditor(ctx, gym, onDone) {
  const name = h('input', { class: 'input', 'aria-label': '헬스장 이름', value: gym ? gym.name : '', maxlength: '30', placeholder: '예: 학교 앞 헬스장' });
  let equipment = gym ? [...gym.equipment] : [];
  const err = h('div', { class: 'error' });
  return h('section', { class: 'card', dataset: { gymEditor: gym ? gym.id : 'new' } },
    h('label', { class: 'stack' }, h('span', { class: 'field-label', text: '헬스장 이름' }), name),
    h('p', { class: 'field-label', text: '있는 기구' }),
    chips(ctx.data.equipment.map((e) => ({ value: e.id, label: e.name })), equipment, { multi: true, label: '기구', onChange: (v) => { equipment = v; } }),
    err,
    h('div', { class: 'btn-row' },
      button('취소', { onTap: () => onDone(null) }),
      button('저장', { variant: 'action', onTap: () => {
        const n = name.value.trim();
        if (!n) { err.textContent = '헬스장 이름을 적어 주세요'; return; }
        onDone({ id: gym ? gym.id : `g${Date.now().toString(36)}`, name: n, equipment });
      } })));
}

function profileEditor(ctx, onDone) {
  const p = ctx.profile;
  const height = numberInput({ label: '키', unit: 'cm', min: 100, max: 250, value: p.heightCm });
  const birth = numberInput({ label: '출생연도', unit: '년', min: 1940, max: 2020, value: p.birthYear });
  let sex = p.sex;
  let standard = p.standard;
  let days = p.daysPerWeek;
  let year = p.enlistTarget ? p.enlistTarget.year : null;
  let month = p.enlistTarget ? p.enlistTarget.month : null;
  const y0 = Number(ctx.today().slice(0, 4));
  const err = h('div', { class: 'error' });
  return h('section', { class: 'card', dataset: { profileEditor: '' } },
    height.el, birth.el,
    h('p', { class: 'field-label', text: '성별' }),
    chips([{ value: 'M', label: '남성' }, { value: 'F', label: '여성' }], sex, { label: '성별', onChange: (v) => { sex = v; } }),
    h('p', { class: 'field-label', text: '입대 예정 (둘 다 비우면 미정)' }),
    chips([y0, y0 + 1, y0 + 2, y0 + 3].map((y) => ({ value: y, label: `${y}년` })), year, { label: '입대 연도', onChange: (v) => { year = v; } }),
    chips(Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `${i + 1}월` })), month, { label: '입대 달', onChange: (v) => { month = v; } }),
    button('입대 미정으로', { variant: 'ghost', onTap: () => { year = null; month = null; err.textContent = '미정으로 저장해요 (2028년 3월로 가정)'; } }),
    h('p', { class: 'field-label', text: '목표 기준' }),
    chips([{ value: 'combat', label: '전투 350점' }, { value: 'general', label: '일반 300점' }], standard, { label: '목표 기준', onChange: (v) => { standard = v; } }),
    h('p', { class: 'field-label', text: '주 운동 횟수' }),
    chips([3, 4, 5].map((d) => ({ value: d, label: `${d}회` })), days, { label: '주 운동 횟수', onChange: (v) => { days = v; } }),
    err,
    h('div', { class: 'btn-row' },
      button('취소', { onTap: () => onDone(null) }),
      button('저장', { variant: 'action', onTap: () => {
        const hr = height.read();
        const br = birth.read();
        if (!hr.ok || !br.ok || !Number.isInteger(br.value)) return;
        if ((year && !month) || (!year && month)) { err.textContent = '입대 연도와 달을 둘 다 골라 주세요'; return; }
        if (year && `${year}-${String(month).padStart(2, '0')}` < ctx.today().slice(0, 7)) { err.textContent = '지난 달은 고를 수 없어요'; return; }
        const next = { ...p, heightCm: hr.value, birthYear: br.value, sex, standard, daysPerWeek: days, enlistTarget: year ? { year, month } : null };
        const v = validateProfile(next);
        if (!v.ok) { err.textContent = v.errors.join(', '); return; }
        onDone(next);
      } })));
}

export async function render(ctx) {
  const root = h('main', { class: 'screen', dataset: { screen: 'settings' } });
  const notes = await ctx.store.list('setupNotes');
  let editing = null; // 'profile' | gymId | 'new'

  const draw = () => {
    clear(root);
    const p = ctx.profile;
    root.appendChild(h('h1', { text: '설정' }));

    // 프로필
    const prof = card(h('div', { class: 'card-title' }, h('h2', { text: '프로필' })),
      h('p', { text: `키 ${p.heightCm} cm · ${p.birthYear}년생 · ${p.sex === 'M' ? '남성' : '여성'}` }),
      h('p', { text: `입대 ${p.enlistTarget ? `${p.enlistTarget.year}년 ${p.enlistTarget.month}월` : '미정 (2028년 3월 가정)'} · ${p.standard === 'combat' ? '전투 350점' : '일반 300점'} · 주 ${p.daysPerWeek}회` }));
    if (editing === 'profile') {
      prof.appendChild(profileEditor(ctx, async (next) => { if (next) { await ctx.saveProfile(next); toast('저장했어요'); } editing = null; draw(); }));
    } else {
      prof.appendChild(button('프로필 수정', { onTap: () => { editing = 'profile'; draw(); } }));
    }
    root.appendChild(prof);

    // 헬스장
    const gyms = card(h('h2', { text: '헬스장과 기구' }));
    for (const g of p.gyms) {
      if (editing === g.id) {
        gyms.appendChild(gymEditor(ctx, g, async (next) => {
          if (next) await ctx.saveProfile({ ...ctx.profile, gyms: ctx.profile.gyms.map((x) => (x.id === g.id ? next : x)) });
          editing = null; draw();
        }));
        continue;
      }
      gyms.appendChild(h('div', { class: 'list-item', dataset: { gym: g.id } },
        h('div', { class: 'grow' }, h('p', { text: g.name }), h('p', { class: 'muted small', text: `기구 ${g.equipment.length}개` })),
        button('수정', { onTap: () => { editing = g.id; draw(); } }),
        p.gyms.length > 1 ? button('삭제', { variant: 'danger', onTap: async () => {
          const ok = await confirmDialog('이 헬스장을 지울까요?', { ok: '지우기', danger: true, detail: '세팅 메모와 지난 운동 기록은 남아요. 기록에는 "삭제된 헬스장"으로 보여요.' });
          if (!ok) return;
          const rest = ctx.profile.gyms.filter((x) => x.id !== g.id);
          await ctx.saveProfile({ ...ctx.profile, gyms: rest, lastPlace: ctx.profile.lastPlace === g.id ? rest[0].id : ctx.profile.lastPlace });
          draw();
        } }) : null));
    }
    if (editing === 'new') {
      gyms.appendChild(gymEditor(ctx, null, async (next) => {
        if (next) await ctx.saveProfile({ ...ctx.profile, gyms: [...ctx.profile.gyms, next] });
        editing = null; draw();
      }));
    } else {
      gyms.appendChild(button('헬스장 추가', { onTap: () => { editing = 'new'; draw(); } }));
    }
    root.appendChild(gyms);

    // 세팅 메모
    const memo = card(h('h2', { text: '기구 세팅 메모' }));
    if (!notes.filter((n) => n.text).length) memo.appendChild(h('p', { class: 'muted', text: '운동 화면에서 기구마다 의자 높이 같은 메모를 남길 수 있어요.' }));
    const byGym = {};
    for (const n of notes.filter((x) => x.text)) (byGym[n.gymId] = byGym[n.gymId] || []).push(n);
    for (const gid of Object.keys(byGym)) {
      memo.appendChild(h('h3', { text: placeLabel(gid, p) }));
      for (const n of byGym[gid]) memo.appendChild(h('div', { class: 'memo-strip' }, h('span', { class: 'tag', text: exerciseName(ctx, n.exerciseId) }), h('span', { class: 'text', text: n.text })));
    }
    root.appendChild(memo);

    root.appendChild(card(h('h2', { text: '바벨 운동' }),
      h('p', { class: 'muted small', text: '트랩바·벤치·스쿼트·데드리프트는 운동 기간과 자세 확인이 둘 다 되어야 열려요.' }),
      button('바벨 운동 자세 확인', { onTap: () => ctx.navigate('formcheck') })));

    // 알림 (8.6)
    const s = ctx.settings;
    const testSound = () => { ctx.alerts.unlockAudio(); ctx.alerts.restDone({ id: `test-${Date.now()}`, nextLabel: '알림 시험' }); };
    root.appendChild(card(h('h2', { text: '알림' }),
      h('p', { class: 'muted small', text: '휴식이 끝나면 이어폰으로 짧은 소리와 팝업으로 알려요.' }),
      h('div', { class: 'stack', dataset: { setting: 'alertSound' } },
        h('p', { text: '알림음' }),
        chips([{ value: 'none', label: '끔' }, { value: 'beep-1', label: '소리 1' }, { value: 'beep-2', label: '소리 2' }, { value: 'beep-3', label: '소리 3' }], s.alertSound, { label: '알림음', onChange: (v) => ctx.saveSettings({ alertSound: v }) }),
        button('들어 보기', { onTap: testSound })),
      toggleRow(ctx, 'systemNotify', '시스템 알림', '앱이 뒤에 있을 때(영상 앱을 볼 때) 휴대폰 알림으로 알려요', {
        onEnable: async () => {
          try { if (window.Notification && window.Notification.permission === 'default') await window.Notification.requestPermission(); } catch { /* 지원 안 함 */ }
          if (!window.Notification || window.Notification.permission !== 'granted') toast('알림 권한이 없어 앱 안 팝업과 소리로만 알려요');
        },
      }),
      toggleRow(ctx, 'voiceGuide', '음성 안내', '러닝 구간이 바뀔 때 "2분 걷기, 시속 5.5"처럼 읽어 줘요'),
      toggleRow(ctx, 'vibration', '진동', '기본은 꺼져 있어요')));

    root.appendChild(card(h('h2', { text: '화면' }),
      h('div', { class: 'stack', dataset: { setting: 'theme' } }, h('p', { text: '화면 밝기' }),
        chips([{ value: 'dark', label: '어둡게' }, { value: 'light', label: '밝게' }], s.theme, { label: '화면 밝기', onChange: (v) => ctx.saveSettings({ theme: v }) })),
      toggleRow(ctx, 'wakeLock', '운동 중 화면 꺼짐 방지', '세션 화면에서만 켜져요'),
      toggleRow(ctx, 'reducedMotion', '동작 줄이기', '동작 그림을 움직이지 않고 자세 몇 장으로 보여 줘요')));

    root.appendChild(card(h('h2', { text: '기록 지키기' }),
      h('p', { class: 'muted small', text: '기록은 이 휴대폰에만 있어요. 폰을 바꾸기 전과 일주일에 한 번 백업해 두세요.' }),
      button('백업 내보내기·불러오기', { onTap: () => ctx.navigate('backup') }),
      button('폰 바꿀 때 (도움말)', { variant: 'ghost', onTap: () => ctx.navigate('help') })));

    root.appendChild(card(h('h2', { text: '데이터 전체 삭제' }),
      h('p', { class: 'muted small', text: '모든 기록을 지우고 처음 상태로 돌아가요. 먼저 백업해 두세요.' }),
      button('모든 기록 지우기', { variant: 'danger', onTap: async () => {
        const first = await confirmDialog('모든 기록을 지울까요?', { ok: '다음', danger: true, detail: '지운 기록은 되돌릴 수 없어요. 백업을 먼저 내보냈는지 확인하세요.' });
        if (!first) return;
        const second = await confirmDialog('정말 지울까요?', { ok: '모두 지우기', danger: true });
        if (!second) return;
        try {
          await ctx.store.replaceAll({ profile: null, bodyLogs: [], checkIns: [], sessions: [], exerciseStates: [], mockTests: [], setupNotes: [], settings: { ...ctx.settings, lastBackupAt: null, firstUseAt: ctx.today(), splitScreenTipShown: false } });
          await ctx.store.clear('snapshots');
          await ctx.store.saveCurrentSession(null);
        } catch (e) {
          toast(`지우지 못했어요: ${e.message}`);
          return;
        }
        ctx.settings = { ...ctx.settings, lastBackupAt: null, firstUseAt: ctx.today(), splitScreenTipShown: false };
        ctx.profile = null;
        ctx.navigate('onboarding');
      } })));
    root.appendChild(h('p', { class: 'muted small center', text: `버전 ${VERSION}` }));
  };
  draw();
  return root;
}

