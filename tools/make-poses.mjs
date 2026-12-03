// 포즈 데이터 생성기 (개발용). 손·발 목표 위치로 팔다리 각도를 2관절 IK로 계산해 src/data/poses.json을 쓴다.
// 각도 규칙은 src/anim/pose.js와 같다: 방향 φ는 아래 0°, 앞(+x) 90°, 위 180°.
// 실행: node tools/make-poses.mjs   → 결과는 tools/pose-gallery.html에서 눈으로 확인한다.
import { writeFileSync, readFileSync } from 'node:fs';

const skeleton = JSON.parse(readFileSync(new URL('../src/data/skeleton.json', import.meta.url), 'utf8'));
const B = skeleton.bones;
const RAD = Math.PI / 180;
const r1 = (x) => Math.round(x * 10) / 10;
const norm = (a) => { let x = ((a + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return x; };
const dirTo = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]) / RAD;
const step = (p, len, phi) => [p[0] + len * Math.sin(phi * RAD), p[1] + len * Math.cos(phi * RAD)];

// 2관절 IK. bend = +1이면 둘째 뼈가 첫째보다 φ가 큼(팔꿈치 굽힘), -1이면 작음(무릎 굽힘)
function ik(root, target, a, b, bend) {
  let d = Math.hypot(target[0] - root[0], target[1] - root[1]);
  d = Math.min(Math.max(d, Math.abs(a - b) + 1e-6), a + b - 1e-6);
  const alpha = dirTo(root, target);
  const beta = Math.acos((a * a + d * d - b * b) / (2 * a * d)) / RAD;
  const phi1 = bend > 0 ? alpha - beta : alpha + beta;
  const mid = step(root, a, phi1);
  const phi2 = dirTo(mid, target);
  return [phi1, phi2];
}

// k: {t, trunk, neck?, base:[x,y], arm:{shoulder,elbow}|{hand:[x,y]}, leg:{hip,knee,ankle}|{foot:[x,y], footDir},
//     arm2?, leg2?}  arm2/leg2는 반대쪽(화면 안쪽) 팔다리. 없으면 가까운 쪽과 겹친다.
function solveArm(arm, neck, torsoDown) {
  if (!arm.hand) return { shoulder: arm.shoulder, elbow: arm.elbow };
  const [ua, fa] = ik(neck, arm.hand, B.upperArm, B.forearm, +1);
  return { shoulder: norm(ua - torsoDown), elbow: norm(fa - ua) };
}
function solveLeg(leg, hip, torsoDown) {
  if (!leg.foot) return { hip: leg.hip, knee: leg.knee, ankle: leg.ankle };
  const [th, sh] = ik(hip, leg.foot, B.thigh, B.shin, -1);
  return { hip: norm(th - torsoDown), knee: norm(th - sh), ankle: norm((leg.footDir == null ? 90 : leg.footDir) - sh - 90) };
}
function frame(k) {
  const trunk = k.trunk;
  const torsoUp = 180 - trunk;
  const torsoDown = -trunk;
  const hip = k.base;
  const neck = step(hip, B.torso, torsoUp);
  const a = solveArm(k.arm, neck, torsoDown);
  const l = solveLeg(k.leg, hip, torsoDown);
  const angles = { trunk: r1(trunk), neck: r1(k.neck || 0), shoulder: r1(a.shoulder), elbow: r1(a.elbow), hip: r1(l.hip), knee: r1(l.knee), ankle: r1(l.ankle) };
  if (k.arm2) { const a2 = solveArm(k.arm2, neck, torsoDown); angles.shoulder2 = r1(a2.shoulder); angles.elbow2 = r1(a2.elbow); }
  if (k.leg2) { const l2 = solveLeg(k.leg2, hip, torsoDown); angles.hip2 = r1(l2.hip); angles.knee2 = r1(l2.knee); angles.ankle2 = r1(l2.ankle); }
  return { t: k.t, angles, base: { x: r1(hip[0]), y: r1(hip[1]) } };
}

const G = 170; // 바닥 y
const STAND = [100, G - B.thigh - B.shin];
const P = [];
const pose = (id, durationMs, equipment, kfs) => P.push({ id, durationMs, equipment, keyframes: kfs.map(frame) });
const standLeg = { foot: [100, G], footDir: 90 };

