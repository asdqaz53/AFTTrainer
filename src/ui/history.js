// 화면들이 같이 쓰는 기록 읽기와 미리보기 계산
import { planSession, estimateMin } from '../core/planner.js';
import { defaultCheckIn } from '../core/checkin.js';

export const PHASE_NAMES = { P1: 'P1 기초', P2: 'P2 성장', P3: 'P3 AFT 맞춤', TAPER: '테이퍼' };

export async function loadHistory(store) {
  const [sessions, checkIns, stateList, bodyLogs, mockTests, setupNotes] = await Promise.all([
    store.list('sessions'), store.list('checkIns'), store.list('exerciseStates'), store.list('bodyLogs'), store.list('mockTests'), store.list('setupNotes'),
  ]);
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  return {
    sessions: sessions.sort(byDate),
    checkIns: checkIns.sort(byDate),
    states: Object.fromEntries(stateList.map((s) => [s.exerciseId, s])),
    bodyLogs: bodyLogs.sort(byDate),
    mockTests: mockTests.sort(byDate),
    setupNotes,
  };
}

export function lastCheckIn(hist) {
  return hist.checkIns.length ? hist.checkIns[hist.checkIns.length - 1] : null;
}

export function plan(ctx, hist, checkIn, extra = {}) {
  return planSession({
    today: ctx.today(), profile: ctx.profile, data: ctx.data, states: hist.states, sessions: hist.sessions,
    checkIn, recentCheckIns: hist.checkIns.slice(-6), seed: 1, ...extra,
  });
}

// 홈의 "다음:"은 헬스장 다음 차례를 보여 준다. 지난번이 집이었으면 첫 헬스장 기준 (홈트는 헬스장 차례를 바꾸지 않음)
export function previewPlan(ctx, hist) {
  const ci = { ...defaultCheckIn(lastCheckIn(hist), ctx.profile), id: 'preview', date: ctx.today() };
  if (ci.place === 'home' && ctx.profile.gyms.length) { ci.place = ctx.profile.gyms[0].id; ci.minutes = 60; }
  return plan(ctx, hist, ci);
}

export function sessionMinutes(ctx, session) {
  const byId = Object.fromEntries(ctx.data.exercises.map((e) => [e.id, e]));
  return Math.round(session.items.reduce((m, it) => m + estimateMin(it, byId), 0));
}

export function exerciseName(ctx, id) {
  const e = ctx.data.exercises.find((x) => x.id === id);
  return e ? e.name : id;
}
