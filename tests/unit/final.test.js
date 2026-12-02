// 최종 검토에서 나온 지적을 막는 테스트
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { planSession } from '../../src/core/planner.js';
import { runPlan } from '../../src/core/running.js';
import { parseClock } from '../../src/ui/time.js';
import { scoreMockTest } from '../../src/core/aft.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const exercises = load('../../src/data/exercises.json');
const programs = load('../../src/data/programs.json');
const scoring = load('../../src/data/aft-scoring.json');
const equipment = load('../../src/data/equipment.json').map((e) => e.id);
const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
const data = { exercises, programs, scoring };
const profile = { schemaVersion: 1, heightCm: 175, birthYear: 2007, sex: 'M', standard: 'combat', daysPerWeek: 3, startDate: '2027-03-01', enlistTarget: { year: 2028, month: 3 }, gyms: [{ id: 'gA', name: 'A', equipment }], lastPlace: 'gA', formChecked: {}, weekOverride: null, healthScreen: { answers: [false], date: '2027-03-01', noticeAcknowledgedAt: null } };
const ci = (patch) => ({ id: 'c', date: '2027-03-03', place: 'gA', condition: 'good', sleep: 'good', soreness: [], pain: [], minutes: 90, ...patch });
const plan = (patch, extra = {}) => planSession({ today: '2027-03-03', profile, data, states: {}, sessions: [], checkIn: ci(patch), recentCheckIns: [], seed: 1, ...extra });

describe('final review', () => {
  it('F-1 무릎 통증이면 자전거도, 다리 준비운동도 없다 (첫 근력 운동의 가벼운 세트는 남는다)', () => {
    const r = plan({ pain: ['knee'] });
    for (const it of r.session.items) expect(byId[it.variant || it.exerciseId].joints, it.exerciseId).not.toContain('knee');
    expect(r.session.items.some((i) => i.kind === 'cardio')).toBe(false);
    expect(r.notices.some((n) => n.includes('유산소'))).toBe(true);
    const first = r.session.items.find((i) => i.sets.some((s) => s.warmup));
    expect(first).toBeTruthy();
  });

  it('F-1b 발목 통증만이면 자전거는 된다', () => {
    const r = plan({ pain: ['ankle'] });
    const cardio = r.session.items.find((i) => i.kind === 'cardio');
    if (cardio) expect(cardio.exerciseId).toBe('bike');
  });

  it('F-4 손목 통증이면 손으로 미는·당기는 머신과 고블릿 스쿼트도 빠진다', () => {
    const r = plan({ pain: ['wrist'] });
    const ids = r.session.items.map((i) => i.exerciseId);
    for (const id of ['chest_press', 'shoulder_press', 'lat_pulldown', 'seated_row', 'goblet_squat', 'pushup']) expect(ids).not.toContain(id);
    expect(byId.goblet_squat.joints).toContain('lowerback');
  });

  it('F-5 모의 AFT 날은 무게 운동 공백을 끊지 않는다 (헬스장 운동 날짜로만 잰다)', () => {
    const st = { leg_press: { schemaVersion: 1, exerciseId: 'leg_press', workingKg: 100, repTarget: 10, repRange: [8, 12], hardStreak: 0, lastDoneDate: '2027-05-03', history: [], noIncreaseLeft: 0 } };
    const sessions = [
      { id: 'g', date: '2027-05-03', phase: 'P2', place: 'gA', mode: 'gym', slotId: 'P2-UA', items: [], startedAt: 1, completedAt: 2 },
      { id: 'm', date: '2027-05-23', phase: 'P2', place: 'gA', mode: 'mockAft', slotId: 'mock', items: [], startedAt: 1, completedAt: 2 },
    ];
    const r = planSession({ today: '2027-06-02', profile, data, states: st, sessions, checkIn: ci({ date: '2027-06-02' }), recentCheckIns: [], seed: 1 });
    expect(r.stateUpdates.leg_press.workingKg).toBe(70); // 30일 공백 → -30%
  });

  it('F-2 2마일 기록이 말이 안 되면 러닝 속도를 만들지 않는다 (시속 16 상한)', () => {
    const p = runPlan({ today: '2027-05-05', phase: 'P3', weekIndex: 3, lastRuns: [{ date: '2027-04-28', distanceKm: 8, feedback: 'ok' }], timeMin: 60, mock2mrSec: 19, painJoints: [], hiitAllowed: true });
    for (const s of p.segments) expect(s.kmh).toBeLessThanOrEqual(16);
  });

  it('F-2b 시간 입력: 초 자리가 한 자리면 거부 (1.5를 1:50으로 읽지 않음)', () => {
    expect(parseClock('1.5')).toBeNull();
    expect(parseClock('1:5')).toBeNull();
    expect(parseClock('2.28')).toBe(148);
  });

  it('F-3 가벼운 측정(대체)한 데드리프트는 점수를 매기지 않아 거짓 불통과가 없다', () => {
    const r = scoreMockTest(scoring, profile, { MDL: null, HRP: 30, SDC: 130, PLK: 120, '2MR': 1100 }, '2027-05-05', { substitutions: { MDL: 'db_rdl' } });
    expect(r.scores.MDL).toBeNull();
    expect(r.total).toBeNull();
    expect(r.estimated).toBe(true);
  });
});
