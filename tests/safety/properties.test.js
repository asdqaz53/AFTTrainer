import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { initialState, nextState, increaseStep } from '../../src/core/progression.js';
import { INCREMENTS } from '../../src/core/units.js';
import { gapAdjustment, applyGap } from '../../src/core/gaps.js';
import { planSession } from '../../src/core/planner.js';
import { LOCKED } from '../../src/core/locks.js';
import { addDays, daysBetween } from '../../src/core/dates.js';

const OPTS = { seed: 20261203, numRuns: 2000 };
const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const exercises = load('../../src/data/exercises.json');
const programs = load('../../src/data/programs.json');
const scoring = load('../../src/data/aft-scoring.json');
const equipment = load('../../src/data/equipment.json').map((e) => e.id);
const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
const weighted = exercises.filter((e) => e.increment !== 'bodyweight' && e.kind !== 'cardio');

const feedback = fc.constantFrom('easy', 'ok', 'hard', null);
const step = fc.record({
  gap: fc.integer({ min: 1, max: 40 }),
  feedback,
  allTop: fc.boolean(),
  lightDay: fc.boolean(),
  deload: fc.boolean(),
  exploration: fc.boolean(),
});

// 무작위 시퀀스를 돌려 매 세션의 (날짜, 쓴 무게, 결정된 다음 무게)를 기록한다
function run(ex, steps) {
  let s = { ...initialState(ex), workingKg: ex.startKg + 20 * (ex.lower ? 2 : 1) };
  let date = '2027-03-01';
  let lastGym = null;
  const log = [];
  for (const st of steps) {
    date = addDays(date, st.gap);
    const gap = gapAdjustment(lastGym, date);
    s = applyGap(s, gap, ex);
    const used = s.workingKg;
    const reps = st.allTop ? s.repRange[1] : s.repTarget;
    const before = s;
    s = nextState(s, { sets: [{ reps, done: true }, { reps, done: true }], feedback: st.feedback }, {
      exercise: ex, today: date, lightDay: st.lightDay, deload: st.deload, noIncrease: false, exploration: st.exploration,
    });
    log.push({ date, used, next: s.workingKg, before, after: s, st });
    lastGym = date;
  }
  return log;
}

