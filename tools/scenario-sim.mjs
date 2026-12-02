// "전형적인 사용자 12주" 시뮬레이션 (L-10). 가짜 프로필, 주 3회(월·수·금), 피드백 easy→ok→ok→hard 반복,
// 5주차를 통째로 쉬는 10일 공백 1회. tools/make-scenario.mjs와 tests/unit/scenario.test.js가 같이 쓴다.
import { planSession } from '../src/core/planner.js';
import { nextState } from '../src/core/progression.js';
import { addDays, daysBetween } from '../src/core/dates.js';

const PATTERN = ['easy', 'ok', 'ok', 'hard'];

export function simulate12Weeks({ exercises, programs, scoring, equipment }) {
  const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
  const profile = {
    schemaVersion: 1, fake: true, heightCm: 175, birthYear: 2007, sex: 'M', standard: 'combat', daysPerWeek: 3,
    startDate: '2027-03-01', enlistTarget: { year: 2028, month: 3 },
    gyms: [{ id: 'gA', name: '테스트 헬스장', equipment }], lastPlace: 'gA', formChecked: {}, weekOverride: null,
    healthScreen: { answers: [false], date: '2027-03-01', noticeAcknowledgedAt: null },
  };
  let states = {};
  const sessions = [];
  const weeks = [];
  let k = 0;
  for (let w = 1; w <= 12; w++) {
    const monday = addDays(profile.startDate, 7 * (w - 1));
    let runKm = 0;
    let phase = null;
    for (const d of [0, 2, 4]) {
      if (w === 5) continue; // 10일 공백 (4주차 금요일 → 6주차 월요일)
      const today = addDays(monday, d);
      const checkIn = { id: `c-${today}`, date: today, place: 'gA', condition: 'good', sleep: 'good', soreness: [], pain: [], minutes: 60 };
      const { session, stateUpdates } = planSession({ today, profile, data: { exercises, programs, scoring }, states, sessions, checkIn, recentCheckIns: [], seed: 1 });
      states = { ...states, ...stateUpdates };
      phase = session.phase;
      if (session.mode === 'mockAft') {
        const res = { MDL: 60, HRP: 20, SDC: 150, PLK: 90, '2MR': 1200 };
        for (const it of session.items) if (it.aftEvent) it.result = res[it.aftEvent];
      } else {
        const fb = PATTERN[k % PATTERN.length];
        k++;
        for (const it of session.items) {
          if (it.kind === 'warmup') continue;
          if (it.kind === 'cardio') { it.distanceKm = it.run.distanceKm; it.feedback = 'ok'; runKm += it.run.distanceKm; continue; }
          const work = it.sets.filter((s) => !s.warmup).map((s) => ({ reps: s.targetReps != null ? s.targetReps : s.targetSec, done: true }));
          const ex = byId[it.exerciseId];
          const prev = states[it.exerciseId];
          if (!prev) continue;
          states[it.exerciseId] = nextState(prev, { sets: work, feedback: fb }, {
            exercise: ex, today, lightDay: session.lightDay, deload: session.deload, noIncrease: !!(session.noIncrease || it.noIncrease),
            exploration: daysBetween(profile.startDate, today) < 14,
          });
          it.feedback = fb;
        }
      }
      session.startedAt = 1;
      session.completedAt = 2;
      sessions.push(session);
      // 처음 한 운동은 상태를 만든다 (앱도 세션 시작 때 initialState를 저장한다)
      for (const it of session.items) {
        if (it.kind !== 'strength' && it.kind !== 'aft') continue;
        if (!states[it.exerciseId] && byId[it.exerciseId] && session.mode !== 'mockAft') {
          const ex = byId[it.exerciseId];
          const s0 = { schemaVersion: 1, exerciseId: ex.id, workingKg: ex.startKg || 0, repTarget: ex.repRange[0], repRange: [...ex.repRange], lastFeedback: null, hardStreak: 0, lastDoneDate: null, history: [], noIncreaseLeft: 0 };
          if (ex.progression && ex.progression.length) s0.variant = ex.progression[0];
          const work = it.sets.filter((s) => !s.warmup).map((s) => ({ reps: s.targetReps != null ? s.targetReps : s.targetSec, done: true }));
          states[it.exerciseId] = nextState(s0, { sets: work, feedback: it.feedback || null }, { exercise: ex, today: session.date, lightDay: false, deload: false, noIncrease: false, exploration: true });
        }
      }
    }
    const kg = {};
    for (const id of Object.keys(states).sort()) {
      const s = states[id];
      kg[id] = s.variant ? `${s.variant}:${s.repTarget}` : s.workingKg;
    }
    weeks.push({ week: w, phase, kg, runKm: Math.round(runKm * 100) / 100 });
  }
  return weeks;
}
