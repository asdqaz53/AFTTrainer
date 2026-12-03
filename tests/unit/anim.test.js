import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { interpolate, toPoints, staticFrames, BONE_PAIRS, FAR_KEYS } from '../../src/anim/pose.js';

const skeleton = JSON.parse(readFileSync(new URL('../../src/data/skeleton.json', import.meta.url), 'utf8'));
const A = { trunk: 0, neck: 0, shoulder: 0, elbow: 0, hip: 0, knee: 0, ankle: 0 };
const B = { trunk: 40, neck: 10, shoulder: 90, elbow: 90, hip: 90, knee: 100, ankle: 20 };
const C = { trunk: 20, neck: 0, shoulder: 45, elbow: 30, hip: 45, knee: 50, ankle: 10 };
const pose = {
  id: 'test', durationMs: 2000, equipment: ['floor'],
  keyframes: [
    { t: 0, angles: A, base: { x: 100, y: 100 } },
    { t: 0.5, angles: B, base: { x: 100, y: 120 } },
    { t: 0.75, angles: C, base: { x: 100, y: 110 } },
  ],
};

describe('anim', () => {
  it('N-01 키프레임 시점에서 정확히 그 각도, 중간은 둘 사이', () => {
    expect(interpolate(pose, 0)).toEqual({ angles: A, base: { x: 100, y: 100 } });
    expect(interpolate(pose, 1000)).toEqual({ angles: B, base: { x: 100, y: 120 } });
    expect(interpolate(pose, 1500)).toEqual({ angles: C, base: { x: 100, y: 110 } });
    const mid = interpolate(pose, 500);
    for (const k of Object.keys(A)) {
      expect(mid.angles[k]).toBeGreaterThanOrEqual(Math.min(A[k], B[k]));
      expect(mid.angles[k]).toBeLessThanOrEqual(Math.max(A[k], B[k]));
    }
    expect(mid.angles.knee).toBeCloseTo(50, 9); // smoothstep(0.5) = 0.5
    expect(interpolate(pose, 250).angles.knee).toBeLessThan(25); // smoothstep는 시작이 느리다
  });

  it('N-02 마지막 키프레임 → 첫 키프레임으로 반복', () => {
    expect(interpolate(pose, 2000)).toEqual(interpolate(pose, 0));
    expect(interpolate(pose, 4500)).toEqual(interpolate(pose, 500));
    const nearEnd = interpolate(pose, 1999);
    expect(nearEnd.angles.knee).toBeCloseTo(0, 1);
    const between = interpolate(pose, 1750);
    expect(between.angles.knee).toBeCloseTo(25, 9);
    expect(interpolate(pose, -500)).toEqual(interpolate(pose, 1500));
  });

  it('N-03 각도 → 좌표 후 뼈 길이가 모든 프레임에서 같다', () => {
    const angle = fc.double({ min: -180, max: 180, noNaN: true });
    fc.assert(
      fc.property(fc.record({ trunk: angle, neck: angle, shoulder: angle, elbow: angle, hip: angle, knee: angle, ankle: angle }), (angles) => {
        const p = toPoints(angles, { x: 100, y: 100 }, skeleton);
        for (const [a, b, bone] of BONE_PAIRS) {
          const d = Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);
          if (Math.abs(d - skeleton.bones[bone]) > 1e-9) return false;
        }
        return true;
      }),
      { seed: 20261203, numRuns: 100 },
    );
  });

  it('N-03b 바로 선 자세: 머리가 위, 발이 아래, 발끝은 앞', () => {
    const p = toPoints(A, { x: 100, y: 100 }, skeleton);
    expect(p.neck.y).toBeLessThan(p.hip.y);
    expect(p.head.y).toBeLessThan(p.neck.y);
    expect(p.ankle.y).toBeGreaterThan(p.knee.y);
    expect(p.toe.x).toBeGreaterThan(p.ankle.x);
    const arm = toPoints({ ...A, shoulder: 90 }, { x: 100, y: 100 }, skeleton);
    expect(arm.elbow.x).toBeGreaterThan(arm.shoulder.x); // 팔을 앞으로
  });

  it('N-04 동작 줄이기 → 정지 키프레임 목록', () => {
    expect(staticFrames(pose)).toEqual(pose.keyframes.map((k) => ({ angles: k.angles, base: k.base })));
  });

  it('N-05 반대쪽 팔다리: 값이 없으면 가까운 쪽과 겹치고, 있으면 따로 움직인다', () => {
    const same = toPoints(A, { x: 100, y: 100 }, skeleton);
    for (const j of ['elbow', 'wrist', 'knee', 'ankle', 'toe']) expect(same[j + '2']).toEqual(same[j]);
    const far = toPoints({ ...A, hip2: 90, shoulder2: 90 }, { x: 100, y: 100 }, skeleton);
    expect(far.knee2.x).toBeGreaterThan(far.knee.x); // 반대쪽 다리만 앞으로
    expect(far.elbow2.x).toBeGreaterThan(far.elbow.x);
    expect(far.knee).toEqual(same.knee);
  });

  it('N-06 반대쪽 각도도 보간하고, 한쪽 키프레임에만 있으면 그 키프레임의 가까운 쪽 값을 쓴다', () => {
    const p = {
      id: 'walk', durationMs: 1000, equipment: [],
      keyframes: [
        { t: 0, angles: { ...A, hip2: 60 }, base: { x: 100, y: 100 } },
        { t: 0.5, angles: { ...A, hip: 60 }, base: { x: 100, y: 100 } },
      ],
    };
    expect(FAR_KEYS).toEqual(['shoulder2', 'elbow2', 'hip2', 'knee2', 'ankle2']);
    expect(interpolate(p, 0).angles.hip2).toBe(60);
    expect(interpolate(p, 500).angles.hip2).toBe(60); // 둘째 키프레임은 hip2가 없어 hip(60)을 쓴다
    expect(interpolate(p, 250).angles.hip2).toBeCloseTo(60, 9);
    expect(interpolate(pose, 500).angles.hip2).toBeUndefined(); // 반대쪽 값이 없는 포즈는 그대로
  });
});
