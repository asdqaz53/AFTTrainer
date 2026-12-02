import { describe, it, expect } from 'vitest';
import { initialState, nextState, applySafetyCaps, increaseStep } from '../../src/core/progression.js';

const upper = { id: 'row_bb', kind: 'strength', lower: false, repRange: [8, 12], startKg: 20, increment: 'barbell' };
const lowerEx = { id: 'leg_press', kind: 'strength', lower: true, repRange: [8, 12], startKg: 40, increment: 'machine' };
const machineUpper = { id: 'chest_press', kind: 'strength', lower: false, repRange: [8, 12], startKg: 20, increment: 'machine' };
const pushup = {
  id: 'pushup', kind: 'bodyweight', lower: false, repRange: [5, 15], startKg: 0, increment: 'bodyweight',
  progression: ['pushup_incline', 'pushup_knee', 'pushup', 'pushup_hand_release'],
};
const plank = { id: 'plank', kind: 'bodyweight', lower: false, repRange: [20, 90], repStep: 5, startKg: 0, increment: 'bodyweight', progression: ['plank', 'plank_shoulder_tap'] };

const sets = (n, reps, done = true) => Array.from({ length: n }, () => ({ reps, done }));
const at = (kg, repTarget, patch = {}) => ({ ...initialState(upper), workingKg: kg, repTarget, ...patch });
const ctx = (exercise = upper, patch = {}) => ({ exercise, today: '2027-03-10', lightDay: false, deload: false, noIncrease: false, exploration: false, ...patch });
const base = { ...initialState(upper), workingKg: 40, repTarget: 12, lastDoneDate: '2027-03-01', history: [{ date: '2027-03-01', kg: 40, reps: [12, 12, 12], feedback: 'ok' }] };

