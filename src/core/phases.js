// 단계 계산 (설계 6.1). 단계는 날짜로만 정한다 (P-07).
import { addDays, daysBetween } from './dates.js';

function enlistDay({ year, month }) {
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

function layout(startDate, enlist) {
  const D = enlistDay(enlist);
  const d16 = addDays(D, -7 * 16);
  const d1 = addDays(D, -7);
  const weeksToD16 = Math.floor(daysBetween(startDate, d16) / 7);
  const p1Weeks = Math.min(12, Math.max(4, weeksToD16)); // 기초 단계 4~12주 (결정 57)
  const p1End = addDays(startDate, 7 * p1Weeks);
  return { d16, d1, p1Weeks, p1End, shortWarning: weeksToD16 < 4 };
}

const weeksFrom = (from, today) => Math.floor(daysBetween(from, today) / 7);

export function phaseFor({ startDate, enlist, today }) {
  const L = layout(startDate, enlist);
  const w = Math.max(0, weeksFrom(startDate, today));
  const p1WeeksDone = Math.min(w, L.p1Weeks);
  const base = { p1WeeksDone, shortWarning: L.shortWarning };
  if (daysBetween(L.d1, today) >= 0) {
    return { phase: 'TAPER', weekInPhase: weeksFrom(L.d1, today) + 1, ...base };
  }
  if (w < L.p1Weeks) return { phase: 'P1', weekInPhase: w + 1, ...base };
  if (daysBetween(L.d16, today) < 0) return { phase: 'P2', weekInPhase: weeksFrom(L.p1End, today) + 1, ...base };
  const p3Start = daysBetween(L.d16, L.p1End) > 0 ? L.p1End : L.d16;
  return { phase: 'P3', weekInPhase: weeksFrom(p3Start, today) + 1, ...base };
}

// 회복 주간: P1 이후 6주마다 6번째 주. P1·테이퍼는 제외 (설계 6.2)
export function isDeloadWeek({ startDate, enlist, today }) {
  const { phase } = phaseFor({ startDate, enlist, today });
  if (phase !== 'P2' && phase !== 'P3') return false;
  const L = layout(startDate, enlist);
  const k = weeksFrom(L.p1End, today);
  return k >= 0 && k % 6 === 5;
}
