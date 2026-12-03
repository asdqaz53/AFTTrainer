import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { planSession, weeklyCount, nextSlotIndex, estimateMin, sessionDate } from '../../src/core/planner.js';
import { LOCKED } from '../../src/core/locks.js';
import { addDays } from '../../src/core/dates.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const exercises = load('../../src/data/exercises.json');
const programs = load('../../src/data/programs.json');
const scoring = load('../../src/data/aft-scoring.json');
const equipment = load('../../src/data/equipment.json').map((e) => e.id);
const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
const data = { exercises, programs, scoring };

const profile = (patch = {}) => ({
  schemaVersion: 1, heightCm: 175, birthYear: 2007, sex: 'M', standard: 'combat', daysPerWeek: 3,
  startDate: '2027-03-01', enlistTarget: { year: 2028, month: 3 },
  gyms: [
    { id: 'gA', name: '본가', equipment },
    { id: 'gB', name: '학교 앞', equipment: ['dumbbell', 'bench', 'treadmill'] },
    { id: 'gC', name: '여행지', equipment },
  ],
  lastPlace: 'gA', formChecked: {}, weekOverride: null,
  healthScreen: { answers: [false, false], date: '2027-03-01', noticeAcknowledgedAt: null },
  ...patch,
});
const checkIn = (patch = {}) => ({ id: 'c1', date: '2027-03-03', place: 'gA', condition: 'good', sleep: 'good', soreness: [], pain: [], minutes: 90, ...patch });
let n = 0;
const done = (patch = {}) => ({
  id: `s${++n}`, date: '2027-03-01', phase: 'P1', place: 'gA', mode: 'gym', slotId: 'P1-A', items: [],
  startedAt: 1, completedAt: 2, ...patch,
});
const ctx = (patch = {}) => ({ today: '2027-03-03', profile: profile(), data, states: {}, sessions: [], checkIn: checkIn(), recentCheckIns: [], seed: 7, ...patch });
const strength = (s) => s.items.filter((i) => i.kind === 'strength' || i.kind === 'bodyweight' || i.kind === 'aft');
const total = (s) => s.items.reduce((m, i) => m + estimateMin(i, byId), 0);

