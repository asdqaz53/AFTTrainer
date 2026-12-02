// 공백 복귀 (설계 6.5). 공백은 마지막 헬스장 세션 기준으로 센다.
import { daysBetween } from './dates.js';
import { roundToIncrement } from './units.js';

const NONE = { factor: 1, setDelta: 0, noIncreaseSessions: 0, resetToP1End: false };

export function gapAdjustment(lastGymDate, today) {
  if (!lastGymDate) return { ...NONE };
  const days = daysBetween(lastGymDate, today);
  if (days < 7) return { ...NONE };
  if (days < 14) return { factor: 0.9, setDelta: 0, noIncreaseSessions: 1, resetToP1End: false };
  if (days < 28) return { factor: 0.8, setDelta: -1, noIncreaseSessions: 2, resetToP1End: false };
  return { factor: 0.7, setDelta: -1, noIncreaseSessions: 2, resetToP1End: true };
}

// 무게 운동만 줄인다. 맨몸 운동은 홈트에서 이어진 진행을 그대로 둔다 (H-06)
export function applyGap(state, adj, exercise) {
  if (adj.factor === 1) return state;
  if (exercise.kind === 'bodyweight' || exercise.increment === 'bodyweight' || !state.workingKg) return state;
  const reduced = roundToIncrement(state.workingKg * adj.factor, exercise.increment, { down: true });
  return {
    ...state,
    workingKg: Math.max(exercise.startKg || 0, reduced),
    noIncreaseLeft: Math.max(state.noIncreaseLeft || 0, adj.noIncreaseSessions),
  };
}
