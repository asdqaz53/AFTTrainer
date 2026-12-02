import { describe, it, expect } from 'vitest';
import { personalRecords, newRecords, painSkipWarning, setReps } from '../../src/core/records.js';

let n = 0;
const sess = (date, items, patch = {}) => ({ id: `s${++n}`, date, mode: 'gym', place: 'gA', items, startedAt: 1, completedAt: 2, ...patch });
const w = (exerciseId, kg, repsList, target = 10, patch = {}) => ({
  exerciseId, kind: 'strength',
  sets: repsList.map((r) => ({ targetReps: target, targetKg: kg, done: r >= target, reps: r })),
  feedback: 'ok', skipped: null, ...patch,
});

describe('records', () => {
  it('K-00 세트 실제 횟수: 고친 값, 없으면 체크면 목표, 아니면 0', () => {
    expect(setReps({ targetReps: 10, done: true })).toBe(10);
    expect(setReps({ targetReps: 10, done: true, reps: 8 })).toBe(8);
    expect(setReps({ targetReps: 10, done: false })).toBe(0);
    expect(setReps({ targetSec: 60, done: true })).toBe(60);
  });

  it('K-01 모든 세트를 채운 세션만 후보, 한 세트라도 못 채우면 더 무거워도 아님', () => {
    const r = personalRecords({ sessions: [sess('2027-03-01', [w('lat_pulldown', 40, [10, 10, 10])]), sess('2027-03-03', [w('lat_pulldown', 45, [10, 10, 8])])], mockTests: [] });
    expect(r['kg:lat_pulldown']).toMatchObject({ value: 40, date: '2027-03-01' });
    // 준비 세트는 보지 않는다
    const warm = w('lat_pulldown', 50, [10, 10]);
    warm.sets.unshift({ targetReps: 10, targetKg: 20, done: false, warmup: true });
    expect(personalRecords({ sessions: [sess('2027-03-05', [warm])], mockTests: [] })['kg:lat_pulldown'].value).toBe(50);
  });

  it('K-02 같은 무게면 반복이 많은 쪽', () => {
    const r = personalRecords({ sessions: [sess('2027-03-01', [w('leg_press', 100, [10, 10, 10])]), sess('2027-03-03', [w('leg_press', 100, [12, 12, 12], 12)])], mockTests: [] });
    expect(r['kg:leg_press']).toMatchObject({ value: 100, date: '2027-03-03', detail: { reps: 12 } });
  });

  it('K-03 처음 한 운동은 표시 없음, 두 번째부터 이전 최고를 넘으면 표시', () => {
    const first = sess('2027-03-01', [w('leg_press', 100, [10, 10, 10])]);
    expect(newRecords(first, { sessions: [first], mockTests: [] })).toEqual([]);
    const second = sess('2027-03-03', [w('leg_press', 105, [10, 10, 10])]);
    expect(newRecords(second, { sessions: [first, second], mockTests: [] })).toEqual([{ key: 'kg:leg_press', value: 105, previous: 100 }]);
    const same = sess('2027-03-05', [w('leg_press', 100, [10, 10, 10])]);
    expect(newRecords(same, { sessions: [first, second, same], mockTests: [] })).toEqual([]);
    // 아직 끝나지 않은 진행 중 세션도 비교할 수 있다
    expect(newRecords({ ...second, completedAt: null }, { sessions: [first], mockTests: [] })).toHaveLength(1);
  });

  it('K-04 맨몸 운동은 변형별로 따로', () => {
    const knee = { exerciseId: 'pushup', variant: 'pushup_knee', kind: 'strength', sets: [{ targetReps: 15, done: true, reps: 25 }], skipped: null };
    const std = { exerciseId: 'pushup', variant: 'pushup_standard', kind: 'strength', sets: [{ targetReps: 5, done: true, reps: 7 }], skipped: null };
    const r = personalRecords({ sessions: [sess('2027-03-01', [knee]), sess('2027-04-01', [std])], mockTests: [] });
    expect(r['reps:pushup_knee'].value).toBe(25);
    expect(r['reps:pushup_standard'].value).toBe(7);
  });

  it('K-05 러닝 최장 거리, 2마일 최단 시간, 플랭크 최장 시간', () => {
    const run = (km) => ({ exerciseId: 'treadmill', kind: 'cardio', distanceKm: km, sets: [], skipped: null });
    const plank = (sec) => ({ exerciseId: 'plank', variant: 'plank', kind: 'strength', sets: [{ targetSec: 60, done: true, sec }], skipped: null });
    const mock = (date, sec) => ({ date, results: { '2MR': sec }, scores: { '2MR': 60 }, total: null, substitutions: {} });
    const r = personalRecords({ sessions: [sess('2027-03-01', [run(3), plank(80)]), sess('2027-03-08', [run(4.2), plank(75)])], mockTests: [mock('2027-04-01', 1200), mock('2027-05-01', 1150), mock('2027-06-01', 1180)] });
    expect(r.runMaxKm).toMatchObject({ value: 4.2, date: '2027-03-08' });
    expect(r['sec:plank'].value).toBe(80);
    expect(r.run2mi).toMatchObject({ value: 1150, date: '2027-05-01' });
  });

  it('K-06 대체 운동 기록은 원래 운동에 섞이지 않는다', () => {
    const r = personalRecords({ sessions: [sess('2027-03-01', [w('goblet_squat', 20, [10, 10, 10])])], mockTests: [] });
    expect(r['kg:goblet_squat'].value).toBe(20);
    expect(r['kg:leg_press']).toBeUndefined();
    const est = { date: '2027-05-01', results: { SDC: 140 }, scores: { MDL: 70, HRP: 70, SDC: 90, PLK: 70, '2MR': 70 }, total: 370, substitutions: { SDC: 'shuttle' } };
    const r2 = personalRecords({ sessions: [], mockTests: [est] });
    expect(r2['aft:SDC']).toBeUndefined();
    expect(r2['aft:MDL'].value).toBe(70);
    expect(r2['aft:total']).toBeUndefined();
  });

  it('K-07 모의 AFT 종목별 최고 점수와 최고 총점', () => {
    const m1 = { date: '2027-05-01', scores: { MDL: 70, HRP: 60, SDC: 65, PLK: 80, '2MR': 61 }, total: 336, substitutions: {} };
    const m2 = { date: '2027-06-01', scores: { MDL: 75, HRP: 58, SDC: 70, PLK: 78, '2MR': 66 }, total: 347, substitutions: {} };
    const r = personalRecords({ sessions: [], mockTests: [m1, m2] });
    expect(r['aft:MDL'].value).toBe(75);
    expect(r['aft:HRP']).toMatchObject({ value: 60, date: '2027-05-01' });
    expect(r['aft:total']).toMatchObject({ value: 347, date: '2027-06-01' });
  });

  it('K-08 기록에서 계산: 기록이 바뀌면 최고 기록도 바뀐다', () => {
    const a = [sess('2027-03-01', [w('leg_press', 100, [10, 10, 10])])];
    const b = [sess('2027-03-01', [w('leg_press', 80, [10, 10, 10])])];
    expect(personalRecords({ sessions: a, mockTests: [] })['kg:leg_press'].value).toBe(100);
    expect(personalRecords({ sessions: b, mockTests: [] })['kg:leg_press'].value).toBe(80);
  });

  it('RF-5b 아픔으로 3번 연속 건너뛰면 경고, 건너뛴 운동은 후보 아님', () => {
    const skip = (date) => sess(date, [{ ...w('leg_press', 200, [10, 10, 10]), skipped: 'pain' }]);
    const s = [skip('2027-03-01'), skip('2027-03-03'), skip('2027-03-05')];
    expect(painSkipWarning(s, 'leg_press')).toBe(true);
    expect(painSkipWarning(s.slice(0, 2), 'leg_press')).toBe(false);
    expect(painSkipWarning([...s, sess('2027-03-07', [w('leg_press', 100, [10, 10, 10])])], 'leg_press')).toBe(false);
    expect(painSkipWarning([skip('2027-03-01'), sess('2027-03-02', [{ ...w('leg_press', 100, [10]), skipped: 'busy' }]), skip('2027-03-05'), skip('2027-03-06')], 'leg_press')).toBe(false);
    expect(personalRecords({ sessions: s, mockTests: [] })['kg:leg_press']).toBeUndefined();
  });
});
