import { describe, it, expect } from 'vitest';
import { gapAdjustment, applyGap } from '../../src/core/gaps.js';
import { initialState, nextState } from '../../src/core/progression.js';

const legPress = { id: 'leg_press', kind: 'strength', lower: true, repRange: [8, 12], startKg: 40, increment: 'machine' };
const db = { id: 'db_row', kind: 'strength', lower: false, repRange: [8, 12], startKg: 6, increment: 'dumbbell' };
const pushup = { id: 'pushup', kind: 'bodyweight', lower: false, repRange: [5, 15], startKg: 0, increment: 'bodyweight', progression: ['pushup_incline', 'pushup_knee', 'pushup'] };
const NONE = { factor: 1, setDelta: 0, noIncreaseSessions: 0, resetToP1End: false };

describe('gaps', () => {
  it('H-01 6일 공백 → 변화 없음', () => {
    expect(gapAdjustment('2027-03-01', '2027-03-07')).toEqual(NONE);
    expect(gapAdjustment(null, '2027-03-07')).toEqual(NONE);
  });

  it('H-02 7일 → -10%, 첫 세션 증량 금지', () => {
    expect(gapAdjustment('2027-03-01', '2027-03-08')).toEqual({ factor: 0.9, setDelta: 0, noIncreaseSessions: 1, resetToP1End: false });
    expect(gapAdjustment('2027-03-01', '2027-03-14').factor).toBe(0.9);
  });

  it('H-03 14일 → -20%, 세트 -1, 두 세션 증량 금지', () => {
    expect(gapAdjustment('2027-03-01', '2027-03-15')).toEqual({ factor: 0.8, setDelta: -1, noIncreaseSessions: 2, resetToP1End: false });
    expect(gapAdjustment('2027-03-01', '2027-03-28').factor).toBe(0.8);
  });

  it('H-04 28일 → P1 마지막 주로, -30%', () => {
    expect(gapAdjustment('2027-03-01', '2027-03-29')).toMatchObject({ factor: 0.7, resetToP1End: true });
  });

  it('H-05 감량은 기구 단위로 내림, 시작 무게 아래로 안 감', () => {
    const s = { ...initialState(legPress), workingKg: 100 };
    const a = applyGap(s, gapAdjustment('2027-03-01', '2027-03-08'), legPress);
    expect(a.workingKg).toBe(90);
    expect(a.noIncreaseLeft).toBe(1);
    expect(applyGap({ ...s, workingKg: 97 }, { ...NONE, factor: 0.9, noIncreaseSessions: 1 }, legPress).workingKg).toBe(85);
    expect(applyGap({ ...s, workingKg: 45 }, { ...NONE, factor: 0.7 }, legPress).workingKg).toBe(40);
    const d = { ...initialState(db), workingKg: 10 };
    expect(applyGap(d, { ...NONE, factor: 0.8, noIncreaseSessions: 2 }, db).workingKg).toBe(8);
    expect(applyGap(s, NONE, legPress)).toBe(s);
  });

  it('H-06 홈트만 10일 → 무게 운동은 공백 규칙, 푸쉬업 진행은 그대로', () => {
    // 마지막 헬스장 세션 3/1, 3/3~3/10 홈트 (푸쉬업 진행)
    let p = { ...initialState(pushup), repTarget: 15 };
    p = nextState(p, { sets: [{ reps: 15, done: true }, { reps: 15, done: true }], feedback: 'easy' }, { exercise: pushup, today: '2027-03-05', lightDay: false, deload: false, noIncrease: false, exploration: false });
    expect(p.variant).toBe('pushup_knee');
    const adj = gapAdjustment('2027-03-01', '2027-03-11');
    expect(adj.factor).toBe(0.9);
    expect(applyGap(p, adj, pushup)).toBe(p);
    const lp = applyGap({ ...initialState(legPress), workingKg: 100 }, adj, legPress);
    expect(lp.workingKg).toBe(90);
  });
});
