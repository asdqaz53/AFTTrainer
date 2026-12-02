// 운동 진행 (설계 8.0-5·6·7, 8.4): 전체 화면, 위는 읽는 정보, 아래 엄지 영역에 세트 완료·피드백
import { h, clear, button, chips, toast, banner, confirmDialog, closeToasts } from '../components.js';
import { daysBetween } from '../../core/dates.js';
import { remainingSec } from '../../core/timer.js';
import { formatDuration } from '../../core/units.js';
import { personalRecords, newRecords } from '../../core/records.js';
import { suggestAlternative } from '../../core/substitutes.js';
import { SETUP_NOTE_MAX } from '../../store/schema.js';
import { playPose } from '../../anim/figure.js';
import { loadHistory } from '../history.js';
import { holdWakeLock } from '../wakelock.js';
import { byIdOf, currentIndex, nextSetIndex, displayId, restSecFor, buildItemFor, finishSession, hasWork } from '../workout.js';


const FEEDBACK = [
  { value: 'easy', label: '쉬웠어요', sub: '2회+ 더', variant: 'easy' },
  { value: 'ok', label: '적당해요', sub: '1~2회', variant: 'ok' },
  { value: 'hard', label: '힘들었어요', sub: '겨우 함', variant: 'hard' },
];

function recordKey(item, ex) {
  const id = displayId(item);
  if (ex.unit === 'sec') return { key: `sec:${id}`, unit: '초' };
  if (ex.increment === 'bodyweight') return { key: `reps:${id}`, unit: '회' };
  return { key: `kg:${id}`, unit: 'kg' };
}

