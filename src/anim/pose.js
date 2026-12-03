// 2D 졸라맨 포즈: 키프레임 보간과 관절 좌표 계산 (설계 7.1).
// 방향 φ는 "아래 = 0°, 앞(+x) = 90°, 위 = 180°"로 잰다. SVG는 y가 아래로 커진다.

export const ANGLE_KEYS = ['trunk', 'neck', 'shoulder', 'elbow', 'hip', 'knee', 'ankle'];
// 반대쪽(화면 안쪽) 팔다리. 값이 없으면 가까운 쪽(이름에서 2를 뺀 관절)과 같다.
export const FAR_KEYS = ['shoulder2', 'elbow2', 'hip2', 'knee2', 'ankle2'];
const near = (k) => k.slice(0, -1);
const farVal = (angles, k) => (angles[k] !== undefined ? angles[k] : angles[near(k)]);

// [관절 a, 관절 b, 뼈 이름]: 두 관절 사이 거리가 그 뼈 길이다 (N-03)
export const BONE_PAIRS = [
  ['hip', 'neck', 'torso'],
  ['neck', 'head', 'head'],
  ['shoulder', 'elbow', 'upperArm'],
  ['elbow', 'wrist', 'forearm'],
  ['hip', 'knee', 'thigh'],
  ['knee', 'ankle', 'shin'],
  ['ankle', 'toe', 'foot'],
  ['shoulder', 'elbow2', 'upperArm'],
  ['elbow2', 'wrist2', 'forearm'],
  ['hip', 'knee2', 'thigh'],
  ['knee2', 'ankle2', 'shin'],
  ['ankle2', 'toe2', 'foot'],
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
  const arm = (sh, el) => {
    const ua = torsoDown + sh;
    const e = step(shoulder, b.upperArm, ua);
    return [e, step(e, b.forearm, ua + el)];
  };
  const leg = (hp, kn, an) => {
    const th = torsoDown + hp;
    const k = step(hip, b.thigh, th);
    const sh = th - kn;
    const a = step(k, b.shin, sh);
    return [k, a, step(a, b.foot, sh + 90 + an)];
  };
  const [elbow, wrist] = arm(angles.shoulder, angles.elbow);
  const [knee, ankle, toe] = leg(angles.hip, angles.knee, angles.ankle);
  const [elbow2, wrist2] = arm(farVal(angles, 'shoulder2'), farVal(angles, 'elbow2'));
  const [knee2, ankle2, toe2] = leg(farVal(angles, 'hip2'), farVal(angles, 'knee2'), farVal(angles, 'ankle2'));
  return { hip, neck, head, shoulder, elbow, wrist, knee, ankle, toe, elbow2, wrist2, knee2, ankle2, toe2 };
}

const smoothstep = (u) => u * u * (3 - 2 * u);

// 포즈의 어느 키프레임에든 있는 반대쪽 각도는 모든 프레임에 채운다
const farKeysOf = (kfs) => FAR_KEYS.filter((k) => kfs.some((f) => f.angles[k] !== undefined));

function lerpFrame(a, b, s, fk) {
  const angles = {};
  for (const k of ANGLE_KEYS) angles[k] = a.angles[k] + (b.angles[k] - a.angles[k]) * s;
  for (const k of fk) {
    const va = farVal(a.angles, k);
    angles[k] = va + (farVal(b.angles, k) - va) * s;
  }
  return {
    angles,
    base: { x: a.base.x + (b.base.x - a.base.x) * s, y: a.base.y + (b.base.y - a.base.y) * s },
  };
}

function copyFrame(k, fk = []) {
  const angles = {};
  for (const key of ANGLE_KEYS) angles[key] = k.angles[key];
  for (const key of fk) angles[key] = farVal(k.angles, key);
  return { angles, base: { x: k.base.x, y: k.base.y } };
}

// 반복 재생: 마지막 키프레임 다음은 첫 키프레임 (N-02)
export function interpolate(pose, tMs) {
  const kfs = [...pose.keyframes].sort((a, b) => a.t - b.t);
  const fk = farKeysOf(kfs);
  if (kfs.length === 1) return copyFrame(kfs[0], fk);
  const d = pose.durationMs;
  let phase = (((tMs % d) + d) % d) / d;
  if (phase < kfs[0].t) phase += 1;
  for (let i = 0; i < kfs.length; i++) {
    const cur = kfs[i];
    const nextIdx = (i + 1) % kfs.length;
    const nextT = nextIdx === 0 ? kfs[0].t + 1 : kfs[nextIdx].t;
    if (phase >= cur.t && phase < nextT) {
      const u = (phase - cur.t) / (nextT - cur.t);
      if (u === 0) return copyFrame(cur, fk);
      return lerpFrame(cur, kfs[nextIdx], smoothstep(u), fk);
    }
  }
  return copyFrame(kfs[0], fk);
}

export function staticFrames(pose) {
  return pose.keyframes.map((k) => ({ angles: k.angles, base: k.base }));
}

