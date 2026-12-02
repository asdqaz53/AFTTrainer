// 오늘의 세션 만들기 (설계 6.2~6.11). 날짜·기록·체크인을 받아 같은 입력이면 항상 같은 세션을 만든다 (L-01).
import { phaseFor, isDeloadWeek } from './phases.js';
import { resolveEnlist } from './profile.js';
import { deriveAdjustments, effectiveDaysPerWeek, canPlan } from './checkin.js';
import { gapAdjustment, applyGap } from './gaps.js';
import { initialState } from './progression.js';
import { pickExercise } from './substitutes.js';
import { runPlan } from './running.js';
import { isUnlocked, needsBenchSafetyConfirm } from './locks.js';
import { roundToIncrement } from './units.js';
import { daysBetween, weekStart } from './dates.js';

export const PLAN_VERSION = 1;
const WORK_SEC = 45;
const WARMUP_MIN = 7;
const MIN_CARDIO_MIN = 10;
const CARDIO_CAP = { light: 15, easy: 40, interval: 40 };
export const JOINT_NAMES = { shoulder: '어깨', elbow: '팔꿈치', wrist: '손목', lowerback: '허리', knee: '무릎', ankle: '발목' };

const isDone = (s) => !!s && s.completedAt != null;
const maxDate = (dates) => dates.reduce((m, d) => (m === null || d > m ? d : m), null);

// 세션 날짜는 시작한 날짜다. 완료 시각과 무관하다 (RF-1)
export function sessionDate(session) {
  return session.date;
}

export function weeklyCount(sessions, today) {
  const ws = weekStart(today);
  return sessions.filter((s) => isDone(s) && sessionDate(s) >= ws && sessionDate(s) <= today).length;
}

// 이 단계에서 끝낸 헬스장 세션 수로 "다음 차례"를 정한다. 홈트·모의 AFT는 세지 않는다 (L-02, L-16, RF-2)
export function nextSlotIndex(sessions, phase, days) {
  const n = sessions.filter((s) => isDone(s) && s.mode === 'gym' && s.phase === phase).length;
  return days > 0 ? n % days : 0;
}

export function estimateMin(item, byId) {
  if (item.estMin != null) return item.estMin;
  if (item.kind === 'cardio') return item.run ? item.run.segments.reduce((a, s) => a + s.sec, 0) / 60 : 0;
  const ex = byId[item.variant || item.exerciseId] || byId[item.exerciseId];
  const rest = ex ? ex.restSec : 60;
  return item.sets.reduce((m, s) => m + ((s.targetSec != null ? s.targetSec : WORK_SEC) + rest) / 60, 0);
}

function warmupItems() {
  return [
    { exerciseId: 'march_in_place', kind: 'warmup', estMin: 5, sets: [{ targetSec: 300, done: false }], feedback: null, skipped: null, note: '' },
    { exerciseId: 'dynamic_stretch', kind: 'warmup', estMin: 2, sets: [{ targetReps: 10, done: false }, { targetReps: 10, done: false }], feedback: null, skipped: null, note: '' },
  ];
}

// 마지막 헬스장 복귀가 28일 이상 공백 뒤였고 그 뒤 7일이 안 지났으면 P1 마지막 주로 본다 (설계 6.5)
function p1ReturnActive(gymDates, today, gapNow) {
  if (gapNow.resetToP1End) return true;
  const ds = [...gymDates].sort();
  for (let i = ds.length - 1; i >= 1; i--) {
    if (daysBetween(ds[i], today) >= 7) break;
    if (daysBetween(ds[i - 1], ds[i]) >= 28) return true;
  }
  return false;
}

function lastRunsOf(done) {
  const runs = [];
  for (const s of done) {
    for (const it of s.items || []) {
      if (it.kind === 'cardio' && typeof it.distanceKm === 'number') runs.push({ date: s.date, distanceKm: it.distanceKm, feedback: it.feedback || null });
    }
  }
  return runs;
}

function last2mrSec(done) {
  const mocks = done.filter((s) => s.mode === 'mockAft').sort((a, b) => (a.date < b.date ? 1 : -1));
  for (const m of mocks) {
    const it = (m.items || []).find((i) => i.aftEvent === '2MR');
    if (it && typeof it.result === 'number') return it.result;
  }
  return null;
}

