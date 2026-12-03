// 1차 검토(핵심 로직)에서 나온 지적을 막는 테스트
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { initialState, nextState } from '../../src/core/progression.js';
import { planSession } from '../../src/core/planner.js';
import { runPlan } from '../../src/core/running.js';
import { LOCKED } from '../../src/core/locks.js';
import { exportBackup, validateBackup } from '../../src/core/backup.js';
import { sampleDump } from '../fixtures/sample-dump.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const exercises = load('../../src/data/exercises.json');
const programs = load('../../src/data/programs.json');
const scoring = load('../../src/data/aft-scoring.json');
const equipment = load('../../src/data/equipment.json').map((e) => e.id);
const data = { exercises, programs, scoring };

const profile = (patch = {}) => ({
  schemaVersion: 1, heightCm: 175, birthYear: 2007, sex: 'M', standard: 'combat', daysPerWeek: 3,
  startDate: '2027-03-01', enlistTarget: { year: 2028, month: 3 },
  gyms: [{ id: 'gA', name: '본가', equipment }],
  lastPlace: 'gA', formChecked: {}, weekOverride: null,
  healthScreen: { answers: [false], date: '2027-03-01', noticeAcknowledgedAt: null },
  ...patch,
});
const checkIn = (patch = {}) => ({ id: 'c1', date: '2027-03-03', place: 'gA', condition: 'good', sleep: 'good', soreness: [], pain: [], minutes: 90, ...patch });
let n = 0;
const done = (patch = {}) => ({ id: `r${++n}`, date: '2027-03-01', phase: 'P1', place: 'gA', mode: 'gym', slotId: 'P1-A', items: [], startedAt: 1, completedAt: 2, ...patch });
const ctx = (patch = {}) => ({ today: '2027-03-03', profile: profile(), data, states: {}, sessions: [], checkIn: checkIn(), recentCheckIns: [], seed: 1, ...patch });
const st = (id, kg, extra = {}) => ({ schemaVersion: 1, exerciseId: id, workingKg: kg, repTarget: 10, repRange: [8, 12], lastFeedback: 'ok', hardStreak: 0, lastDoneDate: '2027-03-01', history: [], noIncreaseLeft: 0, ...extra });
const before = [done({ slotId: 'P1-C' }), done({ slotId: 'P1-C' }), done({ slotId: 'P1-C' })];

describe('review 1: progression', () => {
  const dbLower = { id: 'db_rdl', kind: 'strength', lower: true, repRange: [8, 12], startKg: 6, increment: 'dumbbell' };
  const ctxP = { exercise: dbLower, today: '2027-03-10', lightDay: false, deload: false, noIncrease: false, exploration: false };
  it('G-11b 7일 예외는 최소 단위 1회: 덤벨 하체 6 → 8 (10 아님)', () => {
    const s = { ...initialState(dbLower), workingKg: 6, repTarget: 12 };
    expect(nextState(s, { sets: [{ reps: 12, done: true }, { reps: 12, done: true }], feedback: 'easy' }, ctxP).workingKg).toBe(8);
  });
  it('G-15 기록에는 실제로 든 무게를 남긴다', () => {
    const s = { ...initialState(dbLower), workingKg: 20, repTarget: 10 };
    const r = nextState(s, { sets: [{ reps: 10, done: true }], feedback: 'ok', kg: 16 }, { ...ctxP, noIncrease: true });
    expect(r.history.at(-1).kg).toBe(16);
    expect(r.workingKg).toBe(20);
  });
});

