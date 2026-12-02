import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { pickExercise, suggestAlternative } from '../../src/core/substitutes.js';

const list = JSON.parse(readFileSync(new URL('../fixtures/exercises-small.json', import.meta.url), 'utf8'));
const exercisesById = Object.fromEntries(list.map((e) => [e.id, e]));
const ALL_EQ = ['trapbar', 'barbell', 'dumbbell', 'sled', 'leg_press', 'leg_curl', 'cable'];
const unlocked = { p1WeeksDone: 8, formChecked: { trapbar_deadlift: '2027-01-01', barbell_deadlift: '2027-01-01' } };
const ctx = (patch = {}) => ({ exercisesById, equipment: ALL_EQ, unlockCtx: unlocked, excludeIds: [], excludeJoints: [], ...patch });
const without = (...names) => ALL_EQ.filter((e) => !names.includes(e));

describe('substitutes', () => {
  it('S-01 트랩바 없음 → 바벨 데드리프트, 둘 다 없음 → 덤벨 루마니안', () => {
    expect(pickExercise('trapbar_deadlift', ctx())).toBe('trapbar_deadlift');
    expect(pickExercise('trapbar_deadlift', ctx({ equipment: without('trapbar') }))).toBe('barbell_deadlift');
    expect(pickExercise('trapbar_deadlift', ctx({ equipment: without('trapbar', 'barbell') }))).toBe('db_rdl');
  });

  it('S-01b 순환하는 대체 사슬에서도 끝난다, 아무것도 안 되면 null', () => {
    expect(pickExercise('trapbar_deadlift', ctx({ equipment: [] }))).toBeNull();
    expect(pickExercise('nope', ctx())).toBeNull();
  });

  it('S-02 썰매 없음 → 셔틀런 + 파머스 워크', () => {
    expect(pickExercise('sled_drag', ctx({ equipment: without('sled') }))).toBe('shuttle_farmers');
  });

  it('S-03 대체 운동도 잠금 규칙을 따른다', () => {
    const lockedBarbell = { p1WeeksDone: 8, formChecked: { trapbar_deadlift: '2027-01-01' } };
    expect(pickExercise('trapbar_deadlift', ctx({ equipment: without('trapbar'), unlockCtx: lockedBarbell }))).toBe('db_rdl');
    expect(pickExercise('trapbar_deadlift', ctx({ unlockCtx: { p1WeeksDone: 2, formChecked: {} } }))).toBe('db_rdl');
  });

  it('S-03b 통증 관절·제외 목록·애니메이션 없음·은퇴 운동은 고르지 않는다', () => {
    expect(pickExercise('leg_press', ctx({ excludeJoints: ['knee'] }))).toBeNull();
    expect(pickExercise('leg_press', ctx({ excludeIds: ['leg_press'] }))).toBe('goblet_squat');
    expect(pickExercise('db_row', ctx())).toBeNull();
    expect(pickExercise('old_machine', ctx())).toBeNull();
    expect(pickExercise('leg_press', ctx({ equipment: [] }))).toBe('bw_squat');
  });

  it('S-04 기구 사용 중 → 같은 근육 대체, 세션에 있는 운동 제외', () => {
    expect(suggestAlternative('lat_pulldown', ['lat_pulldown', 'leg_press'], ctx())).toBe('seated_row');
    expect(suggestAlternative('lat_pulldown', ['lat_pulldown', 'seated_row'], ctx())).toBeNull();
    expect(suggestAlternative('leg_press', ['leg_press'], ctx())).toBe('goblet_squat');
    const alt = suggestAlternative('leg_curl', ['leg_curl', 'leg_press'], ctx());
    expect(alt).not.toBeNull();
    expect(exercisesById[alt].muscles[0]).toBe('legs');
    expect(['leg_curl', 'leg_press']).not.toContain(alt);
    // 잠긴 운동은 제안하지 않는다
    const locked = suggestAlternative('db_rdl', ['db_rdl'], ctx({ unlockCtx: { p1WeeksDone: 0, formChecked: {} } }));
    expect(['trapbar_deadlift', 'barbell_deadlift']).not.toContain(locked);
  });
});
