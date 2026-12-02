// 러닝 계획 (설계 6.7). 러닝머신 기준 km/h.
import { addDays, weekStart } from './dates.js';

const WALK = 5.5;
const P1_RUN = 8;
const EASY = 8;
const FAST = 11;
const SLOW = 6.5;
const WARM = { label: '준비 걷기·조깅', sec: 300, kmh: 7 };
const COOL = { label: '정리 걷기', sec: 300, kmh: 6 };
const FALLBACK_WEEK_KM = 4.5;
const MIN_RUN_KM = 0.5;

const round1 = (x) => Math.round(x * 10) / 10;

export function segmentsDistanceKm(segments) {
  return segments.reduce((s, x) => s + (x.sec * x.kmh) / 3600, 0);
}

const MAX_KMH = 16;
export function goalKmh(mock2mrSec) {
  return Math.min(MAX_KMH, round1((3.2187 / (mock2mrSec * 0.95)) * 3600));
}

function plan(type, segments, countDistance = true) {
  return { type, segments, distanceKm: countDistance ? segmentsDistanceKm(segments) : 0 };
}

function walkRun(weekIndex, budgetSec) {
  const w = Math.max(1, weekIndex);
  let run = Math.min(1200, 60 + 30 * (w - 1));
  const walk = run >= 1200 ? 0 : Math.max(60, 120 - 15 * (w - 1));
  const cycle = run + walk;
  let cycles = Math.min(8, Math.floor(budgetSec / cycle));
  if (cycles < 1) {
    cycles = 1;
    run = Math.max(30, Math.floor(budgetSec / 3));
  }
  const segments = [];
  for (let i = 0; i < cycles; i++) {
    segments.push({ label: '뛰기', sec: run, kmh: P1_RUN });
    if (walk) segments.push({ label: '걷기', sec: Math.min(walk, budgetSec - segments.reduce((s, x) => s + x.sec, 0)), kmh: WALK });
  }
  return plan('walkrun', segments.filter((s) => s.sec > 0));
}

function sumKm(runs) {
  return runs.reduce((s, r) => s + (r.distanceKm || 0), 0);
}

function lastTwoHard(runs) {
  const sorted = [...runs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const last = sorted.slice(-2);
  return last.length === 2 && last.every((r) => r.feedback === 'hard');
}

export function runPlan({ today, phase, weekIndex, lastRuns = [], timeMin, mock2mrSec = null, painJoints = [], hiitAllowed = false, runsPerWeek = 3 }) {
  const budgetSec = Math.max(0, Math.round(timeMin * 60));
  // 2마일 10분 미만은 입력 실수로 보고 쓰지 않는다
  if (mock2mrSec != null && mock2mrSec < 600) mock2mrSec = null;
  if (painJoints.includes('knee') || painJoints.includes('ankle')) {
    return plan('bike', [{ label: '실내 자전거', sec: Math.min(budgetSec, 1800), kmh: 0 }], false);
  }
  if (phase === 'P1') return walkRun(weekIndex, budgetSec);

  const ws = weekStart(today);
  const thisWeek = lastRuns.filter((r) => r.date >= ws && r.date <= today);
  // 기준: 지난주 거리. 한 주를 적게 뛰었으면 최근 4주 최고의 절반 아래로는 내리지 않는다.
  // 14일 넘게 안 뛰었으면 처음 기준으로 돌아간다 (공백 복귀)
  let peak = 0;
  for (let k = 1; k <= 4; k++) {
    const from = addDays(ws, -7 * k);
    const to = addDays(ws, -7 * (k - 1));
    peak = Math.max(peak, sumKm(lastRuns.filter((r) => r.date >= from && r.date < to)));
  }
  const lastWeek = sumKm(lastRuns.filter((r) => r.date >= addDays(ws, -7) && r.date < ws));
  const recent = lastRuns.some((r) => r.date >= addDays(today, -14) && r.date < today && r.distanceKm > 0);
  const lastWeekKm = recent ? Math.max(lastWeek, peak * 0.5) || FALLBACK_WEEK_KM : FALLBACK_WEEK_KM;
  const noIncrease = lastTwoHard(lastRuns.filter((r) => r.date < ws)) || lastTwoHard(lastRuns.filter((r) => r.date <= today));
  let weekly = noIncrease || !recent ? lastWeekKm : lastWeekKm * 1.1;
  if (phase === 'TAPER') weekly = lastWeekKm * 0.5;
  const remaining = weekly - sumKm(thisWeek);
  const target = Math.min(remaining, weekly / Math.max(1, runsPerWeek));

  const easyKmh = mock2mrSec ? round1(goalKmh(mock2mrSec) * 0.8) : EASY;
  if (target < MIN_RUN_KM) {
    return plan('easy', [{ label: '빠르게 걷기', sec: Math.min(budgetSec, 1200), kmh: 6 }], false);
  }

  const wc = segmentsDistanceKm([WARM, COOL]);
  const mainBudget = budgetSec - WARM.sec - COOL.sec;

  if (hiitAllowed && phase === 'P3' && mock2mrSec) {
    const g = goalKmh(mock2mrSec);
    const tempoSec = Math.floor(Math.min(((target - wc) / g) * 3600, mainBudget));
    if (tempoSec >= 300) return plan('tempo', [WARM, { label: '목표 페이스', sec: tempoSec, kmh: g }, COOL]);
  } else if (hiitAllowed && phase !== 'TAPER') {
    const repKm = segmentsDistanceKm([{ sec: 60, kmh: FAST }, { sec: 120, kmh: SLOW }]);
    const reps = Math.min(10, Math.floor((target - wc) / repKm + 1e-9), Math.floor(mainBudget / 180));
    if (reps >= 3) {
      const segs = [WARM];
      for (let i = 0; i < reps; i++) segs.push({ label: '빠르게', sec: 60, kmh: FAST }, { label: '천천히', sec: 120, kmh: SLOW });
      segs.push(COOL);
      return plan('interval', segs);
    }
  }
  const sec = Math.floor(Math.min((target / easyKmh) * 3600, budgetSec));
  return plan('easy', [{ label: '쉬운 달리기', sec, kmh: easyKmh }]);
}