describe('review 1: planner', () => {
  it('H-07 공백 복귀 때 오늘 세션에 없는 운동도 모두 줄이고, 두 번 줄이지 않는다', () => {
    const states = { leg_press: st('leg_press', 100), shoulder_press: st('shoulder_press', 40), seated_row: st('seated_row', 50), pushup: st('pushup', 0, { variant: 'pushup_knee' }) };
    const r = planSession(ctx({ today: '2027-03-21', states, sessions: before, checkIn: checkIn({ date: '2027-03-21' }) }));
    expect(r.session.slotId).toBe('P1-A');
    expect(r.stateUpdates.shoulder_press).toMatchObject({ workingKg: 30, noIncreaseLeft: 2, gapAppliedFor: '2027-03-01' });
    expect(r.stateUpdates.seated_row.workingKg).toBe(40);
    expect(r.stateUpdates.leg_press.workingKg).toBe(80);
    expect(r.stateUpdates.pushup).toBeUndefined();
    const again = planSession(ctx({ today: '2027-03-23', states: { ...states, ...r.stateUpdates }, sessions: before, checkIn: checkIn({ date: '2027-03-23' }) }));
    expect(again.stateUpdates.shoulder_press).toBeUndefined();
    expect(again.session.items.find((i) => i.exerciseId === 'leg_press').sets.find((x) => !x.warmup).targetKg).toBe(80);
  });

  it('L-08b 모의 AFT는 공백 복귀·가벼운 날·근육통·60분 미만·거절·회복 주간이면 미룬다', () => {
    const today = '2027-06-02';
    const base = { today, sessions: [done({ date: '2027-05-31', phase: 'P2', slotId: 'P2-UA' })] };
    expect(planSession(ctx({ ...base, checkIn: checkIn({ date: today }) })).session.mode).toBe('mockAft');
    const cases = [
      { sessions: [done({ date: '2027-05-18', phase: 'P1', slotId: 'P1-A' })] },
      { checkIn: checkIn({ date: today, condition: 'tired', sleep: 'poor' }) },
      { checkIn: checkIn({ date: today, soreness: ['legs'] }) },
      { checkIn: checkIn({ date: today, minutes: 45 }) },
      { declineMock: true },
    ];
    for (const c of cases) {
      const r = planSession(ctx({ ...base, checkIn: checkIn({ date: today }), ...c }));
      expect(r.session.mode, JSON.stringify(c).slice(0, 60)).toBe('gym');
      expect(r.notices.some((x) => x.includes('모의 AFT'))).toBe(true);
    }
    const deloadDay = '2027-06-30';
    expect(planSession(ctx({ today: deloadDay, sessions: [done({ date: '2027-06-28', phase: 'P2' })], checkIn: checkIn({ date: deloadDay }) })).session.mode).toBe('gym');
  });

  it('L-08c 모의 AFT: 잠긴 데드리프트 대신 덤벨 RDL 가벼운 측정, 썰매 대신 셔틀런', () => {
    const today = '2027-06-02';
    const sessions = [done({ date: '2027-05-31', phase: 'P2' })];
    const s = planSession(ctx({ today, sessions, checkIn: checkIn({ date: today }) })).session;
    const mdl = s.items.find((i) => i.aftEvent === 'MDL');
    expect(mdl).toMatchObject({ exerciseId: 'back_extension', lightTest: true, substitution: 'back_extension' });
    expect(mdl.sets[0].targetReps).toBe(15);
    // 백익스텐션이 없는 헬스장은 덤벨 RDL 가벼운 측정
    const noBe = profile({ gyms: [{ id: 'gA', name: 'x', equipment: equipment.filter((q) => q !== 'back_extension') }] });
    const rdl = planSession(ctx({ today, sessions, profile: noBe, checkIn: checkIn({ date: today }) })).session.items.find((i) => i.aftEvent === 'MDL');
    expect(rdl).toMatchObject({ exerciseId: 'db_rdl', lightTest: true, substitution: 'db_rdl' });
    expect(rdl.sets[0].targetKg).toBeGreaterThan(0);
    for (const it of s.items) expect(LOCKED, it.exerciseId).not.toContain(it.exerciseId);
    expect(s.items.find((i) => i.aftEvent === 'SDC')).toMatchObject({ exerciseId: 'shuttle_farmers', substitution: 'shuttle' });
    const unlocked = profile({ formChecked: { trapbar_deadlift: '2027-04-01' } });
    const ok = planSession(ctx({ today, profile: unlocked, sessions, checkIn: checkIn({ date: today }) })).session;
    expect(ok.items.find((i) => i.aftEvent === 'MDL')).toMatchObject({ exerciseId: 'trapbar_deadlift', lightTest: false, substitution: null });
    const noTrap = profile({ formChecked: { trapbar_deadlift: '2027-04-01' }, gyms: [{ id: 'gA', name: 'x', equipment: equipment.filter((q) => q !== 'trapbar') }] });
    const nt = planSession(ctx({ today, profile: noTrap, sessions, checkIn: checkIn({ date: today }) })).session;
    expect(nt.items.find((i) => i.aftEvent === 'MDL')).toMatchObject({ exerciseId: 'back_extension', lightTest: true });
  });

  it('L-09b 테이퍼 세션은 증량 없음', () => {
    const today = '2028-02-24';
    const s = planSession(ctx({ today, checkIn: checkIn({ date: today }), sessions: [done({ date: '2028-02-10', mode: 'mockAft', phase: 'P3' }), done({ date: '2028-02-22', phase: 'TAPER', slotId: 'T-A' })] })).session;
    expect(s.noIncrease).toBe(true);
  });

  it('C-05b 근육통으로 가볍게 한 운동은 증량 없음 표시', () => {
    const s = planSession(ctx({ states: { leg_press: st('leg_press', 100) }, checkIn: checkIn({ soreness: ['legs'] }) })).session;
    expect(s.items.find((i) => i.exerciseId === 'leg_press').noIncrease).toBe(true);
    expect(s.items.find((i) => i.exerciseId === 'chest_press').noIncrease).toBeFalsy();
  });

  it('L-12b 잠금 해제 주 수는 단계와 상관없이 운동한 주 수 (짧은 P1에서도 열림)', () => {
    const fakeEx = exercises.map((e) => (e.id === 'bench_press' ? { ...e, anim: 'chest_press' } : e));
    const fakeProg = JSON.parse(JSON.stringify(programs));
    for (const s of fakeProg.P3['3']) s.items.unshift({ exerciseId: 'bench_press', priority: 1 });
    const p = profile({ startDate: '2027-10-04', formChecked: { bench_press: '2027-11-01' } });
    const today = '2027-11-17';
    const s = planSession(ctx({ today, profile: p, data: { ...data, exercises: fakeEx, programs: fakeProg }, sessions: [done({ date: '2027-11-15', mode: 'mockAft', phase: 'P3' })], checkIn: checkIn({ date: today }) })).session;
    expect(s.phase).toBe('P3');
    expect(s.items.map((i) => i.exerciseId)).toContain('bench_press');
  });
});

