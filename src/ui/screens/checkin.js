// 체크인 (설계 8.3): 기본값은 지난번 선택. Note8에서 스크롤 없이 한 화면에 들어오게 줄마다 한 줄로 둔다.
import { h, clear, button, chips, numberInput, banner, confirmDialog } from '../components.js';
import { defaultCheckIn, MUSCLES, JOINTS, GYM_MINUTES, HOME_MINUTES } from '../../core/checkin.js';
import { loadHistory, lastCheckIn, plan } from '../history.js';
import { JOINT_NAMES } from '../../core/planner.js';

const MUSCLE_NAMES = { chest: '가슴', back: '등', shoulders: '어깨', arms: '팔', core: '코어', legs: '다리' };

// 근육통·관절 통증: 평소에는 [없음] [있어요]만 보이고, 있어요를 누르면 부위가 펼쳐진다
function partsField(field, label, all, names, selected, onChange, danger) {
  // 빨간색은 아픈 부위에만. "없음"은 매일 누르는 정상 답이라 평범한 색
  let open = selected.length > 0;
  let sel = [...selected];
  const box = h('div', { class: 'stack', dataset: { field } });
  const draw = () => {
    clear(box);
    box.appendChild(h('div', { class: 'row' },
      h('span', { class: 'field-label grow', text: label }),
      chips([{ value: 'none', label: '없음' }, { value: 'some', label: '있어요' }], open ? 'some' : 'none', {
        label,
        onChange: (v) => { open = v === 'some'; if (!open) { sel = []; onChange(sel); } draw(); },
      })));
    if (open) box.appendChild(chips(all.map((p) => ({ value: p, label: names[p] })), sel, { multi: true, danger, label: `${label} 부위`, onChange: (v) => { sel = v; onChange(sel); } }));
  };
  draw();
  return box;
}

function rowField(field, label, control) {
  return h('div', { class: 'row', dataset: { field } }, h('span', { class: 'field-label', text: label }), h('div', { class: 'grow' }, control));
}

export async function render(ctx) {
  // 뒤로 가기로 체크인에 와도 진행 중 운동을 새 루틴으로 덮지 않는다
  if (await ctx.store.currentSession()) {
    ctx.router.replace('session');
    return h('main', { class: 'screen full', dataset: { screen: 'checkin' } });
  }
  const today = ctx.today();
  const hist = await loadHistory(ctx.store);
  const p = ctx.profile;
  const ci = { ...defaultCheckIn(lastCheckIn(hist), p), id: `c-${today}-${ctx.now().toString(36)}`, date: today };
  const root = h('main', { class: 'screen full checkin', dataset: { screen: 'checkin' } });
  const minutesBox = h('div');
  const msg = h('div');
  const weight = numberInput({ label: '체중 (선택)', unit: 'kg', min: 30, max: 250 });

  const drawMinutes = () => {
    const options = ci.place === 'home' ? HOME_MINUTES : GYM_MINUTES;
    if (!options.includes(ci.minutes)) ci.minutes = ci.place === 'home' ? 30 : 60;
    clear(minutesBox).appendChild(chips(options.map((m) => ({ value: m, label: `${m}분` })), ci.minutes, { label: '시간', onChange: (v) => { ci.minutes = v; } }));
  };
  drawMinutes();

  const places = [...p.gyms.map((g) => ({ value: g.id, label: g.name })), { value: 'home', label: '집' }];

  async function makeRoutine() {
    const wText = weight.input.value.trim();
    let w = null;
    if (wText) {
      const r = weight.read();
      if (!r.ok) return;
      w = r.value;
    }
    let result = plan(ctx, hist, ci);
    if (!result.session) { clear(msg).appendChild(banner('warn', result.notices[0] || '루틴을 만들 수 없어요')); return; }
    if (result.session.mode === 'mockAft') {
      const yes = await confirmDialog('오늘은 모의 AFT 날이에요', { ok: '모의 AFT 하기', cancel: '오늘은 일반 운동', detail: '4주마다 AFT 5종목을 재서 점수가 오르는지 봐요. 오늘 컨디션이 안 좋으면 다음으로 미뤄도 돼요.' });
      if (!yes) result = plan(ctx, hist, ci, { declineMock: true });
    }
    try {
      await ctx.store.put('checkIns', { schemaVersion: 1, ...ci, ...(w != null ? { weightKg: w } : {}) });
      if (w != null) {
        const old = hist.bodyLogs.find((b) => b.date === today);
        await ctx.store.put('bodyLogs', { schemaVersion: 1, ...(old || {}), date: today, weightKg: w });
      }
      if (p.lastPlace !== ci.place) await ctx.saveProfile({ ...p, lastPlace: ci.place });
      for (const st of Object.values(result.stateUpdates)) await ctx.store.put('exerciseStates', st);
      const session = { ...result.session, startedAt: ctx.now(), notices: result.notices, rest: null, excludedJoints: [...ci.pain], soreParts: [...ci.soreness] };
      await ctx.store.saveCurrentSession(session);
    } catch (e) {
      clear(msg).appendChild(banner('warn', `저장하지 못했어요: ${e.message}. 공간이 부족하면 백업을 먼저 내보내 주세요.`));
      return;
    }
    // 첫 운동 때 알림 권한을 묻는다 (설계 8.6). 거부해도 앱 안 팝업과 소리로 알린다
    try {
      if (ctx.settings.systemNotify && window.Notification && window.Notification.permission === 'default') await window.Notification.requestPermission();
    } catch { /* 지원 안 함 */ }
    // 뒤로 가기가 체크인으로 돌아오지 않게 바꾼다
    ctx.router.replace(result.session.mode === 'mockAft' ? 'mock' : 'session');
  }

  root.append(
    h('div', { class: 'topbar' }, button('닫기', { variant: 'ghost', onTap: () => ctx.navigate('home') }), h('span', { class: 'status', text: '운동 전 체크' })),
    rowField('place', '장소', chips(places, ci.place, { label: '장소', onChange: (v) => { ci.place = v; drawMinutes(); } })),
    rowField('condition', '컨디션', chips([{ value: 'good', label: '좋음' }, { value: 'ok', label: '보통' }, { value: 'tired', label: '피곤' }], ci.condition, { label: '컨디션', onChange: (v) => { ci.condition = v; } })),
    rowField('sleep', '잠', chips([{ value: 'good', label: '잘 잠' }, { value: 'poor', label: '못 잠' }], ci.sleep, { label: '잠', onChange: (v) => { ci.sleep = v; } })),
    partsField('soreness', '근육통', MUSCLES, MUSCLE_NAMES, ci.soreness, (v) => { ci.soreness = v; }, false),
    partsField('pain', '관절 통증', JOINTS, JOINT_NAMES, ci.pain, (v) => { ci.pain = v; }, true),
    rowField('minutes', '시간', minutesBox),
    h('div', { dataset: { field: 'weight' } }, weight.el),
    msg,
    h('div', { class: 'spacer' }),
    h('div', { class: 'thumb-zone' }, button('오늘 루틴 만들기', { variant: 'action', size: 'xl', block: true, onTap: makeRoutine })));
  return root;
}
