// SVG 졸라맨 그리기와 재생 (설계 7.1). DOM을 쓰므로 단위 테스트 대신 E-07이 확인한다.
import { interpolate, toPoints, staticFrames } from './pose.js';

const NS = 'http://www.w3.org/2000/svg';
const GROUND_Y = 172;

// 근육 → 색칠할 뼈
const MUSCLE_BONES = {
  legs: ['thigh', 'shin'],
  back: ['torso'],
  core: ['torso'],
  chest: ['torso', 'upperArm'],
  shoulders: ['upperArm'],
  arms: ['upperArm', 'forearm'],
};

function el(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const k of Object.keys(attrs)) e.setAttribute(k, String(attrs[k]));
  return e;
}

function line(a, b, cls) {
  return el('line', { x1: a.x.toFixed(2), y1: a.y.toFixed(2), x2: b.x.toFixed(2), y2: b.y.toFixed(2), class: cls });
}

function equipmentShapes(points, equipment) {
  const out = [];
  const ground = GROUND_Y; // 포즈 데이터는 바닥 y=170 기준으로 만든다 (tools/make-poses.mjs)
  const w = points.wrist;
  for (const eq of equipment || []) {
    switch (eq) {
      case 'floor':
        out.push(line({ x: 10, y: ground }, { x: 190, y: ground }, 'fig-eq'));
        break;
      case 'bench':
        out.push(el('rect', { x: points.hip.x - 45, y: points.hip.y + 4, width: 70, height: 8, rx: 2, class: 'fig-eq' }));
        out.push(line({ x: points.hip.x - 35, y: points.hip.y + 12 }, { x: points.hip.x - 35, y: ground }, 'fig-eq'));
        out.push(line({ x: points.hip.x + 15, y: points.hip.y + 12 }, { x: points.hip.x + 15, y: ground }, 'fig-eq'));
        break;
      case 'seat':
        out.push(el('rect', { x: points.hip.x - 14, y: points.hip.y + 4, width: 26, height: 7, rx: 2, class: 'fig-eq' }));
        out.push(line({ x: points.hip.x - 1, y: points.hip.y + 11 }, { x: points.hip.x - 1, y: ground }, 'fig-eq'));
        break;
      case 'barbell':
        out.push(el('circle', { cx: w.x, cy: w.y, r: 11, class: 'fig-eq' }));
        break;
      case 'trapbar':
        out.push(el('rect', { x: w.x - 14, y: w.y - 3, width: 28, height: 6, rx: 3, class: 'fig-eq' }));
        out.push(el('circle', { cx: w.x, cy: w.y, r: 10, class: 'fig-eq' }));
        break;
      case 'dumbbell':
        out.push(el('rect', { x: w.x - 7, y: w.y - 3, width: 14, height: 6, rx: 2, class: 'fig-eq' }));
        break;
      case 'cable':
        out.push(line({ x: w.x, y: w.y }, { x: points.shoulder.x + 30, y: 10 }, 'fig-eq fig-cable'));
        break;
      case 'cable_low':
        out.push(line({ x: w.x, y: w.y }, { x: 195, y: w.y }, 'fig-eq fig-cable'));
        break;
      case 'box':
        out.push(el('rect', { x: w.x - 16, y: w.y + 2, width: 32, height: Math.max(4, ground - w.y - 2), rx: 2, class: 'fig-eq' }));
        break;
      case 'platform': {
        const dx = points.toe.x - points.ankle.x;
        const dy = points.toe.y - points.ankle.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const nx = -uy * 4;
        const ny = ux * 4;
        out.push(line({ x: points.ankle.x - ux * 10 - nx, y: points.ankle.y - uy * 10 - ny }, { x: points.toe.x + ux * 10 - nx, y: points.toe.y + uy * 10 - ny }, 'fig-eq fig-plate'));
        break;
      }
      case 'hyperext': {
        // 45도 패드(골반~허벅지), 발목 롤러, 바닥까지 다리
        out.push(line({ x: points.hip.x - 2, y: points.hip.y + 7 }, { x: points.knee.x - 2, y: points.knee.y + 7 }, 'fig-eq fig-plate'));
        out.push(el('circle', { cx: points.ankle.x.toFixed(2), cy: (points.ankle.y + 6).toFixed(2), r: 5, class: 'fig-eq' }));
        out.push(line({ x: points.knee.x - 2, y: points.knee.y + 10 }, { x: points.knee.x - 2, y: ground }, 'fig-eq'));
        out.push(line({ x: points.ankle.x, y: points.ankle.y + 11 }, { x: points.ankle.x, y: ground }, 'fig-eq'));
        out.push(line({ x: points.ankle.x - 10, y: ground }, { x: points.knee.x + 10, y: ground }, 'fig-eq'));
        break;
      }
      case 'sled':
        out.push(el('rect', { x: w.x + 25, y: ground - 14, width: 30, height: 14, rx: 2, class: 'fig-eq' }));
        out.push(line(w, { x: w.x + 25, y: ground - 7 }, 'fig-eq fig-cable'));
        break;
      case 'treadmill':
        out.push(el('rect', { x: 30, y: ground, width: 140, height: 6, rx: 3, class: 'fig-eq' }));
        out.push(line({ x: 160, y: ground }, { x: 165, y: ground - 60 }, 'fig-eq'));
        break;
      case 'bike':
        out.push(el('circle', { cx: points.hip.x + 30, cy: ground - 12, r: 12, class: 'fig-eq' }));
        out.push(el('rect', { x: points.hip.x - 10, y: points.hip.y + 3, width: 20, height: 5, rx: 2, class: 'fig-eq' }));
        break;
      default:
        break;
    }
  }
  return out;
}

