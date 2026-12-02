// 대체 운동 고르기 (설계 6.8, S-01~S-04)
import { isUnlocked } from './locks.js';

export function isAvailable(ex, ctx) {
  if (!ex || ex.retired) return false;
  if (ctx.requireAnim !== false && !ex.anim) return false; // 1차 출시 범위 보호 (V-10)
  if ((ctx.excludeIds || []).includes(ex.id)) return false;
  const eq = ctx.equipment || [];
  if (!(ex.equipment || []).every((e) => eq.includes(e))) return false;
  if ((ex.joints || []).some((j) => (ctx.excludeJoints || []).includes(j))) return false;
  return isUnlocked(ex.id, ctx.unlockCtx || { p1WeeksDone: 0, formChecked: {} });
}

// 원래 운동이 되면 그것, 아니면 subs를 순서대로 깊이 우선. 순환은 방문 표시로 막는다
export function pickExercise(id, ctx) {
  const seen = new Set();
  const visit = (cur) => {
    if (seen.has(cur)) return null;
    seen.add(cur);
    const ex = ctx.exercisesById[cur];
    if (!ex) return null;
    if (isAvailable(ex, ctx)) return cur;
    for (const sub of ex.subs || []) {
      const r = visit(sub);
      if (r) return r;
    }
    return null;
  };
  return visit(id);
}

// "기구 사용 중": 같은 주 근육, 같은 종류, 지금 쓸 수 있는 운동. 세션에 이미 있는 운동은 뺀다
export function suggestAlternative(id, sessionIds, ctx) {
  const ex = ctx.exercisesById[id];
  if (!ex) return null;
  const exclude = [...new Set([...(ctx.excludeIds || []), id, ...sessionIds])];
  const c = { ...ctx, excludeIds: exclude };
  for (const sub of ex.subs || []) {
    const r = pickExercise(sub, c);
    if (r) return r;
  }
  const primary = (ex.muscles || [])[0];
  for (const other of Object.values(ctx.exercisesById)) {
    if (other.kind !== ex.kind || (other.muscles || [])[0] !== primary) continue;
    if (isAvailable(other, c)) return other.id;
  }
  return null;
}
