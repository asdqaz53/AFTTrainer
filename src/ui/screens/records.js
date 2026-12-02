// 기록 (설계 8.8): 최근 5주 달력, 최고 기록 목록, 운동별 무게 변화 그래프, 체중 추세, 지난 운동 목록
import { h, clear, card, chips } from '../components.js';
import { personalRecords } from '../../core/records.js';
import { placeLabel } from '../../core/profile.js';
import { addDays, weekStart } from '../../core/dates.js';
import { loadHistory, exerciseName } from '../history.js';
import { lineChart } from '../chart.js';
import { recordLabel } from './summary.js';
import { formatKoreanDate } from '../time.js';

function calendar(today, sessions) {
  const done = new Set(sessions.filter((s) => s.completedAt).map((s) => s.date));
  const start = addDays(weekStart(today), -28);
  const grid = h('div', { class: 'cal', role: 'grid', 'aria-label': '최근 5주 운동한 날' });
  for (const d of ['월', '화', '수', '목', '금', '토', '일']) grid.appendChild(h('span', { class: 'cal-head', text: d }));
  for (let i = 0; i < 35; i++) {
    const day = addDays(start, i);
    const cls = ['cal-day'];
    if (done.has(day)) cls.push('on');
    if (day === today) cls.push('today');
    if (day > today) cls.push('future');
    grid.appendChild(h('span', { class: cls.join(' '), dataset: { calDay: day }, 'aria-label': `${day}${done.has(day) ? ' 운동함' : ''}`, text: String(Number(day.slice(8))) }));
  }
  return grid;
}

// 운동별 세션마다 본 세트 무게 (같은 세션은 가장 무거운 본 세트)
function weightSeries(sessions, id) {
  const pts = [];
  for (const s of sessions.filter((x) => x.completedAt)) {
    for (const it of s.items || []) {
      if (it.exerciseId !== id || it.skipped) continue;
      const kgs = (it.sets || []).filter((x) => !x.warmup && x.done && typeof x.targetKg === 'number').map((x) => (typeof x.kg === 'number' ? x.kg : x.targetKg));
      if (kgs.length) pts.push({ x: s.date, y: Math.max(...kgs) });
    }
  }
  return pts.sort((a, b) => (a.x < b.x ? -1 : 1));
}

export async function render(ctx) {
  const today = ctx.today();
  const hist = await loadHistory(ctx.store);
  const rec = personalRecords({ sessions: hist.sessions, mockTests: hist.mockTests });
  const root = h('main', { class: 'screen', dataset: { screen: 'records' } }, h('h1', { text: '기록' }));

  root.appendChild(card(h('h2', { text: '최근 5주' }), calendar(today, hist.sessions)));

  const keys = Object.keys(rec).filter((k) => !k.startsWith('aft:'));
  root.appendChild(card(h('h2', { text: '최고 기록' }),
    keys.length
      ? h('ul', { class: 'list', dataset: { prList: '' } }, ...keys.map((k) => h('li', { class: 'list-item' }, h('span', { class: 'pr-badge', text: '' }), h('span', { class: 'grow', text: recordLabel(ctx, k, rec[k].value) }), h('span', { class: 'muted small', text: formatKoreanDate(rec[k].date) }))))
      : h('p', { class: 'muted', dataset: { prList: '' }, text: '운동을 두 번 이상 하면 최고 기록이 쌓여요.' })));

  // 운동별 그래프
  const ids = [...new Set(hist.sessions.flatMap((s) => (s.items || []).filter((i) => (i.sets || []).some((x) => typeof x.targetKg === 'number' && x.done)).map((i) => i.exerciseId)))];
  if (ids.length) {
    let pick = ids[0];
    const chartBox = h('div');
    const drawChart = () => {
      const pts = weightSeries(hist.sessions, pick);
      const best = rec[`kg:${pick}`];
      clear(chartBox).appendChild(lineChart(pts, { unit: 'kg', highlight: best ? pts.find((p) => p.x === best.date) : null }));
    };
    drawChart();
    root.appendChild(card(h('h2', { text: '무게 변화' }),
      chips(ids.map((id) => ({ value: id, label: exerciseName(ctx, id) })), pick, { label: '운동 고르기', onChange: (v) => { pick = v; drawChart(); } }),
      chartBox, h('p', { class: 'muted small', text: '큰 점이 최고 기록이에요.' })));
  }

  const logs = hist.bodyLogs;
  if (logs.length >= 2) {
    const wcard = card(h('h2', { text: '체중' }), lineChart(logs.map((l) => ({ x: l.date, y: l.weightKg })), { unit: 'kg' }));
    wcard.querySelector('[data-chart]').removeAttribute('data-chart');
    root.appendChild(wcard);
  }

  const recent = hist.sessions.filter((s) => s.completedAt).slice(-10).reverse();
  root.appendChild(card(h('h2', { text: '지난 운동' }),
    recent.length
      ? h('ul', { class: 'list' }, ...recent.map((s) => h('li', { class: 'list-item' },
        h('div', { class: 'grow' }, h('p', { text: `${formatKoreanDate(s.date)} · ${s.mode === 'mockAft' ? '모의 AFT' : s.slotName || s.slotId || '운동'}` }), h('p', { class: 'muted small', text: placeLabel(s.place, ctx.profile) })))))
      : h('p', { class: 'muted', text: '아직 끝낸 운동이 없어요.' })));
  return root;
}
