// 러닝 (설계 8.5): 구간 타이머, 구간이 바뀔 때 소리·음성·알림, 처음 한 번 화면 분할 안내
import { h, clear, button, confirmDialog } from '../components.js';
import { currentSegment } from '../../core/timer.js';
import { formatDuration } from '../../core/units.js';
import { segmentsDistanceKm } from '../../core/running.js';
import { currentIndex } from '../workout.js';
import { holdWakeLock } from '../wakelock.js';

function splitTip(ctx, onDone) {
  const back = h('div', { class: 'modal-back', role: 'dialog', 'aria-modal': 'true' });
  back.appendChild(h('div', { class: 'modal' },
    h('h2', { text: '영상 보면서 달릴 때: 화면 분할' }),
    h('p', { text: '최근 앱 버튼을 누르고 영상 앱 아이콘을 길게 눌러 "분할 화면으로 열기"를 고르세요. 위에 영상, 아래에 이 앱을 두면 구간 알림을 가장 확실하게 받을 수 있어요.' }),
    h('p', { class: 'muted small', text: '앱이 뒤로 가 있으면 휴대폰이 알림을 늦게 보낼 수 있어요.' }),
    button('알겠어요', { variant: 'action', size: 'xl', block: true, onTap: async () => { back.remove(); await ctx.saveSettings({ splitScreenTipShown: true }); onDone(); } })));
  document.body.appendChild(back);
}

// 달린 거리: 끝난 구간 전체 + 지금 구간의 지난 시간만큼
export function coveredKm(segments, startedAt, nowMs) {
  const cur = currentSegment(segments, startedAt, nowMs);
  if (cur.done) return segmentsDistanceKm(segments);
  const doneSegs = segments.slice(0, cur.index);
  const seg = segments[cur.index];
  const part = { sec: seg.sec - cur.remainingSec, kmh: seg.kmh };
  return segmentsDistanceKm([...doneSegs, part]);
}

export async function render(ctx) {
  const session = await ctx.store.currentSession();
  const root = h('main', { class: 'screen full', dataset: { screen: 'running' } });
  if (!session) { ctx.router.replace('home'); return root; }
  const item = session.items[currentIndex(session)];
  if (!item || item.kind !== 'cardio' || !item.run) { ctx.router.replace('session'); return root; }
  const segs = item.run.segments;
  let lastIdx = null;
  let timer = null;

  const save = () => ctx.store.saveCurrentSession(session).catch(() => {});
  let stopped = false;
  const stop = (finished) => {
    if (stopped) return;
    stopped = true;
    const now = ctx.now();
    item.coveredKm = item.runStartedAt ? (finished ? segmentsDistanceKm(segs) : coveredKm(segs, item.runStartedAt, now)) : 0;
    item.sets.forEach((s) => { s.done = true; });
    save().then(() => ctx.navigate('session'));
  };

  function draw() {
    clear(root);
    root.appendChild(h('div', { class: 'topbar' },
      button('그만 달리기', { variant: 'ghost', onTap: async () => {
        if (!item.runStartedAt) { ctx.navigate('session'); return; }
        if (await confirmDialog('러닝을 여기서 끝낼까요?', { ok: '끝내기', detail: '달린 만큼만 기록해요.' })) stop(false);
      } }),
      h('span', { class: 'status', text: item.run.distanceKm ? `약 ${item.run.distanceKm.toFixed(1)} km` : '' })));
    if (!item.runStartedAt) {
      root.append(
        h('h1', { text: item.outdoor ? '야외 달리기' : '러닝머신' }),
        h('ul', { class: 'list' }, ...segs.map((s) => h('li', { class: 'list-item' }, h('span', { class: 'grow', text: s.label }), h('span', { text: formatDuration(s.sec) }), s.kmh ? h('span', { class: 'muted', text: `시속 ${s.kmh}` }) : null))),
        h('div', { class: 'spacer' }),
        h('div', { class: 'thumb-zone' }, button('시작', { variant: 'action', size: 'xl', block: true, onTap: () => {
          ctx.alerts.unlockAudio();
          item.runStartedAt = ctx.now();
          save();
          draw();
        } })));
      return;
    }
    const cur = currentSegment(segs, item.runStartedAt, ctx.now());
    lastIdx = cur.index;
    const seg = segs[cur.index];
    const next = segs[cur.index + 1];
    root.append(
      h('p', { class: 'muted', text: `구간 ${cur.index + 1}/${segs.length}` }),
      h('h1', { dataset: { segLabel: '' }, text: seg.label }),
      h('div', { class: 'num-xl', dataset: { segLeft: String(cur.remainingSec) }, text: formatDuration(cur.remainingSec) }),
      seg.kmh ? h('p', { class: 'num-m', text: `시속 ${seg.kmh}` }) : null,
      next ? h('p', { class: 'muted', text: `다음: ${next.label} ${formatDuration(next.sec)}${next.kmh ? ` · 시속 ${next.kmh}` : ''}` }) : h('p', { class: 'muted', text: '마지막 구간이에요' }),
      h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.round(((cur.index + (seg.sec - cur.remainingSec) / seg.sec) / segs.length) * 100)}%` } })),
      h('div', { class: 'spacer' }),
      h('div', { class: 'thumb-zone' }, button('다 달렸어요', { variant: 'action', size: 'xl', block: true, onTap: async () => {
        if (await confirmDialog('러닝을 끝낼까요?', { ok: '끝내기', detail: '지금까지 달린 거리를 기록해요.' })) stop(false);
      } })));
  }

  function tick() {
    if (!item.runStartedAt) return;
    const cur = currentSegment(segs, item.runStartedAt, ctx.now());
    if (cur.done) {
      ctx.alerts.message({ id: `run-end-${session.id}`, title: '러닝 끝', body: '수고했어요. 어땠는지 알려 주세요' });
      stop(true);
      return;
    }
    if (cur.index !== lastIdx) {
      const seg = segs[cur.index];
      ctx.alerts.segmentChange({ id: `seg-${session.id}-${cur.index}`, label: seg.label, sec: seg.sec, kmh: seg.kmh });
      lastIdx = cur.index;
      draw();
      return;
    }
    lastIdx = cur.index;
    const left = root.querySelector('[data-seg-left]');
    if (left) { left.dataset.segLeft = String(cur.remainingSec); left.textContent = formatDuration(cur.remainingSec); }
  }

  draw();
  if (!ctx.settings.splitScreenTipShown && !item.outdoor) splitTip(ctx, () => {});
  timer = setInterval(tick, 250);
  const release = holdWakeLock(ctx);
  const onVis = () => tick();
  document.addEventListener('visibilitychange', onVis);
  ctx.cleanup = () => { clearInterval(timer); release(); document.removeEventListener('visibilitychange', onVis); };
  return root;
}
