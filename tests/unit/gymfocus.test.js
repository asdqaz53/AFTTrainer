// 헬스장은 기구 위주, 맨몸은 홈트로 (결정 55~58)
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { planSession, homeWeeklyCount } from '../../src/core/planner.js';
import { phaseFor } from '../../src/core/phases.js';
import { addDays } from '../../src/core/dates.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const exercises = load('../../src/data/exercises.json');
const programs = load('../../src/data/programs.json');
const scoring = load('../../src/data/aft-scoring.json');
const equipmentIds = load('../../src/data/equipment.json').map((e) => e.id);
const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
const noGear = (id) => (byId[id].equipment || []).length === 0;
const gymSlots = (phase) => Object.values(programs[phase]).flat();

describe('gym focus', () => {
  it('G-01 기초·성장 단계 헬스장 운동에는 맨몸 운동이 없다', () => {
    for (const ph of ['P1', 'P2']) for (const s of gymSlots(ph)) for (const i of s.items) {
      expect(noGear(i.exerciseId), `${ph} ${s.id} ${i.exerciseId}`).toBe(false);
    }
  });

  it('G-02 AFT 단계 헬스장 운동의 맨몸 운동은 AFT 종목(푸쉬업·플랭크)뿐이고 맨 끝에 온다', () => {
    for (const ph of ['P3', 'TAPER']) for (const s of gymSlots(ph)) {
      const flags = s.items.map((i) => noGear(i.exerciseId));
      for (const i of s.items) if (noGear(i.exerciseId)) expect(['pushup', 'plank'], `${s.id} ${i.exerciseId}`).toContain(i.exerciseId);
      const firstBw = flags.indexOf(true);
      if (firstBw >= 0) expect(flags.slice(firstBw).every(Boolean), s.id).toBe(true);
    }
  });

  it('G-03 헬스장 프로그램에서 덤벨 루마니안 데드리프트와 고블릿 스쿼트를 뺀다', () => {
    for (const ph of ['P1', 'P2', 'P3', 'TAPER']) for (const s of gymSlots(ph)) {
      for (const i of s.items) expect(['db_rdl', 'goblet_squat'], s.id).not.toContain(i.exerciseId);
    }
  });

  it('G-04 백익스텐션: 기구가 있고 동작 그림이 있으며, 없으면 기구 운동으로 대체', () => {
    expect(equipmentIds).toContain('back_extension');
    const be = byId.back_extension;
    expect(be.equipment).toEqual(['back_extension']);
    expect(be.anim).toBe('back_extension');
    expect(be.joints).toContain('lowerback');
    expect(byId[be.subs[0]].equipment.length).toBeGreaterThan(0);
    for (const id of ['leg_extension', 'trapbar_deadlift']) expect(byId[id].anim, id).toBeTruthy();
    expect(byId.trapbar_deadlift.subs[0]).toBe('back_extension');
  });

  it('G-05 홈트 프로그램이 푸쉬업과 플랭크를 맡는다', () => {
    for (const s of Object.values(programs.home).flat()) {
      const ids = s.items.map((i) => i.exerciseId);
      expect(ids).toContain('pushup');
      expect(ids).toContain('plank');
    }
  });

  it('G-06 기초 단계는 시간이 충분하면 12주까지 한다', () => {
    const enlist = { year: 2028, month: 3 };
    const startDate = '2026-12-07'; // D-16주보다 30주 넘게 앞
    expect(phaseFor({ startDate, enlist, today: addDays(startDate, 7 * 12 - 1) }).phase).toBe('P1');
    expect(phaseFor({ startDate, enlist, today: addDays(startDate, 7 * 12) })).toMatchObject({ phase: 'P2', p1WeeksDone: 12 });
  });

  it('G-07 이번 주 끝낸 홈트 수를 센다', () => {
    const s = (date, mode, completedAt = 2) => ({ id: date + mode, date, mode, items: [], startedAt: 1, completedAt });
    const sessions = [s('2027-03-01', 'home'), s('2027-03-02', 'gym'), s('2027-03-03', 'home', null), s('2027-02-27', 'home')];
    expect(homeWeeklyCount(sessions, '2027-03-04')).toBe(1);
  });

  it('G-08 실제 계획: 헬스장 P1 세션에 맨몸 운동이 없다 (백익스텐션이 없는 기존 헬스장도)', () => {
   for (const gymEq of [equipmentIds, equipmentIds.filter((q) => q !== 'back_extension')]) {
    const profile = {
      schemaVersion: 1, heightCm: 175, birthYear: 2007, sex: 'M', standard: 'combat', daysPerWeek: 3,
      startDate: '2027-03-01', enlistTarget: { year: 2028, month: 3 },
      gyms: [{ id: 'gA', name: '헬스장', equipment: gymEq }],
      lastPlace: 'gA', formChecked: {}, weekOverride: null,
      healthScreen: { answers: [false, false], date: '2027-03-01', noticeAcknowledgedAt: null },
    };
    const checkIn = { id: 'c1', date: '2027-03-03', place: 'gA', condition: 'good', sleep: 'good', soreness: [], pain: [], minutes: 90 };
    let sessions = [];
    for (let k = 0; k < 3; k++) {
      const r = planSession({ today: '2027-03-03', profile, data: { exercises, programs, scoring }, states: {}, sessions, checkIn, recentCheckIns: [], seed: 7 });
      const main = r.session.items.filter((i) => i.kind !== 'warmup' && i.kind !== 'cardio' && i.kind !== 'run');
      for (const i of main) expect(noGear(i.exerciseId), `${r.session.slotId} ${i.exerciseId}`).toBe(false);
      sessions = [...sessions, { ...r.session, completedAt: 2 }];
    }
   }
  });

  it('G-09 P1·P2 모든 칸: 백익스텐션이 없어도, 시간이 짧아도 맨몸 운동이 안 나온다', () => {
    const base = {
      schemaVersion: 1, heightCm: 175, birthYear: 2007, sex: 'M', standard: 'combat', daysPerWeek: 5,
      startDate: '2027-03-01', enlistTarget: { year: 2028, month: 3 },
      gyms: [{ id: 'gA', name: '헬스장', equipment: equipmentIds.filter((q) => q !== 'back_extension') }],
      lastPlace: 'gA', formChecked: {}, weekOverride: null,
      healthScreen: { answers: [false, false], date: '2027-03-01', noticeAcknowledgedAt: null },
    };
    for (const [today, phase] of [['2027-03-03', 'P1'], ['2027-06-09', 'P2']]) for (const minutes of [45, 90]) {
      let sessions = [{ id: 'm', date: addDays(today, -3), phase, place: 'gA', mode: 'mockAft', slotId: 'mock', items: [], startedAt: 1, completedAt: 2 }];
      for (let k = 0; k < 5; k++) {
        const checkIn = { id: 'c', date: today, place: 'gA', condition: 'good', sleep: 'good', soreness: [], pain: [], minutes };
        const r = planSession({ today, profile: base, data: { exercises, programs, scoring }, states: {}, sessions, checkIn, recentCheckIns: [], seed: 7 });
        expect(r.session.phase).toBe(phase);
        const main = r.session.items.filter((i) => i.kind !== 'warmup' && i.kind !== 'cardio' && i.kind !== 'run');
        for (const i of main) expect(noGear(i.exerciseId), `${phase} ${minutes} ${r.session.slotId} ${i.exerciseId}`).toBe(false);
        sessions = [...sessions, { ...r.session, completedAt: 2 }];
      }
    }
  });

  it('G-10 홈 화면 문구: 3단계부터는 푸쉬업·플랭크가 헬스장에도 있다', async () => {
    const { homeWeekText } = await import('../../src/ui/hometext.js');
    expect(homeWeekText(0, 'P1')).toContain('푸쉬업·플랭크는 홈트에서');
    expect(homeWeekText(2, 'P2')).toBe('홈트 2/2 · 푸쉬업·플랭크는 홈트에서 해요');
    expect(homeWeekText(1, 'P3')).not.toContain('홈트에서 해요');
  });
});
