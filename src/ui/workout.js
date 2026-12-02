// 진행 중 세션 다루기: 지금 할 운동·세트, 세트 완료와 되돌리기, 대체 운동, 세션 끝내기
import { nextState, initialState } from '../core/progression.js';
import { newRecords, setReps } from '../core/records.js';
import { daysBetween } from '../core/dates.js';
import { roundToIncrement } from '../core/units.js';

export function byIdOf(ctx) {
  if (!ctx._byId) ctx._byId = Object.fromEntries(ctx.data.exercises.map((e) => [e.id, e]));
  return ctx._byId;
}

export function currentIndex(session) {
  const i = session.items.findIndex((it) => !it.finished);
  return i === -1 ? session.items.length : i;
}

export function nextSetIndex(item) {
  const i = item.sets.findIndex((s) => !s.done);
  return i === -1 ? item.sets.length : i;
}

export function workSets(item) {
  return item.sets.filter((s) => !s.warmup);
}

export function displayId(item) {
  return item.variant || item.exerciseId;
}

export function restSecFor(ctx, item, setIdx) {
  const ex = byIdOf(ctx)[item.exerciseId];
  if (item.sets[setIdx] && item.sets[setIdx].warmup) return 60;
  return (ex && ex.restSec) || ctx.settings.restSecDefault || 90;
}

// "기구 사용 중"으로 바꾼 운동의 새 카드. 세트 수는 원래 카드의 본 세트 수를 따른다
export function buildItemFor(ctx, states, altId, template) {
  const ex = byIdOf(ctx)[altId];
  const st = states[altId] || initialState(ex);
  const n = workSets(template).length || ex.sets;
  const weighted = ex.increment !== 'bodyweight';
  const timed = ex.unit === 'sec';
  let kg = st.workingKg;
  if (weighted && template.sore) kg = roundToIncrement(kg * 0.8, ex.increment, { down: true });
  const sets = Array.from({ length: n }, () => {
    const s = timed ? { targetSec: st.repTarget } : { targetReps: st.repTarget };
    if (weighted) s.targetKg = kg;
    s.done = false;
    return s;
  });
  const item = { exerciseId: altId, kind: ex.kind === 'aft' ? 'aft' : 'strength', priority: template.priority, sets, feedback: null, skipped: null, note: '', replaced: template.exerciseId };
  if (ex.progression && ex.progression.length) item.variant = st.variant || ex.progression[0];
  if (template.sore) { item.sore = true; item.noIncrease = true; }
  return item;
}

// 세션 끝내기: 운동별로 nextState를 적용하고 세션을 기록에 넣는다. 요약에 쓸 변화와 최고 기록을 돌려준다
export async function finishSession(ctx, session, hist) {
  const byId = byIdOf(ctx);
  // 두 번 눌러도 한 번만: 이미 끝난 세션이면 아무것도 바꾸지 않는다
  const existing = await ctx.store.get('sessions', session.id);
  if (existing && existing.completedAt) {
    await ctx.store.saveCurrentSession(null);
    return { session: existing, changes: [], records: [], minutes: 0, duplicate: true };
  }
  const puts = [];
  const today = session.date;
  const changes = [];
  const exploration = daysBetween(ctx.profile.startDate, today) < 14;
  for (const it of session.items) {
    if (it.kind === 'cardio') {
      const ran = it.sets.some((s) => s.done);
      const km = typeof it.coveredKm === 'number' ? it.coveredKm : it.run ? it.run.distanceKm || 0 : 0;
      it.distanceKm = ran ? Math.round(km * 100) / 100 : 0;
      continue;
    }
    if (session.mode === 'mockAft' || it.kind === 'warmup' || it.skipped) continue;
    const ex = byId[it.exerciseId];
    if (!ex) continue;
    const work = workSets(it);
    if (!work.some((s) => s.done || typeof s.reps === 'number' || typeof s.sec === 'number')) continue;
    const prev = hist.states[it.exerciseId] || initialState(ex);
    const res = {
      sets: work.map((s) => ({ reps: setReps(s), done: !!s.done })),
      feedback: it.feedback == null ? null : it.feedback,
      kg: typeof work[0].targetKg === 'number' ? work[0].targetKg : undefined,
    };
    const next = nextState(prev, res, {
      exercise: ex, today, lightDay: !!session.lightDay, deload: !!session.deload,
      noIncrease: !!(session.noIncrease || it.noIncrease), exploration,
    });
    puts.push(['exerciseStates', next]);
    changes.push({ name: ex.name, text: describeChange(ex, prev, next) });
  }
  const done = { ...session, rest: null, completedAt: ctx.now() };
  delete done.notices;
  await ctx.store.commit([...puts, ['sessions', done]], { clearCurrent: true });
  for (const [, st] of puts) hist.states[st.exerciseId] = st;
  const records = newRecords(done, { sessions: hist.sessions, mockTests: hist.mockTests });
  const minutes = Math.max(1, Math.round((done.completedAt - (session.startedAt || done.completedAt)) / 60000));
  return { session: done, changes, records, minutes };
}

function describeChange(ex, prev, next) {
  if (next.variant && prev.variant !== next.variant) return `다음 단계로! ${next.repTarget}회부터`;
  if (next.workingKg > prev.workingKg) return `${prev.workingKg} → ${next.workingKg} kg`;
  if (next.workingKg < prev.workingKg) return `${prev.workingKg} → ${next.workingKg} kg (조금 가볍게)`;
  const unit = ex.unit === 'sec' ? '초' : '회';
  if (next.repTarget !== prev.repTarget) return `${prev.repTarget} → ${next.repTarget}${unit}`;
  return '그대로';
}

// 본 세트·유산소·모의 AFT 기록이 하나라도 있으면 true. 아무것도 안 했으면 기록하지 않는다
export function hasWork(session) {
  return session.items.some((it) => it.kind !== 'warmup' && (!it.skipped || it.partial) && (it.sets || []).some((s) => !s.warmup && (s.done || typeof s.reps === 'number' || typeof s.sec === 'number')));
}