function blankSession({ today, sessions, phase, place, mode, slotId, slotName, checkIn }) {
  const sameDay = sessions.filter((s) => s.date === today).length;
  return {
    schemaVersion: 1,
    id: `${today}-${sameDay + 1}`,
    date: today,
    phase,
    place,
    mode,
    slotId,
    slotName,
    checkInId: checkIn.id,
    planVersion: PLAN_VERSION,
    items: [],
    dropped: [],
    startedAt: null,
    completedAt: null,
  };
}

function mockAftSession(base, { equipment, unlockCtx }) {
  const has = (q) => equipment.includes(q);
  const ev = (aftEvent, exerciseId, extra = {}) => ({
    exerciseId, kind: 'aft', aftEvent, sets: [{ done: false }], result: null, feedback: null, skipped: null, note: '', ...extra,
  });
  const mdlSub = has('trapbar') ? null : has('barbell') ? 'barbell_deadlift' : 'db_rdl';
  const items = [
    ...warmupItems(),
    ev('MDL', mdlSub || 'trapbar_deadlift', {
      lightTest: !isUnlocked('trapbar_deadlift', unlockCtx) || (mdlSub === 'barbell_deadlift' && !isUnlocked('barbell_deadlift', unlockCtx)),
      substitution: mdlSub,
    }),
    ev('HRP', 'pushup_hand_release'),
    ev('SDC', has('sled') ? 'sled_drag' : 'shuttle_farmers', { substitution: has('sled') ? null : 'shuttle' }),
    ev('PLK', 'plank'),
    ev('2MR', 'treadmill', { outdoor: !has('treadmill') }),
  ];
  return { ...base, items, lightDay: false, deload: false, taper: false, noIncrease: true };
}