export function renderFigure(svgEl, points, equipment, { muscles = [] } = {}) {
  const hl = new Set();
  for (const m of muscles) for (const b of MUSCLE_BONES[m] || []) hl.add(b);
  const cls = (bone) => (hl.has(bone) ? 'fig-bone fig-hl' : 'fig-bone');
  while (svgEl.firstChild) svgEl.removeChild(svgEl.firstChild);
  if (!svgEl.getAttribute('viewBox')) svgEl.setAttribute('viewBox', '0 0 200 200');
  for (const s of equipmentShapes(points, equipment)) svgEl.appendChild(s);
  // 반대쪽 팔다리를 먼저, 흐리게 그린다 (가까운 쪽이 위에 겹친다)
  const far = (bone) => `${cls(bone)} fig-far`;
  svgEl.appendChild(line(points.hip, points.knee2, far('thigh')));
  svgEl.appendChild(line(points.knee2, points.ankle2, far('shin')));
  svgEl.appendChild(line(points.ankle2, points.toe2, far('foot')));
  svgEl.appendChild(line(points.shoulder, points.elbow2, far('upperArm')));
  svgEl.appendChild(line(points.elbow2, points.wrist2, far('forearm')));
  svgEl.appendChild(line(points.hip, points.knee, cls('thigh')));
  svgEl.appendChild(line(points.knee, points.ankle, cls('shin')));
  svgEl.appendChild(line(points.ankle, points.toe, cls('foot')));
  svgEl.appendChild(line(points.hip, points.neck, cls('torso')));
  svgEl.appendChild(line(points.shoulder, points.elbow, cls('upperArm')));
  svgEl.appendChild(line(points.elbow, points.wrist, cls('forearm')));
  svgEl.appendChild(el('circle', { cx: points.head.x.toFixed(2), cy: points.head.y.toFixed(2), r: 9, class: 'fig-head' }));
}

// 재생기. reducedMotion이면 키프레임을 나란히 보여 준다 (N-04, 설계 7.1)
export function playPose(container, pose, skeleton, { reducedMotion = false, muscles = [], speed = 1 } = {}) {
  while (container.firstChild) container.removeChild(container.firstChild);
  if (reducedMotion) {
    for (const f of staticFrames(pose)) {
      const svg = el('svg', { viewBox: '0 0 200 200', class: 'fig fig-static', role: 'img' });
      renderFigure(svg, toPoints(f.angles, f.base, skeleton), pose.equipment, { muscles });
      container.appendChild(svg);
    }
    return { stop() {}, pause() {}, resume() {}, setSpeed() {}, playing: false };
  }
  const svg = el('svg', { viewBox: '0 0 200 200', class: 'fig', role: 'img' });
  container.appendChild(svg);
  let raf = 0;
  let paused = false;
  let rate = speed;
  let t = 0;
  let last = null;
  const frame = (now) => {
    if (last !== null && !paused) t += (now - last) * rate;
    last = now;
    const f = interpolate(pose, t);
    renderFigure(svg, toPoints(f.angles, f.base, skeleton), pose.equipment, { muscles });
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  const ctl = {
    playing: true,
    stop() { cancelAnimationFrame(raf); ctl.playing = false; },
    pause() { paused = true; ctl.playing = false; },
    resume() { paused = false; ctl.playing = true; },
    setSpeed(r) { rate = r; },
  };
  return ctl;
}
