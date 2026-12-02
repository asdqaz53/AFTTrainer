// 무게·횟수 진행 (설계 6.4). 순서: 피드백 규칙 → 맨몸 변형 전환 → 안전 상한.
import { roundToIncrement, INCREMENTS } from './units.js';
import { addDays } from './dates.js';

const HISTORY_MAX = 60;

const isBodyweight = (ex) => ex.kind === 'bodyweight' || ex.increment === 'bodyweight';

// 1회 증량폭: 상체 2.5kg, 하체 5kg을 넘지 않는 기구 단위의 배수. 단, 최소 단위 1회는 허용 (G-11)
export function increaseStep(exercise) {
  const unit = INCREMENTS[exercise.increment] || 0;
  if (!unit) return 0;
  const cap = exercise.lower ? 5 : 2.5;
  return Math.max(unit, Math.floor(cap / unit + 1e-9) * unit);
}

export function initialState(exercise) {
  const s = {
    schemaVersion: 1,
    exerciseId: exercise.id,
    workingKg: exercise.startKg || 0,
    repTarget: exercise.repRange[0],
    repRange: [...exercise.repRange],
    lastFeedback: null,
    hardStreak: 0,
    lastDoneDate: null,
    history: [],
    noIncreaseLeft: 0,
  };
  if (isBodyweight(exercise) && exercise.progression && exercise.progression.length) s.variant = exercise.progression[0];
  return s;
}

function allTop(sets, max) {
  return sets.length > 0 && sets.every((s) => s.done && s.reps >= max);
}

export function nextState(state, result, ctx) {
  const { exercise, today } = ctx;
  // 건너뛴 운동은 아무것도 바꾸지 않는다 (RF-5)
  if (result.skipped) return state;

  const [min, max] = state.repRange;
  const step = exercise.repStep || 1;
  const feedback = result.feedback == null ? null : result.feedback;
  const frozen = ctx.lightDay || ctx.deload || ctx.noIncrease || state.noIncreaseLeft > 0;
  const top = allTop(result.sets, max);

  const next = {
    ...state,
    lastFeedback: feedback,
    lastDoneDate: today,
    history: [...state.history, { date: today, kg: typeof result.kg === 'number' ? result.kg : state.workingKg, reps: result.sets.map((s) => s.reps), feedback }].slice(-HISTORY_MAX),
    noIncreaseLeft: Math.max(0, (state.noIncreaseLeft || 0) - 1),
  };

  if (feedback === null || frozen) {
    return next; // 유지 (G-10, G-12)
  }

  if (feedback === 'hard') {
    next.hardStreak = state.hardStreak + 1;
    if (next.hardStreak >= 2 && !isBodyweight(exercise)) {
      const reduced = roundToIncrement(state.workingKg * 0.9, exercise.increment, { down: true });
      next.workingKg = Math.max(exercise.startKg || 0, reduced);
      next.hardStreak = 0;
    }
    return next;
  }

  next.hardStreak = 0;
  if (feedback === 'ok') {
    next.repTarget = Math.min(max, state.repTarget + step);
    return next;
  }

  // easy
  if (!top) {
    next.repTarget = Math.min(max, state.repTarget + 2 * step);
    return next;
  }
  if (isBodyweight(exercise)) {
    const chain = exercise.progression || [];
    const i = chain.indexOf(state.variant);
    if (i >= 0 && i < chain.length - 1) {
      next.variant = chain[i + 1];
      next.repTarget = min;
    }
    return next;
  }
  const steps = ctx.exploration ? 2 : 1;
  const proposed = { ...next, workingKg: state.workingKg + steps * increaseStep(exercise), repTarget: min };
  return applySafetyCaps(state, proposed, exercise, today, { exploration: !!ctx.exploration });
}

// 마지막에 반드시 적용하는 안전 상한 (G-11)
export function applySafetyCaps(prevState, proposedState, exercise, today, { exploration = false } = {}) {
  const prevKg = prevState.workingKg;
  if (!(proposedState.workingKg > prevKg)) return proposedState;
  const inc = increaseStep(exercise);
  if (!inc) return { ...proposedState, workingKg: prevKg };

  const perIncrease = prevKg + (exploration ? 2 : 1) * inc;

  // 7일 전 시점의 무게: 그 시점 이전 마지막 기록과 7일 안의 기록 중 가장 낮은 값 (없으면 현재)
  const cutoff = addDays(today, -7);
  const hist = [...(proposedState.history || prevState.history || [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const candidates = [prevKg];
  let before = null;
  for (const h of hist) {
    if (h.date <= cutoff) before = h.kg;
    else candidates.push(h.kg);
  }
  if (before != null) candidates.push(before);
  const ref = Math.min(...candidates.filter((x) => typeof x === 'number'));
  // 7일 예외는 기구 최소 단위 1회만 (G-11: 20kg → 22.5kg). 증량폭(inc)이 아니다
  const unit = INCREMENTS[exercise.increment] || inc;
  const weekly = Math.max(ref * 1.1, ref + unit);

  const capped = Math.min(proposedState.workingKg, perIncrease, weekly);
  const rounded = roundToIncrement(capped, exercise.increment, { down: true });
  const kg = Math.max(prevKg, rounded);
  if (kg === prevKg) return { ...proposedState, workingKg: prevKg, repTarget: prevState.repTarget };
  return { ...proposedState, workingKg: kg };
}