export function planSession(input) {
  const { today, profile, data, states = {}, sessions = [], checkIn, recentCheckIns = [] } = input;
  const notices = [];
  const stateUpdates = {};
  const can = canPlan(profile);
  if (!can.ok) return { session: null, notices: [can.reason], stateUpdates };

  const byId = Object.fromEntries(data.exercises.map((e) => [e.id, e]));
  const enlist = resolveEnlist(profile);
  const adj = deriveAdjustments(checkIn, recentCheckIns);
  const home = adj.place === 'home';
  const gym = home ? null : profile.gyms.find((g) => g.id === adj.place) || profile.gyms[0];
  const place = home ? 'home' : gym.id;
  const equipment = home ? [] : gym.equipment;
  const done = sessions.filter(isDone);

  if (adj.needsDoctorNotice) notices.push('관절 통증이 3일 넘게 가면 운동을 멈추고 병원 진료를 받으세요');
  if (adj.painWarning) notices.push(`${JOINT_NAMES[adj.painWarning.joint] || adj.painWarning.joint} 통증이 ${adj.painWarning.streak}회 연속이에요. 쉬면서 진료를 받아 보세요`);

  const gymDates = done.filter((s) => (s.mode === 'gym' || s.mode === 'mockAft') && s.date <= today).map((s) => s.date);
  const lastGymDate = maxDate(gymDates);
  const gap = home ? gapAdjustment(null, today) : gapAdjustment(lastGymDate, today);
  const ph = phaseFor({ startDate: profile.startDate, enlist, today });
  const p1Return = !home && p1ReturnActive(gymDates, today, gap);
  const phase = p1Return ? 'P1' : ph.phase;
  if (gap.factor < 1) notices.push(`${daysBetween(lastGymDate, today)}일 쉬었어요. 무게를 ${Math.round((1 - gap.factor) * 100)}% 낮췄어요`);
  if (p1Return) notices.push('오래 쉬어서 이번 주는 기초 단계로 돌아가요');

  const unlockCtx = { p1WeeksDone: ph.p1WeeksDone, formChecked: profile.formChecked || {} };
  const days = effectiveDaysPerWeek(profile, today);

  // 모의 AFT 날 (L-08)
  const lastMock = maxDate(done.filter((s) => s.mode === 'mockAft').map((s) => s.date));
  if (!home && (phase === 'P2' || phase === 'P3') && daysBetween(lastMock || profile.startDate, today) >= 28) {
    if (adj.excludedJoints.length) {
      notices.push('통증이 있어 모의 AFT는 다음으로 미뤘어요');
    } else {
      const base = blankSession({ today, sessions, phase, place, mode: 'mockAft', slotId: 'mock', slotName: '모의 AFT', checkIn });
      return { session: mockAftSession(base, { equipment, unlockCtx }), notices: [...notices, '오늘은 모의 AFT 날이에요'], stateUpdates };
    }
  }

  const deload = !home && !p1Return && isDeloadWeek({ startDate: profile.startDate, enlist, today });
  const taper = !home && phase === 'TAPER';
  let slot;
  let slotId;
  let runsPerWeek = 3;
  if (home) {
    const key = adj.timeMin <= 20 ? 20 : 30;
    slot = data.programs.home[String(key)][0];
    slotId = `home-${key}`;
  } else {
    const frame = data.programs[phase][String(days)];
    slot = frame[nextSlotIndex(sessions, phase, frame.length)];
    runsPerWeek = Math.max(1, frame.filter((f) => (f.cardio === 'easy' || f.cardio === 'interval') && !(f.lowerDay && f.cardio === 'interval')).length);
    slotId = slot.id;
  }
  const session = blankSession({ today, sessions, phase, place, mode: home ? 'home' : 'gym', slotId, slotName: slot.name, checkIn });
  if (adj.lightDay) notices.push('오늘은 가벼운 날이에요. 무게를 올리지 않아요');
  if (deload) notices.push('이번 주는 회복 주간이에요. 세트를 줄여요');

  // 운동 고르기
  const used = new Set();
  const strength = [];
  for (const si of slot.items) {
    const id = pickExercise(si.exerciseId, { exercisesById: byId, equipment, unlockCtx, excludeIds: [...used], excludeJoints: adj.excludedJoints });
    if (!id) { session.dropped.push(si.exerciseId); continue; }
    const ex = byId[id];
    let state = states[id] || initialState(ex);
    if (gap.factor < 1) {
      const g = applyGap(state, gap, ex);
      if (g !== state) { stateUpdates[id] = g; state = g; }
    }
    const variant = ex.progression && ex.progression.length ? state.variant || ex.progression[0] : null;
    if (variant && byId[variant] && byId[variant].joints.some((j) => adj.excludedJoints.includes(j))) { session.dropped.push(id); continue; }
    used.add(id);

    let n = ex.sets;
    const floor = Math.min(2, ex.sets);
    if (adj.setDelta) n = Math.max(floor, n + adj.setDelta);
    if (gap.setDelta) n = Math.max(floor, n + gap.setDelta);
    if (deload) n = Math.ceil(n * 0.6);
    if (taper) n = Math.ceil(n * 0.5);
    n = Math.max(1, n);

    const weighted = ex.increment !== 'bodyweight';
    const sore = (adj.soreParts || []).includes(ex.muscles[0]);
    let kg = state.workingKg;
    if (weighted && sore) kg = roundToIncrement(kg * 0.8, ex.increment, { down: true });
    const timed = ex.unit === 'sec';
    const set = () => {
      const s = timed ? { targetSec: state.repTarget } : { targetReps: state.repTarget };
      if (weighted) s.targetKg = kg;
      s.done = false;
      return s;
    };
    const item = {
      exerciseId: id,
      kind: ex.kind === 'aft' ? 'aft' : 'strength',
      priority: si.priority,
      sets: Array.from({ length: n }, set),
      feedback: null,
      skipped: null,
      note: '',
    };
    if (variant) item.variant = variant;
    if (si.aftRelated) item.aftRelated = true;
    if (si.aftEvent || ex.aft) item.aftEvent = si.aftEvent || ex.aft;
    if (sore) item.sore = true;
    if (id === 'bench_press' && needsBenchSafetyConfirm(profile)) item.safetyConfirm = true;
    if (!home && ex.increment === 'machine' && state.lastDoneDate && !done.some((s) => s.place === place && (s.items || []).some((i) => i.exerciseId === id))) {
      item.firstAtGym = true;
      notices.push(`처음 쓰는 기구: ${ex.name}. 가볍게 시작해서 맞추세요`);
    }
    strength.push(item);
  }

  // 시간 맞추기 (C-01, C-02): 우선순위 3 → 2 → 마무리 유산소 → 세트 줄이기 → 주 운동
  const budget = adj.timeMin;
  let cardioKind = home ? null : slot.cardio;
  if (cardioKind && slot.lowerDay && cardioKind === 'interval') cardioKind = 'light'; // L-11
  const withWarmSets = (list) => {
    const out = list.map((it) => ({ ...it, sets: it.sets.slice() }));
    const first = out.find((it) => it.sets.length && it.sets[0].targetKg > 0);
    if (first) {
      const ex = byId[first.exerciseId];
      const w = (f) => ({ targetReps: first.sets[0].targetReps, targetKg: roundToIncrement(first.sets[0].targetKg * f, ex.increment, { down: true }), warmup: true, done: false });
      first.sets.unshift(w(0.4), w(0.6));
    }
    return out;
  };
  const cost = (list) => WARMUP_MIN + withWarmSets(list).reduce((m, it) => m + estimateMin(it, byId), 0);
  let list = strength.slice();
  const drop = (pred) => {
    for (let i = list.length - 1; i >= 0; i--) {
      if (pred(list[i])) { session.dropped.push(list[i].exerciseId); list.splice(i, 1); return true; }
    }
    return false;
  };
  const reserve = () => (cardioKind ? MIN_CARDIO_MIN : 0);
  while (cost(list) + reserve() > budget && (drop((it) => it.priority === 3) || drop((it) => it.priority === 2 && !it.aftRelated) || drop((it) => it.priority === 2))) { /* 줄이는 중 */ }
  if (cost(list) + reserve() > budget && cardioKind) { cardioKind = null; }
  const trimSet = () => {
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].sets.length > 2) { list[i] = { ...list[i], sets: list[i].sets.slice(0, -1) }; return true; }
    }
    return false;
  };
  while (cost(list) > budget && (trimSet() || drop((it) => !it.aftRelated) || drop(() => true))) { /* 줄이는 중 */ }
  if (session.dropped.length) notices.push(`시간에 맞춰 ${session.dropped.length}개 운동을 뺐어요`);

  const items = [...warmupItems(), ...withWarmSets(list)];
  let used2 = cost(list);

  // 마무리 유산소
  if (cardioKind) {
    const remaining = Math.floor(budget - used2);
    const minutes = Math.min(remaining, CARDIO_CAP[cardioKind] || 15);
    if (minutes >= MIN_CARDIO_MIN) {
      const painLeg = adj.excludedJoints.includes('knee') || adj.excludedJoints.includes('ankle');
      let run;
      if (cardioKind === 'light') {
        run = painLeg
          ? { type: 'bike', segments: [{ label: '실내 자전거 (가볍게)', sec: minutes * 60, kmh: 0 }], distanceKm: 0 }
          : { type: 'light', segments: [{ label: '빠르게 걷기 (경사 3%)', sec: minutes * 60, kmh: 6 }], distanceKm: 0 };
      } else {
        run = runPlan({
          today, phase, weekIndex: p1Return ? 8 : ph.weekInPhase, lastRuns: lastRunsOf(done), timeMin: minutes, mock2mrSec: last2mrSec(done),
          painJoints: adj.excludedJoints, runsPerWeek, hiitAllowed: cardioKind === 'interval' && !slot.lowerDay && !adj.swapHiit && !deload,
        });
      }
      const machine = run.type === 'bike' ? 'bike' : 'treadmill';
      const available = machine === 'treadmill' || equipment.includes('bike');
      if (available) {
        const total = run.segments.reduce((a, s) => a + s.sec, 0);
        const it = { exerciseId: machine, kind: 'cardio', run, sets: [{ targetSec: total, done: false }], feedback: null, skipped: null, note: '' };
        if (machine === 'treadmill' && !equipment.includes('treadmill')) it.outdoor = true;
        if (run.type === 'interval' || run.type === 'tempo' || run.type === 'easy' || run.type === 'walkrun') it.aftEvent = '2MR';
        items.push(it);
        used2 += total / 60;
      }
    }
  }

  session.items = items;
  session.lightDay = adj.lightDay;
  session.deload = deload;
  session.taper = taper;
  session.noIncrease = adj.lightDay || deload || gap.noIncreaseSessions > 0;
  return { session, notices, stateUpdates };
}