export async function render(ctx) {
  const session = await ctx.store.currentSession();
  if (!session) { ctx.router.replace('home'); return h('main', { class: 'screen full', dataset: { screen: 'session' } }); }
  if (session.mode === 'mockAft') { ctx.router.replace('mock'); return h('main', { class: 'screen full', dataset: { screen: 'session' } }); }
  const hist = await loadHistory(ctx.store);
  const notes = Object.fromEntries((await ctx.store.list('setupNotes')).map((n) => [n.key, n]));
  const records = personalRecords({ sessions: hist.sessions, mockTests: hist.mockTests });
  const byId = byIdOf(ctx);
  const root = h('main', { class: 'screen full', dataset: { screen: 'session' } });
  const ui = { player: null, timer: null, panel: null, memoOpen: false, infoOpen: false, editReps: false };
  const reduced = () => ctx.settings.reducedMotion || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const save = () => ctx.store.saveCurrentSession(session).catch(() => toast('저장하지 못했어요. 진행은 화면에 남아 있어요'));

  // 세트 번호는 한 가지로: 준비 세트는 "준비 n/m", 본 세트는 "세트 n/m" (본 세트만 센다)
  function setText(item, si) {
    const warm = item.sets.filter((s) => s.warmup).length;
    const s = item.sets[si];
    if (!s) return '세트 끝';
    return s.warmup ? `준비 ${si + 1}/${warm}` : `세트 ${si - warm + 1}/${item.sets.length - warm}`;
  }
  function targetText(set) {
    const reps = set.targetSec != null ? `${set.targetSec}초` : `${set.targetReps}회`;
    return typeof set.targetKg === 'number' ? `${set.targetKg} kg × ${reps}` : reps;
  }

  // 휴식 타이머 (U-06): 시작 시각 + 길이로 남은 시간을 계산한다. 다음 세트의 무게·횟수를 같이 보여 준다
  function startRest(item, setIdx) {
    const idx = currentIndex(session);
    const next = nextSetIndex(item);
    const ex = byId[displayId(item)] || byId[item.exerciseId];
    session.rest = {
      id: `rest-${session.id}-${idx}-${setIdx}`,
      startedAt: ctx.now(),
      durationSec: restSecFor(ctx, item, setIdx),
      nextLabel: `${ex.name} · ${targetText(item.sets[next])} (${setText(item, next)})`,
    };
  }
  function endRest(alert) {
    if (!session.rest) return;
    if (alert) ctx.alerts.restDone({ id: session.rest.id, nextLabel: session.rest.nextLabel });
    session.rest = null;
    save();
    draw();
  }
  function tick() {
    if (!session.rest) return;
    const left = remainingSec(session.rest, ctx.now());
    const num = root.querySelector('[data-remaining]');
    if (num) { num.dataset.remaining = String(left); num.textContent = formatDuration(left); }
    if (left <= 0) endRest(true);
  }

  function setDone() {
    const idx = currentIndex(session);
    const item = session.items[idx];
    const si = nextSetIndex(item);
    if (si >= item.sets.length) return;
    item.sets[si].done = true;
    const last = nextSetIndex(item) >= item.sets.length;
    if (!last) startRest(item, si);
    // 최고 기록: 모든 본 세트를 마친 뒤 비교 (K-01, K-03)
    if (last) {
      const nr = newRecords({ ...session, items: [item] }, { sessions: hist.sessions, mockTests: hist.mockTests });
      const ex = byId[item.exerciseId];
      const k = recordKey(item, ex).key;
      const hit = nr.find((r) => r.key === k);
      if (hit) item.newRecord = hit;
    }
    save();
    draw();
    toast(`${setText(item, si)} 완료`, { action: { label: '되돌리기', onTap: () => {
      if (!alive || item.finished) return;
      item.sets[si].done = false;
      delete item.newRecord;
      session.rest = null;
      save();
      draw();
    } } });
  }

  // 운동 끝내기(피드백·건너뛰기·다 했어요)도 5초 동안 되돌릴 수 있다 (설계 8.0-4)
  function finishItem(patch) {
    const idx = currentIndex(session);
    const item = session.items[idx];
    const before = JSON.parse(JSON.stringify(item));
    Object.assign(item, patch, { finished: true });
    session.rest = null;
    ui.panel = null;
    ui.memoOpen = false;
    ui.infoOpen = false;
    ui.editReps = false;
    save();
    draw();
    const fb = FEEDBACK.find((f) => f.value === patch.feedback);
    const msg = patch.skipped ? '건너뛰었어요' : fb ? `${fb.label}로 기록했어요` : '다음 운동으로 넘어갔어요';
    toast(msg, { action: { label: '되돌리기', onTap: () => {
      if (!alive) return;
      session.items[idx] = before;
      save();
      draw();
    } } });
  }

  let finishing = false;
  async function finishAll() {
    if (finishing) return;
    finishing = true;
    alive = false;
    closeToasts();
    if (!hasWork(session)) {
      await ctx.store.saveCurrentSession(null);
      ctx.flash = '한 운동이 없어서 기록하지 않았어요';
      ctx.navigate('home');
      return;
    }
    let result;
    try {
      result = await finishSession(ctx, session, hist);
    } catch (e) {
      finishing = false;
      alive = true;
      toast(`저장하지 못했어요. 다시 눌러 주세요 (${e.message})`);
      return;
    }
    ctx.lastSummary = { ...result, notices: session.notices || [] };
    ctx.navigate('summary');
  }

  async function discard() {
    const ok = await confirmDialog('오늘 운동을 기록 없이 취소할까요?', { ok: '기록 없이 취소', danger: true, detail: '한 세트도 기록에 남지 않고, 주간 횟수에도 들어가지 않아요.' });
    if (!ok) return;
    alive = false;
    closeToasts();
    await ctx.store.saveCurrentSession(null);
    ctx.navigate('home');
  }

  async function quit() {
    const back = h('div', { class: 'modal-back', role: 'dialog', 'aria-modal': 'true' });
    const close = () => back.remove();
    back.appendChild(h('div', { class: 'modal' },
      h('h2', { text: '운동을 그만할까요?' }),
      h('p', { class: 'muted', text: '나중에 이어서 하거나, 여기까지 한 것만 기록하거나, 기록 없이 취소할 수 있어요.' }),
      button('나중에 이어서', { block: true, onTap: () => { close(); ctx.navigate('home'); } }),
      button('여기서 끝내기', { block: true, onTap: () => { close(); finishAll(); } }),
      button('기록 없이 취소', { variant: 'danger', block: true, onTap: () => { close(); discard(); } }),
      button('계속하기', { variant: 'action', size: 'xl', block: true, onTap: close })));
    document.body.appendChild(back);
  }

  function skipPanel(item) {
    const box = h('section', { class: 'card', dataset: { skip: '' } }, h('h3', { text: '왜 건너뛰나요?' }));
    if (ui.panel && ui.panel.alt) {
      const alt = byId[ui.panel.alt];
      box.append(
        h('p', { text: `대신 ${alt.name} 어때요?` }),
        h('div', { class: 'btn-row' },
          button('이걸로 바꾸기', { variant: 'action', onTap: () => {
            const idx = currentIndex(session);
            const alt = buildItemFor(ctx, hist.states, ui.panel.alt, item);
            // 이미 한 본 세트는 남기고, 대체 운동을 바로 뒤에 넣는다
            if (item.sets.some((x) => x.done && !x.warmup)) {
              Object.assign(item, { finished: true, skipped: 'busy', partial: true });
              session.items.splice(idx + 1, 0, alt);
            } else {
              session.items[idx] = alt;
            }
            ui.panel = null;
            save();
            draw();
          } }),
          button('그냥 건너뛰기', { onTap: () => finishItem({ skipped: 'busy' }) })));
      return box;
    }
    if (ui.panel && ui.panel.noAlt) box.appendChild(h('p', { class: 'muted', text: '지금 바꿀 만한 운동이 없어요.' }));
    box.appendChild(h('div', { class: 'btn-row' },
      button('기구 사용 중', { onTap: () => {
        const gym = ctx.profile.gyms.find((g) => g.id === session.place);
        const alt = suggestAlternative(item.exerciseId, session.items.map((i) => i.exerciseId), {
          exercisesById: byId, equipment: session.place === 'home' ? [] : gym ? gym.equipment : [],
          unlockCtx: { p1WeeksDone: Math.max(0, Math.floor(daysBetween(ctx.profile.startDate, session.date) / 7)), formChecked: ctx.profile.formChecked || {} },
          excludeIds: [], excludeJoints: session.excludedJoints || [],
        });
        ui.panel = alt ? { alt } : { noAlt: true };
        if (!alt) { finishItem({ skipped: 'busy' }); return; }
        draw();
      } }),
      button('아픔', { variant: 'danger', onTap: () => { toast('아프면 무리하지 마세요. 계속 아프면 진료를 받아 보세요'); finishItem({ skipped: 'pain' }); } }),
      button('시간 없음', { onTap: () => finishItem({ skipped: 'time' }) })));
    box.appendChild(button('취소', { variant: 'ghost', block: true, onTap: () => { ui.panel = null; draw(); } }));
    return box;
  }

  function memoRow(item) {
    const gymId = session.place;
    const key = `${gymId}|${item.exerciseId}`;
    const note = notes[key];
    if (ui.memoOpen) {
      const ta = h('textarea', { class: 'input', 'aria-label': '세팅 메모', maxlength: String(SETUP_NOTE_MAX), placeholder: '예: 의자 4번, 손잡이 2칸' });
      ta.value = note ? note.text : '';
      return h('div', { class: 'stack' }, ta, h('div', { class: 'btn-row' },
        button('취소', { onTap: () => { ui.memoOpen = false; draw(); } }),
        button('메모 저장', { variant: 'action', onTap: async () => {
          const text = ta.value.trim().slice(0, SETUP_NOTE_MAX);
          const obj = { schemaVersion: 1, key, gymId, exerciseId: item.exerciseId, text };
          await ctx.store.put('setupNotes', obj);
          notes[key] = obj;
          ui.memoOpen = false;
          draw();
        } })));
    }
    return h('div', { class: 'memo-strip' },
      h('span', { class: 'tag', text: '메모' }),
      h('span', { class: 'text', text: note && note.text ? note.text : '기구 세팅을 적어 두면 다음에 보여요' }),
      button('메모', { variant: 'ghost', onTap: () => { ui.memoOpen = true; draw(); } }));
  }

  function infoPanel(ex) {
    const q = encodeURIComponent(`${ex.name} 자세`);
    return h('section', { class: 'card', dataset: { info: '' } },
      h('h3', { text: '핵심 포인트' }), h('ul', { class: 'stack' }, ...ex.cues.map((c) => h('li', { text: c }))),
      h('h3', { text: '흔한 실수' }), h('ul', { class: 'stack' }, ...ex.mistakes.map((c) => h('li', { text: c }))),
      h('p', { text: `호흡: ${ex.breathing}` }),
      h('p', { class: 'muted', text: `기구: ${ex.setup}` }),
      h('a', { href: `https://www.youtube.com/results?search_query=${q}`, target: '_blank', rel: 'noopener noreferrer', class: 'btn btn-ghost' }, '영상으로 더 보기 (인터넷 필요)'));
  }

  function figure(ex) {
    const box = h('div', { class: reduced() ? 'figure-box static' : 'figure-box', dataset: { figure: ex.id } });
    const pose = ex.anim ? ctx.data.poses.find((p) => p.id === ex.anim) : null;
    if (!pose) {
      box.appendChild(h('p', { class: 'muted center', text: '동작 그림이 아직 없어요. 아래 주의점을 보세요.' }));
      return box;
    }
    if (ui.player) ui.player.stop();
    ui.player = playPose(box, pose, ctx.data.skeleton, { reducedMotion: reduced(), muscles: ex.muscles, speed: ui.speed || 1 });
    if (reduced()) return box;
    const player = ui.player;
    const pauseBtn = button(ui.paused ? '재생' : '일시정지', { variant: 'ghost', onTap: () => {
      ui.paused = !ui.paused;
      if (ui.paused) player.pause(); else player.resume();
      pauseBtn.firstChild.textContent = ui.paused ? '재생' : '일시정지';
    } });
    const speedBtn = button(ui.speed === 0.5 ? '1배' : '0.5배', { variant: 'ghost', onTap: () => {
      ui.speed = ui.speed === 0.5 ? 1 : 0.5;
      player.setSpeed(ui.speed);
      speedBtn.firstChild.textContent = ui.speed === 0.5 ? '1배' : '0.5배';
    } });
    if (ui.paused) player.pause();
    return h('div', { class: 'stack' }, box, h('div', { class: 'btn-row' }, pauseBtn, speedBtn));
  }

  function strengthView(item) {
    const ex = byId[displayId(item)] || byId[item.exerciseId];
    const base = byId[item.exerciseId];
    const si = nextSetIndex(item);
    const finishedSets = si >= item.sets.length;
    const set = item.sets[Math.min(si, item.sets.length - 1)];
    const { key, unit } = recordKey(item, base);
    const prev = records[key];
    const els = [];
    if (session.place !== 'home') els.push(memoRow(item));
    els.push(figure(ex));
    els.push(h('div', { class: 'card-title' },
      h('h2', { dataset: { exName: '' }, text: ex.name }),
      item.newRecord ? h('span', { class: 'pr-badge new', text: `최고 기록! ${item.newRecord.value}${unit}` })
        : prev ? h('span', { class: 'pr-badge', text: `최고 ${prev.value}${unit}` }) : null));
    if (item.replaced) els.push(h('p', { class: 'muted small', text: `${byId[item.replaced].name} 대신` }));
    if (item.firstAtGym) els.push(banner('info', '이 헬스장에서 처음 쓰는 기구예요. 가볍게 시작해서 맞추세요'));
    if (item.safetyConfirm) els.push(banner('warn', '벤치프레스는 안전바를 가슴보다 조금 아래에 걸거나 보조자와 함께 하세요', button('확인했어요', { onTap: async () => {
      await ctx.saveProfile({ ...ctx.profile, benchSafetyConfirmedAt: session.date });
      item.safetyConfirm = false;
      save();
      draw();
    } })));
    if (item.sore) els.push(h('p', { class: 'muted small', text: '근육통이 있어 무게를 20% 낮췄어요' }));
    const big = h('div', { class: 'row' });
    if (typeof set.targetKg === 'number') big.append(h('span', { class: 'num-xl', text: String(set.targetKg) }), h('span', { class: 'unit', text: 'kg' }));
    if (set.targetSec != null) big.append(h('span', { class: typeof set.targetKg === 'number' ? 'num-m' : 'num-xl', text: String(set.targetSec) }), h('span', { class: 'unit', text: '초' }));
    else big.append(h('span', { class: typeof set.targetKg === 'number' ? 'num-m' : 'num-xl', text: `${typeof set.targetKg === 'number' ? '× ' : ''}${set.targetReps}` }), h('span', { class: 'unit', text: '회' }));
    els.push(big);
    const label = finishedSets ? '세트 끝' : set.warmup ? `${setText(item, si)} (가볍게)` : setText(item, si);
    const dots = h('div', { class: 'dots', 'aria-label': label });
    item.sets.forEach((s, i) => dots.appendChild(h('i', { class: `dot${s.done ? ' done' : i === si ? ' now' : ''}` })));
    els.push(h('div', { class: 'row' }, h('span', { dataset: { setLabel: '' }, class: 'muted', text: label }), dots));
    els.push(h('div', { class: 'btn-row' },
      button(ui.infoOpen ? '주의점 닫기' : '주의점', { variant: 'ghost', onTap: () => { ui.infoOpen = !ui.infoOpen; draw(); } }),
      button('건너뛰기', { variant: 'ghost', onTap: () => { ui.panel = ui.panel ? null : {}; draw(); } })));
    if (ui.infoOpen) els.push(infoPanel(ex));
    if (ui.panel) ui.sheetContent = skipPanel(item);

    // 못 채운 세트 고치기 (설계 6.4: 세트 체크 = 목표 성공, 못 채운 세트는 실제 횟수로 고친다)
    const lastDone = [...item.sets].map((s, i) => [s, i]).filter(([s]) => s.done && !s.warmup).pop();
    if (lastDone && ui.editReps) {
      const [s] = lastDone;
      const target = s.targetSec != null ? s.targetSec : s.targetReps;
      const values = [];
      const step = s.targetSec != null ? 5 : 1;
      const lo = s.targetSec != null ? 0 : Math.max(0, target - 10);
      const hi = target + (s.targetSec != null ? 30 : 5);
      for (let v = lo; v <= hi; v += step) values.push(v);
      ui.sheetContent = h('section', { class: 'stack' }, h('p', { text: '방금 세트를 실제로 몇 번 했나요?' }),
        chips(values.map((v) => ({ value: v, label: `${v}${s.targetSec != null ? '초' : '회'}` })), typeof s.reps === 'number' ? s.reps : target, {
          label: '실제 횟수',
          onChange: (v) => { if (s.targetSec != null) s.sec = v; else s.reps = v; delete item.newRecord; save(); ui.editReps = false; draw(); },
        }), button('닫기', { variant: 'ghost', block: true, onTap: () => { ui.editReps = false; draw(); } }));
    }

    const zone = h('div', { class: 'thumb-zone' });
    if (!finishedSets) {
      zone.appendChild(button('세트 완료', { variant: 'action', size: 'xl', block: true, onTap: setDone }));
      if (lastDone) zone.appendChild(button('방금 세트 횟수 고치기', { variant: 'ghost', block: true, onTap: () => { ui.editReps = !ui.editReps; draw(); } }));
    } else {
      els.push(h('p', { class: 'center', text: '마지막 세트, 어땠나요?' }));
      zone.appendChild(h('div', { class: 'btn-row', dataset: { feedback: '' } }, ...FEEDBACK.map((f) => button(f.label, {
        variant: f.variant, size: 'xl', sub: f.sub, attrs: { 'aria-pressed': 'false' }, onTap: () => finishItem({ feedback: f.value }),
      }))));
      zone.appendChild(h('div', { class: 'btn-row' },
        button('횟수 고치기', { variant: 'ghost', onTap: () => { ui.editReps = !ui.editReps; draw(); } }),
        button('피드백 없이', { variant: 'ghost', onTap: () => finishItem({ feedback: null }) })));
    }
    return { body: els, zone };
  }

  function simpleView(item, label, sub) {
    const ex = byId[item.exerciseId];
    const els = [figure(ex), h('h2', { dataset: { exName: '' }, text: ex.name }), h('p', { class: 'muted', text: sub })];
    if (ui.infoOpen) els.push(infoPanel(ex));
    els.push(button(ui.infoOpen ? '주의점 닫기' : '주의점', { variant: 'ghost', onTap: () => { ui.infoOpen = !ui.infoOpen; draw(); } }));
    const zone = h('div', { class: 'thumb-zone' },
      button(label, { variant: 'action', size: 'xl', block: true, onTap: () => { item.sets.forEach((s) => { s.done = true; }); finishItem({}); } }),
      button('건너뛰기', { variant: 'ghost', block: true, onTap: () => finishItem({ skipped: 'time' }) }));
    return { body: els, zone };
  }

  function cardioView(item) {
    const ex = byId[item.exerciseId];
    const run = item.run;
    const els = [figure(ex), h('h2', { dataset: { exName: '' }, text: item.outdoor ? '야외 달리기' : ex.name })];
    if (run) {
      els.push(h('ul', { class: 'list' }, ...run.segments.map((s) => h('li', { class: 'list-item' },
        h('span', { class: 'grow', text: s.label }), h('span', { text: formatDuration(s.sec) }), s.kmh ? h('span', { class: 'muted', text: `시속 ${s.kmh}` }) : null))));
      if (run.distanceKm) els.push(h('p', { class: 'muted', text: `약 ${run.distanceKm.toFixed(1)} km` }));
    }
    const ran = item.sets.some((s) => s.done);
    const zone = h('div', { class: 'thumb-zone' });
    if (!ran) {
      zone.appendChild(button('러닝 시작', { variant: 'action', size: 'xl', block: true, onTap: () => ctx.navigate('running') }));
      zone.appendChild(button('다 했어요', { block: true, onTap: () => { item.sets.forEach((s) => { s.done = true; }); save(); draw(); } }));
      zone.appendChild(button('건너뛰기', { variant: 'ghost', block: true, onTap: () => finishItem({ skipped: 'time' }) }));
    } else {
      zone.appendChild(h('p', { class: 'muted small center', text: '오늘 달리기, 어땠나요?' }));
      zone.appendChild(h('div', { class: 'btn-row', dataset: { feedback: '' } }, ...FEEDBACK.map((f) => button(f.label, { variant: f.variant, size: 'xl', sub: f.value === 'easy' ? '여유 있음' : f.value === 'ok' ? '할 만함' : '벅참', attrs: { 'aria-pressed': 'false' }, onTap: () => finishItem({ feedback: f.value }) }))));
    }
    return { body: els, zone };
  }

  function restView() {
    const r = session.rest;
    const left = remainingSec(r, ctx.now());
    return [
      h('div', { class: 'spacer' }),
      h('div', { class: 'stack center', dataset: { screenRest: '' } },
        h('p', { class: 'muted', text: '쉬는 시간' }),
        h('div', { class: 'num-xl', dataset: { remaining: String(left) }, text: formatDuration(left) }),
        h('p', { text: `다음: ${r.nextLabel}` })),
      h('div', { class: 'spacer' }),
      h('div', { class: 'thumb-zone' }, h('div', { class: 'btn-row' },
        button('+30초', { size: 'xl', onTap: () => { r.durationSec += 30; save(); tick(); } }),
        button('바로 시작', { variant: 'action', size: 'xl', onTap: () => endRest(false) }))),
    ];
  }

  function draw() {
    if (ui.player) { ui.player.stop(); ui.player = null; }
    if (ui.sheet) { ui.sheet.remove(); ui.sheet = null; }
    ui.sheetContent = null;
    clear(root);
    const idx = currentIndex(session);
    const total = session.items.length;
    const item = session.items[idx];
    const minutes = Math.floor((ctx.now() - (session.startedAt || ctx.now())) / 60000);
    const setInfo = item && item.kind !== 'warmup' && item.kind !== 'cardio' && item.sets.length > 1 && nextSetIndex(item) < item.sets.length ? ` · ${setText(item, nextSetIndex(item))}` : '';
    root.appendChild(h('div', { class: 'topbar' },
      button('그만하기', { variant: 'ghost', onTap: quit }),
      h('span', { class: 'status', text: `운동 ${Math.min(idx + 1, total)}/${total}${setInfo} · ${minutes}분` })));
    if (session.notices && session.notices.length && idx <= 2) {
      for (const n of session.notices) if (/병원|통증|쉬었어요|가벼운 날|회복/.test(n)) root.appendChild(banner(/병원|통증/.test(n) ? 'warn' : 'info', n));
    }
    if (!item) {
      root.append(h('h1', { text: '오늘 운동을 다 했어요' }), h('div', { class: 'spacer' }),
        h('div', { class: 'thumb-zone' }, button('운동 끝내기', { variant: 'action', size: 'xl', block: true, onTap: finishAll })));
      return;
    }
    if (session.rest) {
      root.classList.add('resting');
      root.append(...restView());
      return;
    }
    root.classList.remove('resting');
    let view;
    if (item.kind === 'warmup') view = simpleView(item, '다 했어요', item.exerciseId === 'march_in_place' ? '제자리 걷기 5분 (러닝머신 걷기도 좋아요)' : '다리 앞뒤 흔들기 양쪽 10회씩 2번');
    else if (item.kind === 'cardio') view = cardioView(item);
    else view = strengthView(item);
    root.append(...view.body, h('div', { class: 'spacer' }), view.zone);
    // 건너뛰기·횟수 고치기는 엄지가 닿는 아래쪽 창으로 띄운다
    if (ui.sheetContent) {
      ui.sheet = h('div', { class: 'modal-back', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'modal sheet' }, ui.sheetContent));
      document.body.appendChild(ui.sheet);
    }
    if (ui.infoOpen) {
      const info = root.querySelector('[data-info]');
      if (info && info.scrollIntoView) info.scrollIntoView({ block: 'start' });
    }
  }

  let alive = true;
  draw();

  // 화면에 붙은 뒤: 타이머, Wake Lock, 화면 복귀 처리
  ui.timer = setInterval(tick, 250);
  const releaseLock = holdWakeLock(ctx);
  const onVis = () => tick();
  document.addEventListener('visibilitychange', onVis);
  ctx.cleanup = () => {
    clearInterval(ui.timer);
    if (ui.player) ui.player.stop();
    document.removeEventListener('visibilitychange', onVis);
    releaseLock();
    if (ui.sheet) ui.sheet.remove();
    alive = false;
  };
  return root;
}