describe('progression', () => {
  it('G-00 시작 상태: 가장 가벼운 무게, 반복 하한', () => {
    expect(initialState(upper)).toEqual({
      schemaVersion: 1, exerciseId: 'row_bb', workingKg: 20, repTarget: 8, repRange: [8, 12],
      lastFeedback: null, hardStreak: 0, lastDoneDate: null, history: [], noIncreaseLeft: 0,
    });
    expect(initialState(pushup).variant).toBe('pushup_incline');
  });

  it('G-01 모두 12회 + easy → 상체 +2.5kg, 반복 8', () => {
    const n = nextState(at(40, 12), { sets: sets(3, 12), feedback: 'easy' }, ctx());
    expect(n.workingKg).toBe(42.5);
    expect(n.repTarget).toBe(8);
    expect(n.lastDoneDate).toBe('2027-03-10');
    expect(n.history.at(-1)).toEqual({ date: '2027-03-10', kg: 40, reps: [12, 12, 12], feedback: 'easy' });
  });

  it('G-02 하체는 +5kg', () => {
    const s = { ...initialState(lowerEx), workingKg: 100, repTarget: 12 };
    expect(nextState(s, { sets: sets(3, 12), feedback: 'easy' }, ctx(lowerEx)).workingKg).toBe(105);
  });

  it('G-02b 최소 단위 1회: 머신 상체는 +5kg, 덤벨 상체는 +2kg', () => {
    expect(increaseStep(machineUpper)).toBe(5);
    expect(increaseStep({ ...upper, increment: 'dumbbell' })).toBe(2);
    expect(increaseStep({ ...lowerEx, increment: 'dumbbell' })).toBe(4);
    expect(increaseStep(upper)).toBe(2.5);
  });

  it('G-03 easy인데 상한 미달 → 반복 +2, 무게 그대로', () => {
    const n = nextState(at(40, 9), { sets: sets(3, 9), feedback: 'easy' }, ctx());
    expect(n).toMatchObject({ workingKg: 40, repTarget: 11 });
    expect(nextState(at(40, 11), { sets: sets(3, 11), feedback: 'easy' }, ctx()).repTarget).toBe(12);
  });

  it('G-04 ok → 반복 +1, 상한에서 멈춤', () => {
    expect(nextState(at(40, 9), { sets: sets(3, 9), feedback: 'ok' }, ctx())).toMatchObject({ workingKg: 40, repTarget: 10 });
    expect(nextState(at(40, 12), { sets: sets(3, 12), feedback: 'ok' }, ctx())).toMatchObject({ workingKg: 40, repTarget: 12 });
  });

  it('G-05 hard 1회 그대로, 2회 연속 -10% 내림', () => {
    const h1 = nextState(at(40, 10), { sets: sets(3, 10), feedback: 'hard' }, ctx());
    expect(h1).toMatchObject({ workingKg: 40, repTarget: 10, hardStreak: 1 });
    const h2 = nextState(h1, { sets: sets(3, 8), feedback: 'hard' }, ctx(upper, { today: '2027-03-13' }));
    expect(h2).toMatchObject({ workingKg: 35, hardStreak: 0 });
    const m = { ...initialState(machineUpper), workingKg: 20, repTarget: 8, hardStreak: 1 };
    expect(nextState(m, { sets: sets(3, 6), feedback: 'hard' }, ctx(machineUpper)).workingKg).toBe(20);
    const m2 = { ...m, workingKg: 30 };
    expect(nextState(m2, { sets: sets(3, 6), feedback: 'hard' }, ctx(machineUpper)).workingKg).toBe(25);
  });

  it('G-06 사이에 ok가 끼면 hard 연속 초기화', () => {
    let s = nextState(at(40, 10), { sets: sets(3, 10), feedback: 'hard' }, ctx());
    s = nextState(s, { sets: sets(3, 10), feedback: 'ok' }, ctx());
    expect(s.hardStreak).toBe(0);
    s = nextState(s, { sets: sets(3, 10), feedback: 'hard' }, ctx());
    expect(s).toMatchObject({ workingKg: 40, hardStreak: 1 });
  });

  it('G-07 맨몸: 상한에서 easy → 다음 변형, 반복 하한', () => {
    const s = { ...initialState(pushup), repTarget: 15 };
    const n = nextState(s, { sets: sets(3, 15), feedback: 'easy' }, ctx(pushup));
    expect(n).toMatchObject({ variant: 'pushup_knee', repTarget: 5, workingKg: 0 });
    const last = { ...s, variant: 'pushup_hand_release' };
    expect(nextState(last, { sets: sets(3, 15), feedback: 'easy' }, ctx(pushup))).toMatchObject({ variant: 'pushup_hand_release', repTarget: 15 });
    expect(nextState({ ...s, repTarget: 10 }, { sets: sets(3, 10), feedback: 'easy' }, ctx(pushup))).toMatchObject({ variant: 'pushup_incline', repTarget: 12 });
  });

  it('G-08 플랭크: 시간 증가, 상한에서 다음 변형', () => {
    const s = { ...initialState(plank), repTarget: 60 };
    expect(nextState(s, { sets: sets(2, 60), feedback: 'ok' }, ctx(plank)).repTarget).toBe(65);
    expect(nextState(s, { sets: sets(2, 60), feedback: 'easy' }, ctx(plank)).repTarget).toBe(70);
    const top = { ...s, repTarget: 90 };
    expect(nextState(top, { sets: sets(2, 90), feedback: 'easy' }, ctx(plank))).toMatchObject({ variant: 'plank_shoulder_tap', repTarget: 20 });
  });

  it('G-09 탐색 기간 easy → 두 단계, 2주 뒤 한 단계 (10% 상한은 그대로)', () => {
    const s = at(60, 12, { history: [{ date: '2027-03-01', kg: 60, reps: [12, 12, 12], feedback: 'ok' }] });
    expect(nextState(s, { sets: sets(3, 12), feedback: 'easy' }, ctx(upper, { exploration: true })).workingKg).toBe(65);
    expect(nextState(s, { sets: sets(3, 12), feedback: 'easy' }, ctx(upper, { exploration: false })).workingKg).toBe(62.5);
    const light = at(20, 12);
    expect(nextState(light, { sets: sets(3, 12), feedback: 'easy' }, ctx(upper, { exploration: true })).workingKg).toBe(22.5);
  });

  it('G-10 가벼운 날·회복 주간·공백 복귀 첫 세션 → 증량 없음', () => {
    for (const patch of [{ lightDay: true }, { deload: true }, { noIncrease: true }]) {
      const n = nextState(at(40, 12), { sets: sets(3, 12), feedback: 'easy' }, ctx(upper, patch));
      expect(n).toMatchObject({ workingKg: 40, repTarget: 12 });
    }
    const gap = at(40, 12, { noIncreaseLeft: 2 });
    const n1 = nextState(gap, { sets: sets(3, 12), feedback: 'easy' }, ctx());
    expect(n1).toMatchObject({ workingKg: 40, noIncreaseLeft: 1 });
    const n2 = nextState(n1, { sets: sets(3, 12), feedback: 'easy' }, ctx(upper, { today: '2027-03-12' }));
    expect(n2).toMatchObject({ workingKg: 40, noIncreaseLeft: 0 });
    const n3 = nextState(n2, { sets: sets(3, 12), feedback: 'easy' }, ctx(upper, { today: '2027-03-20' }));
    expect(n3.workingKg).toBe(42.5);
  });

  it('G-11 7일 10% 상한, 최소 단위 1회는 허용', () => {
    const prev = at(20, 12, { history: [{ date: '2027-03-08', kg: 20, reps: [12, 12, 12], feedback: 'ok' }] });
    expect(applySafetyCaps(prev, { ...prev, workingKg: 22.5 }, upper, '2027-03-10').workingKg).toBe(22.5);
    expect(applySafetyCaps(prev, { ...prev, workingKg: 25 }, upper, '2027-03-10').workingKg).toBe(22.5);
    // 같은 주에 두 번 올리면 두 번째는 잘린다
    const twice = at(22.5, 12, { history: [{ date: '2027-03-04', kg: 20, reps: [12], feedback: 'easy' }, { date: '2027-03-08', kg: 22.5, reps: [12], feedback: 'easy' }] });
    expect(applySafetyCaps(twice, { ...twice, workingKg: 25 }, upper, '2027-03-10').workingKg).toBe(22.5);
    // 7일이 지나면 다시 오를 수 있다
    expect(applySafetyCaps(twice, { ...twice, workingKg: 25 }, upper, '2027-03-15').workingKg).toBe(25);
    // 1회 상한: 상체 +5kg 제안은 +2.5로
    const big = at(100, 12, { history: [{ date: '2027-03-01', kg: 100, reps: [12], feedback: 'ok' }] });
    expect(applySafetyCaps(big, { ...big, workingKg: 110 }, upper, '2027-03-10').workingKg).toBe(102.5);
    // 감량은 건드리지 않는다
    expect(applySafetyCaps(big, { ...big, workingKg: 90 }, upper, '2027-03-10').workingKg).toBe(90);
  });

  it('G-12 피드백 null → 무게·반복·hard 연속 그대로', () => {
    const s = at(40, 12, { hardStreak: 1 });
    const n = nextState(s, { sets: sets(3, 12), feedback: null }, ctx());
    expect(n).toMatchObject({ workingKg: 40, repTarget: 12, hardStreak: 1, lastFeedback: null, lastDoneDate: '2027-03-10' });
  });

  it('G-13 실제 횟수를 낮게 고치면 easy여도 증량 없음', () => {
    const n = nextState(at(40, 12), { sets: [{ reps: 12, done: true }, { reps: 12, done: true }, { reps: 10, done: true }], feedback: 'easy' }, ctx());
    expect(n).toMatchObject({ workingKg: 40, repTarget: 12 });
    const undone = nextState(at(40, 12), { sets: [{ reps: 12, done: true }, { reps: 12, done: false }], feedback: 'easy' }, ctx());
    expect(undone.workingKg).toBe(40);
  });

  it('RF-5 아픔으로 건너뛴 운동은 상태가 바뀌지 않는다', () => {
    const s = { ...base, hardStreak: 1 };
    const n = nextState(s, { sets: [], feedback: null, skipped: 'pain' }, ctx());
    expect(n).toEqual({ ...s, history: s.history });
    expect(nextState(s, { sets: [], feedback: 'easy', skipped: 'time' }, ctx())).toEqual(s);
  });

  it('G-14 history는 최근 60개까지만 둔다', () => {
    let s = at(40, 10, { history: Array.from({ length: 60 }, (_, i) => ({ date: '2027-01-01', kg: 40, reps: [10], feedback: 'ok', i })) });
    s = nextState(s, { sets: sets(1, 10), feedback: 'hard' }, ctx());
    expect(s.history.length).toBe(60);
    expect(s.history.at(-1).date).toBe('2027-03-10');
  });
});