pose('march_in_place', 1200, ['floor'], [
  { t: 0, trunk: 0, base: STAND, arm: { shoulder: 45, elbow: 80 }, leg: { hip: 0, knee: 0, ankle: 0 },
    arm2: { shoulder: -20, elbow: 40 }, leg2: { hip: 75, knee: 85, ankle: 0 } },
  { t: 0.5, trunk: 0, base: STAND, arm: { shoulder: -20, elbow: 40 }, leg: { hip: 75, knee: 85, ankle: 0 },
    arm2: { shoulder: 45, elbow: 80 }, leg2: { hip: 0, knee: 0, ankle: 0 } },
]);
pose('dynamic_stretch', 1800, ['floor'], [
  { t: 0, trunk: 0, base: STAND, arm: { shoulder: 80, elbow: 10 }, leg: { hip: -25, knee: 5, ankle: -10 }, leg2: { hip: 0, knee: 0, ankle: 0 } },
  { t: 0.5, trunk: 0, base: STAND, arm: { shoulder: 80, elbow: 10 }, leg: { hip: 75, knee: 5, ankle: 10 }, leg2: { hip: 0, knee: 0, ankle: 0 } },
]);
pose('bw_squat', 2400, ['floor'], [
  { t: 0, trunk: 0, base: STAND, arm: { shoulder: 90, elbow: 0 }, leg: standLeg },
  { t: 0.5, trunk: 35, base: [86, 131], arm: { shoulder: 125, elbow: 0 }, leg: standLeg },
]);
pose('goblet_squat', 2400, ['dumbbell', 'floor'], [
  { t: 0, trunk: 5, base: STAND, arm: { shoulder: 15, elbow: 135 }, leg: standLeg },
  { t: 0.5, trunk: 35, base: [86, 131], arm: { shoulder: 45, elbow: 130 }, leg: standLeg },
]);
pose('lunge', 2600, ['floor'], [
  { t: 0, trunk: 0, base: STAND, arm: { shoulder: 0, elbow: 0 }, leg: standLeg, leg2: standLeg },
  { t: 0.5, trunk: 0, base: [100, 132], arm: { shoulder: 0, elbow: 0 }, leg: { foot: [140, G], footDir: 90 }, leg2: { foot: [66, G], footDir: 40 } },
]);
pose('glute_bridge', 2400, ['floor'], [
  { t: 0, trunk: -90, base: [100, 162], arm: { shoulder: 0, elbow: 0 }, leg: { foot: [142, G - 2], footDir: 90 } },
  { t: 0.5, trunk: -119, base: [96, 136], arm: { shoulder: -29, elbow: 0 }, leg: { foot: [142, G - 2], footDir: 90 } },
]);
pose('dead_bug', 2400, ['floor'], [
  { t: 0, trunk: -90, base: [110, 162], arm: { shoulder: 90, elbow: 0 }, leg: { hip: 90, knee: 90, ankle: 0 },
    arm2: { shoulder: 90, elbow: 0 }, leg2: { hip: 90, knee: 90, ankle: 0 } },
  { t: 0.5, trunk: -90, base: [110, 162], arm: { shoulder: 165, elbow: 0 }, leg: { hip: 90, knee: 90, ankle: 0 },
    arm2: { shoulder: 90, elbow: 0 }, leg2: { hip: 15, knee: 5, ankle: 0 } },
]);
pose('bird_dog', 2600, ['floor'], [
  { t: 0, trunk: 75, base: [100, 130], arm: { hand: [148, G] }, leg: { foot: [62, G - 2], footDir: -40 },
    arm2: { hand: [148, G] }, leg2: { foot: [62, G - 2], footDir: -40 } },
  { t: 0.5, trunk: 75, base: [100, 130], arm: { shoulder: 165, elbow: 0 }, leg: { foot: [62, G - 2], footDir: -40 },
    arm2: { hand: [148, G] }, leg2: { hip: -15, knee: 0, ankle: -40 } },
]);
pose('plank', 3000, ['floor'], [
  { t: 0, trunk: 80, base: [100, 141], arm: { shoulder: 80, elbow: 90 }, leg: { hip: 0, knee: 0, ankle: -10 } },
  { t: 0.5, trunk: 80, neck: 8, base: [100, 141], arm: { shoulder: 80, elbow: 90 }, leg: { hip: 0, knee: 0, ankle: -10 } },
]);
const pushTopLeg = { hip: 0, knee: 0, ankle: -20 };
pose('pushup_standard', 2400, ['floor'], [
  { t: 0, trunk: 70, base: [90, 131], arm: { hand: [137, G] }, leg: pushTopLeg },
  { t: 0.5, trunk: 84, base: [97, 152], arm: { hand: [137, G] }, leg: pushTopLeg },
]);
pose('pushup_hand_release', 3200, ['floor'], [
  { t: 0, trunk: 70, base: [90, 131], arm: { hand: [137, G] }, leg: pushTopLeg },
  { t: 0.35, trunk: 88, base: [98, 158], arm: { hand: [137, G] }, leg: pushTopLeg },
  { t: 0.5, trunk: 88, base: [98, 158], arm: { shoulder: 178, elbow: 0 }, leg: pushTopLeg },
  { t: 0.65, trunk: 88, base: [98, 158], arm: { hand: [137, G] }, leg: pushTopLeg },
]);
pose('pushup_knee', 2400, ['floor'], [
  { t: 0, trunk: 70, base: [95, 133], arm: { hand: [142, G] }, leg: { hip: 40, knee: 60, ankle: -40 } },
  { t: 0.5, trunk: 82, base: [100, 148], arm: { hand: [142, G] }, leg: { hip: 30, knee: 60, ankle: -40 } },
]);
pose('pushup_incline', 2400, ['box', 'floor'], [
  { t: 0, trunk: 45, base: [80, 118], arm: { hand: [130, 130] }, leg: { hip: 0, knee: 0, ankle: -10 } },
  { t: 0.5, trunk: 55, base: [85, 124], arm: { hand: [130, 130] }, leg: { hip: 0, knee: 0, ankle: -10 } },
]);
pose('mountain_climber_slow', 2000, ['floor'], [
  { t: 0, trunk: 70, base: [90, 131], arm: { hand: [137, G] }, leg: pushTopLeg, leg2: { hip: 100, knee: 110, ankle: 0 } },
  { t: 0.5, trunk: 70, base: [90, 131], arm: { hand: [137, G] }, leg: { hip: 100, knee: 110, ankle: 0 }, leg2: pushTopLeg },
]);
// 앉은 머신 운동: 허벅지 수평, 정강이 수직
const seatedLeg = { hip: 80, knee: 90, ankle: 0 };
pose('leg_press', 2600, ['seat', 'platform'], [
  { t: 0, trunk: -50, base: [70, 130], arm: { shoulder: 10, elbow: 30 }, leg: { hip: 100, knee: 88, ankle: 43 } },
  { t: 0.5, trunk: -50, base: [70, 130], arm: { shoulder: 10, elbow: 30 }, leg: { hip: 75, knee: 10, ankle: 0 } },
]);
pose('leg_curl', 2200, ['seat'], [
  { t: 0, trunk: -5, base: [90, 120], arm: { shoulder: 30, elbow: 30 }, leg: { hip: 85, knee: 10, ankle: 0 } },
  { t: 0.5, trunk: -5, base: [90, 120], arm: { shoulder: 30, elbow: 30 }, leg: { hip: 85, knee: 100, ankle: 0 } },
]);
pose('db_rdl', 2600, ['dumbbell', 'floor'], [
  { t: 0, trunk: 0, base: STAND, arm: { shoulder: 0, elbow: 0 }, leg: standLeg },
  { t: 0.5, trunk: 75, base: [88, 95], arm: { shoulder: 75, elbow: 0 }, leg: standLeg },
]);
pose('leg_extension', 2200, ['seat'], [
  { t: 0, trunk: -5, base: [90, 120], arm: { shoulder: 30, elbow: 30 }, leg: { hip: 85, knee: 90, ankle: 0 } },
  { t: 0.5, trunk: -5, base: [90, 120], arm: { shoulder: 30, elbow: 30 }, leg: { hip: 85, knee: 5, ankle: 0 } },
]);
// 백익스텐션: 골반을 45도 패드에 걸고, 다리는 뒤로 고정. 상체만 접었다 편다
pose('back_extension', 2600, ['hyperext'], [
  { t: 0, trunk: 45, base: [110, 100], arm: { shoulder: 60, elbow: 140 }, leg: { hip: 0, knee: 0, ankle: 0 } },
  { t: 0.5, trunk: 135, base: [110, 100], arm: { shoulder: 60, elbow: 140 }, leg: { hip: 90, knee: 0, ankle: 0 } },
]);
// 트랩바 데드리프트: 팔은 수직으로 늘어뜨리고 무릎과 엉덩이를 같이 굽힌다
pose('trapbar_deadlift', 2600, ['trapbar', 'floor'], [
  { t: 0, trunk: 0, base: STAND, arm: { shoulder: 0, elbow: 0 }, leg: standLeg },
  { t: 0.5, trunk: 45, base: [90, 122], arm: { shoulder: 45, elbow: 0 }, leg: standLeg },
]);
pose('chest_press', 2400, ['seat'], [
  { t: 0, trunk: -10, base: [80, 120], arm: { shoulder: -55, elbow: 135 }, leg: { hip: 80, knee: 90, ankle: 0 } },
  { t: 0.5, trunk: -10, base: [80, 120], arm: { shoulder: 75, elbow: 5 }, leg: { hip: 80, knee: 90, ankle: 0 } },
]);
pose('shoulder_press', 2400, ['seat'], [
  { t: 0, trunk: -5, base: [80, 120], arm: { shoulder: 15, elbow: 150 }, leg: seatedLeg },
  { t: 0.5, trunk: -5, base: [80, 120], arm: { shoulder: 170, elbow: 3 }, leg: seatedLeg },
]);
pose('lat_pulldown', 2400, ['seat', 'cable'], [
  { t: 0, trunk: -10, base: [90, 120], arm: { shoulder: 165, elbow: 3 }, leg: { hip: 80, knee: 90, ankle: 0 } },
  { t: 0.5, trunk: -10, base: [90, 120], arm: { shoulder: 0, elbow: 140 }, leg: { hip: 80, knee: 90, ankle: 0 } },
]);
pose('seated_row', 2400, ['seat', 'cable_low'], [
  { t: 0, trunk: -5, base: [70, 140], arm: { shoulder: 83, elbow: 0 }, leg: { hip: 75, knee: 20, ankle: 20 } },
  { t: 0.5, trunk: -5, base: [70, 140], arm: { shoulder: -55, elbow: 130 }, leg: { hip: 75, knee: 20, ankle: 20 } },
]);
pose('treadmill', 800, ['treadmill'], [
  { t: 0, trunk: 8, base: [100, 90], arm: { shoulder: 40, elbow: 90 }, leg: { hip: -20, knee: 30, ankle: -10 },
    arm2: { shoulder: -40, elbow: 90 }, leg2: { hip: 55, knee: 80, ankle: 10 } },
  { t: 0.5, trunk: 8, base: [100, 90], arm: { shoulder: -40, elbow: 90 }, leg: { hip: 55, knee: 80, ankle: 10 },
    arm2: { shoulder: 40, elbow: 90 }, leg2: { hip: -20, knee: 30, ankle: -10 } },
]);
pose('shuttle_farmers', 900, ['floor'], [
  { t: 0, trunk: 20, base: [100, 92], arm: { shoulder: 60, elbow: 90 }, leg: { hip: -25, knee: 40, ankle: -20 },
    arm2: { shoulder: -50, elbow: 90 }, leg2: { hip: 70, knee: 95, ankle: 10 } },
  { t: 0.5, trunk: 20, base: [100, 92], arm: { shoulder: -50, elbow: 90 }, leg: { hip: 70, knee: 95, ankle: 10 },
    arm2: { shoulder: 60, elbow: 90 }, leg2: { hip: -25, knee: 40, ankle: -20 } },
]);
pose('bike', 1200, ['bike'], [
  { t: 0, trunk: 30, base: [90, 110], arm: { shoulder: 60, elbow: 20 }, leg: { hip: 75, knee: 110, ankle: 0 }, leg2: { hip: 35, knee: 35, ankle: 0 } },
  { t: 0.25, trunk: 30, base: [90, 110], arm: { shoulder: 60, elbow: 20 }, leg: { hip: 55, knee: 70, ankle: 10 }, leg2: { hip: 55, knee: 80, ankle: -10 } },
  { t: 0.5, trunk: 30, base: [90, 110], arm: { shoulder: 60, elbow: 20 }, leg: { hip: 35, knee: 35, ankle: 0 }, leg2: { hip: 75, knee: 110, ankle: 0 } },
  { t: 0.75, trunk: 30, base: [90, 110], arm: { shoulder: 60, elbow: 20 }, leg: { hip: 55, knee: 80, ankle: -10 }, leg2: { hip: 55, knee: 70, ankle: 10 } },
]);

// 범위 검사
const bad = [];
for (const p of P) for (const k of p.keyframes) for (const [j, [lo, hi]] of Object.entries(skeleton.ranges)) {
  for (const key of [j, j + '2']) {
    const v = k.angles[key];
    if (v !== undefined && (v < lo || v > hi)) bad.push(`${p.id} t=${k.t} ${key}=${v}`);
  }
}
writeFileSync(new URL('../src/data/poses.json', import.meta.url), JSON.stringify(P, null, 1) + '\n');
console.log(`${P.length} poses written`);
if (bad.length) { console.log('OUT OF RANGE:\n' + bad.join('\n')); process.exitCode = 1; }