describe('planner', () => {
  it('L-01 같은 입력 → 같은 세션', () => {
    expect(planSession(ctx())).toEqual(planSession(ctx()));
  });

  it('L-02 다음 차례: P1-A 하고 사흘 쉬어도 다음은 P1-B', () => {
    const r = planSession(ctx({ today: '2027-03-05', sessions: [done({ slotId: 'P1-A' })] }));
    expect(r.session.slotId).toBe('P1-B');
    expect(nextSlotIndex([done(), done()], 'P1', 3)).toBe(2);
    expect(nextSlotIndex([done(), done(), done()], 'P1', 3)).toBe(0);
    expect(planSession(ctx()).session.slotId).toBe('P1-A');
  });

  it('RF-1 자정을 넘긴 세션은 시작 날짜로 센다', () => {
    const t = (s) => Date.parse(s + ':00+09:00');
    const s = done({ date: '2027-03-07', startedAt: t('2027-03-07T23:40'), completedAt: t('2027-03-08T00:30') });
    expect(sessionDate(s)).toBe('2027-03-07');
    expect(weeklyCount([s], '2027-03-08')).toBe(0);
    expect(weeklyCount([s], '2027-03-07')).toBe(1);
    expect(weeklyCount([{ ...s, completedAt: null }], '2027-03-07')).toBe(0);
  });

  it('RF-2 하루 두 번 운동', () => {
    const gym = done({ date: '2027-03-02', mode: 'gym', slotId: 'P1-A' });
    const home = done({ date: '2027-03-02', mode: 'home', slotId: 'home-20' });
    expect(weeklyCount([gym, home], '2027-03-02')).toBe(2);
    expect(planSession(ctx({ sessions: [gym, home] })).session.slotId).toBe('P1-B');
  });

  it('L-16 홈트는 주간 횟수에 들어가지만 헬스장 다음 차례는 그대로', () => {
    const s = [done({ date: '2027-03-01', slotId: 'P1-A' }), done({ date: '2027-03-02', mode: 'home', slotId: 'home-30' })];
    expect(planSession(ctx({ sessions: s })).session.slotId).toBe('P1-B');
    expect(weeklyCount(s, '2027-03-03')).toBe(2);
  });

  it('L-03 회복 주간: 세트 60% (올림)', () => {
    // 시작 2027-03-01, P1 12주 → P1 끝 2027-05-24, 회복 주간 = 그 뒤 6번째 주 (2027-06-28 주)
    const mock = [done({ date: '2027-06-17', mode: 'mockAft', phase: 'P2', slotId: 'mock' })];
    const r = planSession(ctx({ today: '2027-06-30', sessions: mock, checkIn: checkIn({ date: '2027-06-30' }) }));
    expect(r.session.phase).toBe('P2');
    expect(r.session.deload).toBe(true);
    for (const it of strength(r.session)) {
      const work = it.sets.filter((s) => !s.warmup).length;
      expect(work, it.exerciseId).toBe(Math.ceil(byId[it.exerciseId].sets * 0.6));
    }
    expect(planSession(ctx({ today: '2027-06-23', sessions: mock, checkIn: checkIn({ date: '2027-06-23' }) })).session.deload).toBe(false);
  });

  it('L-04 맨 앞 준비운동, 첫 근력 운동에 40%·60% 가벼운 세트', () => {
    const states = { leg_press: { exerciseId: 'leg_press', workingKg: 100, repTarget: 10, repRange: [8, 12], hardStreak: 0, history: [], noIncreaseLeft: 0, lastDoneDate: '2027-03-01' } };
    const s = planSession(ctx({ states, sessions: [done({ date: '2027-03-01', slotId: 'P1-C' }), done({ date: '2027-03-01', slotId: 'P1-C' }), done({ date: '2027-03-02', slotId: 'P1-C' })] })).session;
    expect(s.items[0].exerciseId).toBe('march_in_place');
    expect(s.items[1].exerciseId).toBe('dynamic_stretch');
    const first = s.items[2];
    expect(first.exerciseId).toBe('leg_press');
    expect(first.sets[0]).toMatchObject({ warmup: true, targetKg: 40 });
    expect(first.sets[1]).toMatchObject({ warmup: true, targetKg: 60 });
    expect(first.sets[2]).toMatchObject({ targetKg: 100, targetReps: 10, done: false });
    expect(first.sets[2].warmup).toBeFalsy();
  });

  it('L-05 / L-17 장소의 기구로만, 없으면 대체 운동', () => {
    const s = planSession(ctx({ checkIn: checkIn({ place: 'gB' }) })).session;
    expect(s.place).toBe('gB');
    for (const it of s.items) {
      const ex = byId[it.variant || it.exerciseId];
      for (const q of ex.equipment) expect(['dumbbell', 'bench', 'treadmill'], `${it.exerciseId} ${q}`).toContain(q);
    }
    const ids = s.items.map((i) => i.exerciseId);
    expect(ids).toContain('goblet_squat'); // 레그프레스 대신
    expect(ids).not.toContain('leg_press');
  });

  it('L-06 / L-14 잠긴 운동·은퇴 운동은 나오지 않는다', () => {
    const fakeEx = exercises.map((e) => (e.id === 'leg_press' ? { ...e, retired: true } : e.id === 'bench_press' ? { ...e, anim: 'chest_press' } : e));
    const fakeProg = JSON.parse(JSON.stringify(programs));
    fakeProg.P1['3'][0].items.unshift({ exerciseId: 'bench_press', priority: 1 });
    const s = planSession(ctx({ data: { ...data, exercises: fakeEx, programs: fakeProg } })).session;
    const ids = s.items.map((i) => i.exerciseId);
    for (const l of LOCKED) expect(ids).not.toContain(l);
    expect(ids).not.toContain('leg_press');
    expect(ids).toContain('goblet_squat');
    expect(ids).toContain('chest_press'); // 잠긴 벤치 대신
  });

  it('L-13 벤치프레스 첫 세션에만 안전 확인 항목', () => {
    const fakeEx = exercises.map((e) => (e.id === 'bench_press' ? { ...e, anim: 'chest_press' } : e));
    const fakeProg = JSON.parse(JSON.stringify(programs));
    fakeProg.P1['3'][0].items.unshift({ exerciseId: 'bench_press', priority: 1 });
    const unlocked = { formChecked: { bench_press: '2027-04-01' } };
    const today = '2027-04-20';
    const c = { data: { ...data, exercises: fakeEx, programs: fakeProg }, today, checkIn: checkIn({ date: today }) };
    const s1 = planSession(ctx({ ...c, profile: profile(unlocked) })).session;
    expect(s1.items.find((i) => i.exerciseId === 'bench_press').safetyConfirm).toBe(true);
    const s2 = planSession(ctx({ ...c, profile: profile({ ...unlocked, benchSafetyConfirmedAt: '2027-04-10' }) })).session;
    expect(s2.items.find((i) => i.exerciseId === 'bench_press').safetyConfirm).toBeFalsy();
  });

  it('L-07 P3 한 주(3회)에 AFT 5종목 관련 운동이 모두 나온다', () => {
    const today = '2027-12-01';
    const p3 = profile({ startDate: '2027-03-01' });
    let sessions = [done({ date: '2027-11-25', mode: 'mockAft', phase: 'P3', slotId: 'mock' })];
    const events = new Set();
    for (const d of [0, 2, 4]) {
      const day = addDays(today, d);
      const s = planSession(ctx({ today: day, profile: p3, sessions, checkIn: checkIn({ date: day }) })).session;
      expect(s.phase).toBe('P3');
      for (const it of s.items) {
        if (it.aftEvent) events.add(it.aftEvent);
        if (it.kind === 'cardio' && it.run && it.run.type !== 'bike') events.add('2MR');
      }
      sessions = [...sessions, { ...s, completedAt: 1, mode: s.mode }];
    }
    expect([...events].sort()).toEqual(['2MR', 'HRP', 'MDL', 'PLK', 'SDC']);
  });

  it('L-08 모의 AFT 날 (4주 간격), 데드리프트 잠금이면 가벼운 측정', () => {
    const today = '2027-06-02'; // P2 (P1 12주 뒤), 시작 후 28일 넘음
    const s = planSession(ctx({ today, checkIn: checkIn({ date: today }) })).session;
    expect(s.mode).toBe('mockAft');
    const evs = s.items.filter((i) => i.aftEvent).map((i) => i.aftEvent);
    expect(evs).toEqual(['MDL', 'HRP', 'SDC', 'PLK', '2MR']);
    expect(s.items.find((i) => i.aftEvent === 'MDL').lightTest).toBe(true);
    const recent = done({ date: '2027-05-18', mode: 'mockAft', phase: 'P2', slotId: 'mock' });
    expect(planSession(ctx({ today, checkIn: checkIn({ date: today }), sessions: [recent] })).session.mode).toBe('gym');
    // 집에서는 모의 AFT를 하지 않는다
    expect(planSession(ctx({ today, checkIn: checkIn({ date: today, place: 'home', minutes: 30 }) })).session.mode).toBe('home');
  });

  it('L-09 테이퍼 볼륨 50%', () => {
    const today = '2028-02-24';
    const s = planSession(ctx({ today, checkIn: checkIn({ date: today }), sessions: [done({ date: '2028-02-10', mode: 'mockAft', phase: 'P3' }), done({ date: '2028-02-22', phase: 'TAPER', slotId: 'T-A' })] })).session;
    expect(s.phase).toBe('TAPER');
    for (const it of strength(s)) expect(it.sets.filter((x) => !x.warmup).length, it.exerciseId).toBe(Math.ceil(byId[it.exerciseId].sets * 0.5));
  });

  it('L-11 하체 날에는 인터벌·템포가 나오지 않는다', () => {
    const fakeProg = JSON.parse(JSON.stringify(programs));
    fakeProg.P2['3'][0] = { ...fakeProg.P2['3'][0], lowerDay: true, cardio: 'interval' };
    const today = '2027-05-19';
    const runs = [done({ date: '2027-05-12', phase: 'P2', slotId: 'x', items: [{ exerciseId: 'treadmill', kind: 'cardio', distanceKm: 8, feedback: 'ok', sets: [] }] })];
    const s = planSession(ctx({ today, data: { ...data, programs: fakeProg }, checkIn: checkIn({ date: today }), sessions: [...runs, done({ date: '2027-04-28', mode: 'mockAft', phase: 'P2' })] })).session;
    const cardio = s.items.find((i) => i.kind === 'cardio');
    expect(cardio).toBeTruthy();
    expect(['interval', 'tempo']).not.toContain(cardio.run.type);
  });

  it('L-15 홈트: 기구 0, 점프 0, 시간 이하, HRP·PLK 포함', () => {
    for (const minutes of [20, 30]) {
      const s = planSession(ctx({ checkIn: checkIn({ place: 'home', minutes }) })).session;
      expect(s.mode).toBe('home');
      expect(s.slotId).toBe(`home-${minutes}`);
      for (const it of s.items) {
        const ex = byId[it.variant || it.exerciseId];
        expect(ex.equipment, it.exerciseId).toEqual([]);
        expect(ex.jump, it.exerciseId).toBeFalsy();
      }
      expect(total(s)).toBeLessThanOrEqual(minutes);
      const ids = s.items.map((i) => i.exerciseId);
      expect(ids).toContain('pushup');
      expect(ids).toContain('plank');
    }
  });

  it('L-18 다른 헬스장에서 머신 첫 사용 → 처음 쓰는 기구 안내', () => {
    const states = { lat_pulldown: { exerciseId: 'lat_pulldown', workingKg: 40, repTarget: 10, repRange: [8, 12], hardStreak: 0, history: [], noIncreaseLeft: 0, lastDoneDate: '2027-03-01' } };
    const prev = done({ date: '2027-03-01', place: 'gA', slotId: 'P1-C', items: [{ exerciseId: 'lat_pulldown', kind: 'strength', sets: [] }] });
    const three = [prev, done({ date: '2027-03-01' }), done({ date: '2027-03-01' })];
    const r = planSession(ctx({ states, sessions: three, checkIn: checkIn({ place: 'gC' }) }));
    const lat = r.session.items.find((i) => i.exerciseId === 'lat_pulldown');
    expect(lat.firstAtGym).toBe(true);
    expect(lat.sets.find((s) => !s.warmup).targetKg).toBe(40);
    expect(r.notices.some((x) => x.includes('처음 쓰는 기구'))).toBe(true);
    const same = planSession(ctx({ states, sessions: three, checkIn: checkIn({ place: 'gA' }) }));
    expect(same.session.items.find((i) => i.exerciseId === 'lat_pulldown').firstAtGym).toBeFalsy();
  });

  it('C-01 30분 → 예상 시간 30분 이하, 준비운동은 남는다', () => {
    for (const minutes of [30, 45, 60]) {
      const s = planSession(ctx({ checkIn: checkIn({ minutes }) })).session;
      expect(total(s), `${minutes}분`).toBeLessThanOrEqual(minutes);
      expect(s.items[0].kind).toBe('warmup');
    }
  });

  it('C-02 시간이 모자라면 보조 운동부터 빠지고 AFT 관련 주 운동은 남는다', () => {
    const full = planSession(ctx({ checkIn: checkIn({ minutes: 90 }) })).session;
    const short = planSession(ctx({ checkIn: checkIn({ minutes: 30 }) })).session;
    const shortIds = short.items.map((i) => i.exerciseId);
    const aftP1 = programs.P1['3'][0].items.filter((i) => i.priority === 1 && i.aftRelated).map((i) => i.exerciseId);
    for (const id of aftP1) expect(shortIds, id).toContain(id);
    expect(short.items.length).toBeLessThan(full.items.length);
    expect(short.dropped.length).toBeGreaterThan(0);
  });

  it('C-03 피곤함 → 세트 -1 (최소 2)', () => {
    const s = planSession(ctx({ checkIn: checkIn({ condition: 'tired' }) })).session;
    for (const it of strength(s)) expect(it.sets.filter((x) => !x.warmup).length).toBe(Math.max(2, byId[it.exerciseId].sets - 1));
  });

  it('C-04 가벼운 날 표시', () => {
    expect(planSession(ctx({ checkIn: checkIn({ condition: 'tired', sleep: 'poor' }) })).session.lightDay).toBe(true);
    expect(planSession(ctx()).session.lightDay).toBe(false);
  });

  it('C-05 근육통 legs → 하체 주동 운동 무게 -20%', () => {
    const states = { leg_press: { exerciseId: 'leg_press', workingKg: 100, repTarget: 10, repRange: [8, 12], hardStreak: 0, history: [], noIncreaseLeft: 0, lastDoneDate: '2027-03-01' } };
    const s = planSession(ctx({ states, checkIn: checkIn({ soreness: ['legs'] }) })).session;
    const lp = s.items.find((i) => i.exerciseId === 'leg_press');
    expect(lp.sore).toBe(true);
    expect(lp.sets.filter((x) => !x.warmup)[0].targetKg).toBe(80);
  });

  it('C-06 통증 knee → 무릎 쓰는 운동 전부 제외 + 진료 안내', () => {
    const r = planSession(ctx({ checkIn: checkIn({ pain: ['knee'] }) }));
    // 유산소는 R-05에 따라 무릎 통증이면 실내 자전거로 바뀐다 (아래에서 확인)
    for (const it of r.session.items.filter((i) => i.kind !== 'cardio')) {
      const ex = byId[it.variant || it.exerciseId];
      expect(ex.joints, it.exerciseId).not.toContain('knee');
    }
    const cardio = r.session.items.find((i) => i.kind === 'cardio');
    if (cardio) expect(cardio.run.type).toBe('bike');
    expect(r.notices.some((x) => x.includes('병원'))).toBe(true);
  });

  it('H-02 공백 10일 → 무게 -10%, 상태 갱신값과 안내', () => {
    const states = { leg_press: { exerciseId: 'leg_press', workingKg: 100, repTarget: 10, repRange: [8, 12], hardStreak: 0, history: [], noIncreaseLeft: 0, lastDoneDate: '2027-03-01' } };
    const r = planSession(ctx({ today: '2027-03-11', states, sessions: [done({ date: '2027-03-01', slotId: 'P1-C' }), done({ date: '2027-03-01', slotId: 'P1-C' }), done({ date: '2027-03-01', slotId: 'P1-C' })], checkIn: checkIn({ date: '2027-03-11' }) }));
    const lp = r.session.items.find((i) => i.exerciseId === 'leg_press');
    expect(lp.sets.filter((x) => !x.warmup)[0].targetKg).toBe(90);
    expect(r.stateUpdates.leg_press).toMatchObject({ workingKg: 90, noIncreaseLeft: 1 });
    expect(r.notices.some((x) => x.includes('10일'))).toBe(true);
  });

  it('C-10 건강 확인 미완료면 세션을 만들지 않는다', () => {
    const r = planSession(ctx({ profile: profile({ healthScreen: { answers: [true], date: '2027-03-01', noticeAcknowledgedAt: null } }) }));
    expect(r.session).toBeNull();
    expect(r.notices.length).toBe(1);
  });

  it('L-00 맨몸 진행 운동은 지금 변형으로 나온다', () => {
    const states = { pushup: { exerciseId: 'pushup', workingKg: 0, repTarget: 7, repRange: [5, 15], hardStreak: 0, history: [], noIncreaseLeft: 0, lastDoneDate: null, variant: 'pushup_knee' } };
    // 헬스장 P1에는 푸쉬업이 없어서 홈트로 확인한다 (결정 55)
    const s = planSession(ctx({ states, checkIn: checkIn({ place: 'home', minutes: 30 }) })).session;
    const p = s.items.find((i) => i.exerciseId === 'pushup');
    expect(p.variant).toBe('pushup_knee');
    expect(p.sets[0].targetReps).toBe(7);
  });
});
