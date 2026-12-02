// 최고 기록 (설계 5.9). 저장하지 않고 세션·모의 AFT 기록에서 그때그때 계산한다 (K-08).
import { EVENTS } from './aft.js';

const isDone = (s) => !!s && s.completedAt != null;

// 세트의 실제 횟수(또는 초): 고친 값이 있으면 그것, 없으면 체크했을 때 목표 값, 아니면 0
export function setReps(set) {
  if (typeof set.reps === 'number') return set.reps;
  if (typeof set.sec === 'number') return set.sec;
  if (!set.done) return 0;
  return set.targetReps != null ? set.targetReps : set.targetSec || 0;
}

// 비교: 클수록 좋음. kg 기록은 [무게, 반복] 순서로 비교, run2mi는 작을수록 좋음
function better(key, a, b) {
  if (!b) return true;
  if (key === 'run2mi') return a.value < b.value;
  if (key.startsWith('kg:')) return a.value > b.value || (a.value === b.value && a.detail.reps > b.detail.reps);
  return a.value > b.value;
}

function sessionCandidates(s) {
  const out = [];
  for (const it of s.items || []) {
    if (it.skipped || it.kind === 'warmup') continue;
    if (it.kind === 'cardio') {
      if (typeof it.distanceKm === 'number' && it.distanceKm > 0) out.push({ key: 'runMaxKm', value: it.distanceKm, date: s.date, detail: { exerciseId: it.exerciseId } });
      continue;
    }
    const work = (it.sets || []).filter((x) => !x.warmup);
    if (!work.length) continue;
    const id = it.variant || it.exerciseId;
    const timed = work.some((x) => x.targetSec != null);
    const weighted = work.some((x) => typeof x.targetKg === 'number' && x.targetKg > 0);
    if (timed) {
      const best = Math.max(...work.map(setReps));
      if (best > 0) out.push({ key: `sec:${id}`, value: best, date: s.date, detail: {} });
    } else if (weighted) {
      const allMet = work.every((x) => setReps(x) >= x.targetReps);
      if (!allMet) continue; // K-01
      const kg = Math.min(...work.map((x) => (typeof x.kg === 'number' ? x.kg : x.targetKg)));
      out.push({ key: `kg:${id}`, value: kg, date: s.date, detail: { reps: Math.min(...work.map(setReps)) } });
    } else {
      const best = Math.max(...work.map(setReps));
      if (best > 0) out.push({ key: `reps:${id}`, value: best, date: s.date, detail: {} });
    }
  }
  return out;
}

function mockCandidates(m) {
  const out = [];
  const subs = m.substitutions || {};
  const estimated = Object.keys(subs).some((k) => subs[k]);
  for (const ev of EVENTS) {
    if (subs[ev]) continue; // 대체 종목 점수는 추정이라 섞지 않는다 (K-06)
    const v = m.scores && m.scores[ev];
    if (typeof v === 'number') out.push({ key: `aft:${ev}`, value: v, date: m.date, detail: {} });
  }
  if (!estimated && typeof m.total === 'number') out.push({ key: 'aft:total', value: m.total, date: m.date, detail: {} });
  const run = m.results && m.results['2MR'];
  if (!subs['2MR'] && typeof run === 'number') out.push({ key: 'run2mi', value: run, date: m.date, detail: {} });
  return out;
}

function fold(cands, into = {}) {
  for (const c of cands) {
    if (better(c.key, c, into[c.key])) into[c.key] = { value: c.value, date: c.date, detail: c.detail };
  }
  return into;
}

export function personalRecords({ sessions = [], mockTests = [] }) {
  const sorted = [...sessions].filter(isDone).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const rec = {};
  for (const s of sorted) fold(sessionCandidates(s), rec);
  for (const m of [...mockTests].sort((a, b) => (a.date < b.date ? -1 : 1))) fold(mockCandidates(m), rec);
  return rec;
}

// 이 세션이 그 전까지의 최고 기록을 넘은 항목. 이전 기록이 없으면 표시하지 않는다 (K-03)
export function newRecords(session, { sessions = [], mockTests = [] }) {
  const before = sessions.filter((s) => s.id !== session.id && s.date <= session.date);
  const prev = personalRecords({ sessions: before, mockTests: mockTests.filter((m) => m.date < session.date) });
  const mine = fold(sessionCandidates(session));
  const out = [];
  for (const key of Object.keys(mine)) {
    if (prev[key] && better(key, { ...mine[key] }, prev[key])) out.push({ key, value: mine[key].value, previous: prev[key].value });
  }
  return out;
}

// 같은 운동을 "아픔"으로 3번 연속 건너뛰면 경고 (RF-5b)
export function painSkipWarning(sessions, exerciseId) {
  const items = [];
  const sorted = [...sessions].filter(isDone).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const s of sorted) for (const it of s.items || []) if (it.exerciseId === exerciseId) items.push(it);
  const last = items.slice(-3);
  return last.length === 3 && last.every((it) => it.skipped === 'pain');
}