describe('review 1: running', () => {
  const base = (patch) => ({ today: '2027-05-03', phase: 'P2', weekIndex: 3, timeMin: 60, mock2mrSec: null, painJoints: [], hiitAllowed: false, runsPerWeek: 3, ...patch });
  it('R-02d 쉬었다 돌아오면 지난주 기준, 최근 4주 최고의 절반 아래로는 안 내려감', () => {
    const runs = [
      { date: '2027-04-06', distanceKm: 6, feedback: 'ok' },
      { date: '2027-04-13', distanceKm: 6, feedback: 'ok' },
      { date: '2027-04-20', distanceKm: 6, feedback: 'ok' },
      { date: '2027-04-27', distanceKm: 1.5, feedback: 'ok' },
    ];
    expect(runPlan(base({ lastRuns: runs })).distanceKm).toBeCloseTo(1.1, 2);
  });
  it('R-02e 14일 넘게 안 뛰었으면 처음 기준(주 4.5km)으로', () => {
    const runs = [{ date: '2027-04-13', distanceKm: 8, feedback: 'ok' }, { date: '2027-04-15', distanceKm: 8, feedback: 'ok' }];
    expect(runPlan(base({ lastRuns: runs })).distanceKm).toBeCloseTo(1.5, 2);
  });
});

describe('review 1: data and backup', () => {
  it('V-06b MDL 표에 40점 행이 있다 (공식 표: M|C 120, F 100 lbs)', () => {
    for (const band of ['17-21', '22-26']) {
      expect(scoring.events.MDL.table[band]['M|C']).toContainEqual([120, 40]);
      expect(scoring.events.MDL.table[band].F).toContainEqual([100, 40]);
    }
  });
  it('B-10 옛 백업에 없는 저장소는 기록 수 검사에서 빼고 빈 목록으로 본다', () => {
    const b = exportBackup(sampleDump(), '2027-05-01T10:00:00');
    delete b.counts.setupNotes;
    delete b.data.setupNotes;
    expect(validateBackup(b, 1).ok).toBe(true);
  });
});
