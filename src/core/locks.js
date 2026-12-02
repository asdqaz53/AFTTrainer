// 바벨 운동 잠금 (설계 6.6, L-12, L-13)

export const LOCKED = ['bench_press', 'barbell_squat', 'barbell_deadlift', 'trapbar_deadlift'];

export function unlockWeeks(exerciseId) {
  if (exerciseId === 'trapbar_deadlift') return 4;
  return LOCKED.includes(exerciseId) ? 6 : 0;
}

export function isUnlocked(exerciseId, { p1WeeksDone, formChecked }) {
  if (!LOCKED.includes(exerciseId)) return true;
  return p1WeeksDone >= unlockWeeks(exerciseId) && !!(formChecked && formChecked[exerciseId]);
}

export function needsBenchSafetyConfirm(profile) {
  return !(profile && profile.benchSafetyConfirmedAt);
}
