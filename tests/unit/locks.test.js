import { describe, it, expect } from 'vitest';
import { LOCKED, unlockWeeks, isUnlocked, needsBenchSafetyConfirm } from '../../src/core/locks.js';

describe('barbell locks', () => {
  it('L-12 잠금 목록과 주 수', () => {
    expect(LOCKED).toEqual(['bench_press', 'barbell_squat', 'barbell_deadlift', 'trapbar_deadlift']);
    expect(unlockWeeks('trapbar_deadlift')).toBe(4);
    expect(unlockWeeks('bench_press')).toBe(6);
    expect(unlockWeeks('leg_press')).toBe(0);
  });

  it('L-12 P1 주 수와 자세 확인이 둘 다 필요', () => {
    const fc = (id) => ({ [id]: '2027-01-01' });
    expect(isUnlocked('trapbar_deadlift', { p1WeeksDone: 3, formChecked: fc('trapbar_deadlift') })).toBe(false);
    expect(isUnlocked('trapbar_deadlift', { p1WeeksDone: 4, formChecked: fc('trapbar_deadlift') })).toBe(true);
    expect(isUnlocked('bench_press', { p1WeeksDone: 5, formChecked: fc('bench_press') })).toBe(false);
    expect(isUnlocked('bench_press', { p1WeeksDone: 6, formChecked: {} })).toBe(false);
    expect(isUnlocked('bench_press', { p1WeeksDone: 6, formChecked: fc('bench_press') })).toBe(true);
    expect(isUnlocked('bench_press', { p1WeeksDone: 8, formChecked: fc('barbell_squat') })).toBe(false);
    expect(isUnlocked('leg_press', { p1WeeksDone: 0, formChecked: {} })).toBe(true);
  });

  it('L-13 벤치 안전바 확인 한 번', () => {
    expect(needsBenchSafetyConfirm({})).toBe(true);
    expect(needsBenchSafetyConfirm({ benchSafetyConfirmedAt: '2027-03-01' })).toBe(false);
  });
});