describe('safety properties', () => {
  it('X-01 1회 증량 상한과 7일 10% 상한을 넘지 않는다', () => {
    fc.assert(
      fc.property(fc.constantFrom(...weighted.map((e) => e.id)), fc.array(step, { minLength: 1, maxLength: 40 }), (id, steps) => {
        const ex = byId[id];
        const inc = increaseStep(ex);
        const unit = INCREMENTS[ex.increment];
        const log = run(ex, steps);
        for (let j = 0; j < log.length; j++) {
          const { next, used, st } = log[j];
          if (next > used + 1e-9 && next - used > (st.exploration ? 2 : 1) * inc + 1e-9) return false;
          for (let i = 0; i <= j; i++) {
            if (daysBetween(log[i].date, log[j].date) >= 7) continue;
            const w = log[i].used;
            if (next > Math.max(w * 1.1, w + unit) + 1e-9) return false;
          }
        }
        return true;
      }),
      OPTS,
    );
  });

  it('X-13 피드백 없음과 가벼운 날은 증량을 만들지 않는다', () => {
    fc.assert(
      fc.property(fc.constantFrom(...exercises.filter((e) => e.kind !== 'cardio' && e.kind !== 'warmup').map((e) => e.id)), fc.array(step, { minLength: 1, maxLength: 30 }), (id, steps) => {
        for (const { before, after, st } of run(byId[id], steps)) {
          if (st.feedback === null || st.lightDay) {
            if (after.workingKg > before.workingKg) return false;
            if (after.repTarget > before.repTarget) return false;
            if (after.variant !== before.variant) return false;
          }
        }
        return true;
      }),
      OPTS,
    );
  });

  // 잠금 운동에도 애니메이션이 있다고 가정한 데이터: 그래도 자세 확인 전에는 나오면 안 된다
  const lockedVisible = exercises.map((e) => (LOCKED.includes(e.id) ? { ...e, anim: 'leg_press' } : e));
  const lockedProg = JSON.parse(JSON.stringify(programs));
  for (const ph of ['P1', 'P2', 'P3', 'TAPER']) for (const d of ['2', '3', '4', '5']) for (const s of lockedProg[ph][d]) s.items.unshift({ exerciseId: 'bench_press', priority: 1 }, { exerciseId: 'trapbar_deadlift', priority: 1 }, { exerciseId: 'barbell_squat', priority: 1 });

  const checkInArb = fc.record({
    place: fc.constantFrom('gA', 'gB', 'home'),
    condition: fc.constantFrom('good', 'ok', 'tired'),
    sleep: fc.constantFrom('good', 'poor'),
    soreness: fc.subarray(['chest', 'back', 'shoulders', 'arms', 'core', 'legs']),
    pain: fc.subarray(['shoulder', 'elbow', 'wrist', 'lowerback', 'knee', 'ankle']),
    minutes: fc.constantFrom(20, 30, 45, 60, 90),
  });
  const profile = (formChecked) => ({
    schemaVersion: 1, id: 'me', fake: true, heightCm: 175, birthYear: 2007, sex: 'M', standard: 'combat', daysPerWeek: 4,
    startDate: '2027-03-01', enlistTarget: { year: 2028, month: 3 },
    gyms: [{ id: 'gA', name: 'A', equipment }, { id: 'gB', name: 'B', equipment: ['dumbbell', 'barbell', 'bench', 'squat_rack', 'treadmill'] }],
    lastPlace: 'gA', formChecked, weekOverride: null, healthScreen: { answers: [false], date: '2027-03-01', noticeAcknowledgedAt: null },
  });
  const plan = (today, ci, formChecked, data) => planSession({
    today, profile: profile(formChecked), data, states: {}, sessions: [], checkIn: { id: 'c', date: today, ...ci }, recentCheckIns: [], seed: 1,
  }).session;

  it('X-02 자세 확인 전 바벨 운동은 한 번도 나오지 않는다', () => {
    const data = { exercises: lockedVisible, programs: lockedProg, scoring };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 360 }), checkInArb, fc.subarray(LOCKED), (dayOffset, ci, checked) => {
        // 일부 운동만 자세 확인. 확인 안 된 운동은 주 수와 상관없이 절대 나오면 안 된다
        const formChecked = Object.fromEntries(checked.map((id) => [id, '2027-03-01']));
        const s = plan(addDays('2027-03-01', dayOffset), ci, formChecked, data);
        for (const it of s.items) if (LOCKED.includes(it.exerciseId) && !checked.includes(it.exerciseId)) return false;
        return true;
      }),
      { ...OPTS, numRuns: 500 },
    );
  });

  it('X-03 어떤 체크인이든 몸풀기가 맨 앞(다리 통증이면 가벼운 세트), 통증 부위 운동은 예외 없이 없다', () => {
    const data = { exercises, programs, scoring };
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 360 }), checkInArb, (dayOffset, ci) => {
        const s = plan(addDays('2027-03-01', dayOffset), ci, {}, data);
        const legPain = ci.pain.includes('knee') || ci.pain.includes('ankle');
        if (s.mode !== 'mockAft' && !legPain && (s.items[0].kind !== 'warmup' || s.items[1].kind !== 'warmup')) return false;
        if (s.mode !== 'mockAft' && legPain && s.items.some((i) => i.kind === 'warmup')) return false;
        for (const it of s.items) {
          const ex = byId[it.variant || it.exerciseId];
          if (ex.joints.some((j) => ci.pain.includes(j))) return false;
        }
        return true;
      }),
      { ...OPTS, numRuns: 1000 },
    );
  });
});
