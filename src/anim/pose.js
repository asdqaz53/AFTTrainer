// 2D 졸라맨 포즈: 키프레임 보간과 관절 좌표 계산 (설계 7.1).
// 방향 φ는 "아래 = 0°, 앞(+x) = 90°, 위 = 180°"로 잰다. SVG는 y가 아래로 커진다.

export const ANGLE_KEYS = ['trunk', 'neck', 'shoulder', 'elbow', 'hip', 'knee', 'ankle'];

// [관절 a, 관절 b, 뼈 이름]: 두 관절 사이 거리가 그 뼈 길이다 (N-03)
export const BONE_PAIRS = [
  ['hip', 'neck', 'torso'],
  ['neck', 'head', 'head'],
  ['shoulder', 'elbow', 'upperArm'],
  ['elbow', 'wrist', 'forearm'],
  ['hip', 'knee', 'thigh'],
  ['knee', 'ankle', 'shin'],
  ['ankle', 'toe', 'foot'],
];

const RAD = Math.PI / 180;
const step = (p, len, phi) => ({ x: p.x + len * Math.sin(phi * RAD), y: p.y + len * Math.cos(phi * RAD) });

export function toPoints(angles, base, skeleton) {
  const b = skeleton.bones;
  const torsoUp = 180 - angles.trunk;
  const torsoDown = -angles.trunk;
  const hip = { x: base.x, y: base.y };
  const neck = step(hip, b.torso, torsoUp);
  const head = step(neck, b.head, torsoUp - angles.neck);
  const shoulder = { x: neck.x, y: neck.y };
  const upperArm = torsoDown + angles.shoulder;
  const elbow = step(shoulder, b.upperArm, upperArm);
  const wrist = step(elbow, b.forearm, upperArm + angles.elbow);
  const thigh = torsoDown + angles.hip;
  const knee = step(hip, b.thigh, thigh);
  const shin = thigh - angles.knee;
  const ankle = step(knee, b.shin, shin);
  const toe = step(ankle, b.foot, shin + 90 + angles.ankle);
  return { hip, neck, head, shoulder, elbow, wrist, knee, ankle, toe };
}

const smoothstep = (u) => u * u * (3 - 2 * u);

function lerpFrame(a, b, s) {
  const angles = {};
  for (const k of ANGLE_KEYS) angles[k] = a.angles[k] + (b.angles[k] - a.angles[k]) * s;
  return {
    angles,
    base: { x: a.base.x + (b.base.x - a.base.x) * s, y: a.base.y + (b.base.y - a.base.y) * s },
  };
}

function copyFrame(k) {
  const angles = {};
  for (const key of ANGLE_KEYS) angles[key] = k.angles[key];
  return { angles, base: { x: k.base.x, y: k.base.y } };
}

// 반복 재생: 마지막 키프레임 다음은 첫 키프레임 (N-02)
export function interpolate(pose, tMs) {
  const kfs = [...pose.keyframes].sort((a, b) => a.t - b.t);
  if (kfs.length === 1) return copyFrame(kfs[0]);
  const d = pose.durationMs;
  let phase = (((tMs % d) + d) % d) / d;
  if (phase < kfs[0].t) phase += 1;
  for (let i = 0; i < kfs.length; i++) {
    const cur = kfs[i];
    const nextIdx = (i + 1) % kfs.length;
    const nextT = nextIdx === 0 ? kfs[0].t + 1 : kfs[nextIdx].t;
    if (phase >= cur.t && phase < nextT) {
      const u = (phase - cur.t) / (nextT - cur.t);
      if (u === 0) return copyFrame(cur);
      return lerpFrame(cur, kfs[nextIdx], smoothstep(u));
    }
  }
  return copyFrame(kfs[0]);
}

export function staticFrames(pose) {
  return pose.keyframes.map((k) => ({ angles: k.angles, base: k.base }));
}

