// AFT 점수 계산 (설계 11.2). 점수표 데이터는 인자로 받는다.
import { kgToLbsFloor } from './units.js';
import { ageOn } from './dates.js';

export const EVENTS = ['MDL', 'HRP', 'SDC', 'PLK', '2MR'];

export function ageBandFor(age, ageBands) {
  for (const band of ageBands) {
    const plus = /^(\d+)\+$/.exec(band);
    if (plus) {
      if (age >= Number(plus[1])) return band;
      continue;
    }
    const m = /^(\d+)-(\d+)$/.exec(band);
    if (m && age >= Number(m[1]) && age <= Number(m[2])) return band;
  }
  return null;
}

// 두 값 사이면 달성한 쪽의 낮은 점수. 범위 밖은 0 또는 100.
export function scoreEvent(scoring, event, value, { ageBand, column }) {
  const ev = scoring.events[event];
  const rows = ev && ev.table[ageBand] && ev.table[ageBand][column];
  if (!rows || !rows.length || value == null || !Number.isFinite(value)) return null;
  const higher = ev.better === 'higher';
  let best = null;
  for (const [v, pts] of rows) {
    const achieved = higher ? value >= v : value <= v;
    if (achieved && (best === null || pts > best)) best = pts;
  }
  return best === null ? 0 : best;
}

function sexColumn(profile) {
  if (profile.standard === 'combat') return 'M|C';
  return profile.sex === 'F' ? 'F' : 'M|C';
}

function scoreAll(scoring, results, ageBand, column) {
  const scores = {};
  for (const ev of EVENTS) {
    let v = results[ev];
    if (v == null || v === '') { scores[ev] = null; continue; }
    if (ev === 'MDL') v = kgToLbsFloor(v);
    scores[ev] = scoreEvent(scoring, ev, v, { ageBand, column });
  }
  const complete = EVENTS.every((e) => scores[e] != null);
  const total = complete ? EVENTS.reduce((s, e) => s + scores[e], 0) : null;
  const passFor = (std) => {
    const rule = scoring.standards[std];
    return complete && EVENTS.every((e) => scores[e] >= rule.minEach) && total >= rule.minTotal;
  };
  return { scores, total, pass: { general: passFor('general'), combat: passFor('combat') } };
}

export function scoreMockTest(scoring, profile, results, date, { substitutions = {} } = {}) {
  const age = ageOn(profile.birthYear, date);
  const ageBand = ageBandFor(age, scoring.ageBands);
  const column = sexColumn(profile);
  const base = {
    ageBand,
    column,
    standard: profile.standard,
    scoringVersion: scoring.version,
    estimated: Object.keys(substitutions).some((k) => substitutions[k]),
    scoringUnverified: scoring.verifiedAt == null,
  };
  if (!ageBand) {
    return { ...base, scores: {}, total: null, pass: { general: false, combat: false }, reason: '점수표에 없는 나이대' };
  }
  return { ...base, ...scoreAll(scoring, results, ageBand, column) };
}

// 옛 기록을 현재 점수표로 다시 계산한다. 원래 필드는 건드리지 않는다 (A-12)
export function rescore(mockTest, scoring) {
  if (!mockTest.ageBand) return { rescored: { scores: {}, total: null, pass: { general: false, combat: false } }, scoringVersion: scoring.version };
  return { rescored: scoreAll(scoring, mockTest.results, mockTest.ageBand, mockTest.column), scoringVersion: scoring.version };
}
