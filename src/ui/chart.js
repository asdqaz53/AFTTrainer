// 인라인 SVG 꺾은선 그래프 (설계 8.8). 외부 라이브러리 없음. points: [{x:'YYYY-MM-DD', y:number}]
import { daysBetween } from '../core/dates.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs) => {
  const e = document.createElementNS(NS, tag);
  for (const k of Object.keys(attrs)) e.setAttribute(k, String(attrs[k]));
  return e;
};

export function lineChart(points, { unit = '', highlight = null, guide = null, lowerIsBetter = false } = {}) {
  const W = 320;
  const H = 160;
  const P = { l: 36, r: 10, t: 12, b: 22 };
  const wrap = document.createElement('div');
  wrap.className = 'chart';
  wrap.dataset.chart = '';
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `그래프 ${points.length}개 기록` });
  wrap.appendChild(svg);
  if (!points.length) return wrap;
  const ys = points.map((p) => p.y).concat(guide != null ? [guide] : []);
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  if (lo === hi) { lo -= 1; hi += 1; }
  const span = Math.max(1, daysBetween(points[0].x, points[points.length - 1].x));
  const px = (p) => P.l + (points.length === 1 ? (W - P.l - P.r) / 2 : (daysBetween(points[0].x, p.x) / span) * (W - P.l - P.r));
  const py = (y) => {
    const f = (y - lo) / (hi - lo);
    return H - P.b - (lowerIsBetter ? 1 - f : f) * (H - P.t - P.b);
  };
  svg.appendChild(el('line', { x1: P.l, y1: H - P.b, x2: W - P.r, y2: H - P.b, class: 'axis' }));
  if (guide != null) svg.appendChild(el('line', { x1: P.l, y1: py(guide), x2: W - P.r, y2: py(guide), class: 'axis', 'stroke-dasharray': '4 4' }));
  const t1 = el('text', { x: 2, y: py(hi) + 4 });
  t1.textContent = `${hi}${unit}`;
  const t2 = el('text', { x: 2, y: py(lo) + 4 });
  t2.textContent = `${lo}${unit}`;
  svg.append(t1, t2);
  svg.appendChild(el('polyline', { points: points.map((p) => `${px(p).toFixed(1)},${py(p.y).toFixed(1)}`).join(' '), class: 'line' }));
  for (const p of points) {
    const c = el('circle', { cx: px(p).toFixed(1), cy: py(p.y).toFixed(1), r: highlight && highlight.x === p.x && highlight.y === p.y ? 6 : 3, class: 'pt' });
    svg.appendChild(c);
  }
  const d1 = el('text', { x: P.l, y: H - 4 });
  d1.textContent = points[0].x.slice(5);
  const d2 = el('text', { x: W - P.r - 30, y: H - 4 });
  d2.textContent = points[points.length - 1].x.slice(5);
  svg.append(d1, d2);
  return wrap;
}
