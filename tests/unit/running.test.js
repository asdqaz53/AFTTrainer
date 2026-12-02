import { describe, it, expect } from 'vitest';
import { runPlan, segmentsDistanceKm } from '../../src/core/running.js';
import { addDays } from '../../src/core/dates.js';

const total = (plan) => plan.segments.reduce((s, x) => s + x.sec, 0);
const base = (patch = {}) => ({
  today: '2027-05-05', phase: 'P2', weekIndex: 3, lastRuns: [], timeMin: 30, mock2mrSec: null, painJoints: [], hiitAllowed: false, ...patch,
});

describe('running', () => {
  it('R-01 P1 첫 주 = 걷기·뛰기 인터벌, 총 시간이 체크인 시간 안', () => {
    for (const timeMin of [15, 20, 30, 45]) {
      const p = runPlan(base({ phase: 'P1', weekIndex: 1, timeMin }));
      expect(p.type).toBe('walkrun');
      expect(total(p)).toBeLessThanOrEqual(timeMin * 60);
      expect(p.segments.some((s) => s.label === '뛰기' && s.sec === 60)).toBe(true);
      expect(p.segments.some((s) => s.label === '걷기')).toBe(true);
    }
    const later = runPlan(base({ phase: 'P1', weekIndex: 6, timeMin: 30 }));
    const run6 = later.segments.find((s) => s.label === '뛰기').sec;
    expect(run6).toBeGreaterThan(60);
  });

  it('R-01b 거리는 구간에서 계산된다', () => {
    expect(segmentsDistanceKm([{ sec: 3600, kmh: 8 }, { sec: 1800, kmh: 6 }])).toBe(11);
    const p = runPlan(base());
    expect(p.distanceKm).toBeCloseTo(segmentsDistanceKm(p.segments), 5);
  });

  it('R-02 주간 러닝 거리 증가 10% 이하 (여러 주)', () => {
    let runs = [{ date: '2027-04-26', distanceKm: 2, feedback: 'ok' }, { date: '2027-04-28', distanceKm: 2, feedback: 'ok' }, { date: '2027-04-30', distanceKm: 2, feedback: 'ok' }];
    let monday = '2027-05-03';
    let prevWeek = 6;
    for (let w = 0; w < 10; w++) {
      let week = 0;
      for (const d of [0, 2, 4]) {
        const today = addDays(monday, d);
        const p = runPlan(base({ today, lastRuns: runs, timeMin: 60, hiitAllowed: d === 2 }));
        expect(total(p)).toBeLessThanOrEqual(3600);
        runs = [...runs, { date: today, distanceKm: p.distanceKm, feedback: 'ok' }];
        week += p.distanceKm;
      }
      expect(week).toBeLessThanOrEqual(prevWeek * 1.1 + 1e-6);
      expect(week).toBeGreaterThan(prevWeek * 0.9);
      prevWeek = week;
      monday = addDays(monday, 7);
    }
  });

  it('R-03 러닝 hard 2회 연속 → 그 주 거리 증가 없음', () => {
    const runs = [
      { date: '2027-04-26', distanceKm: 3, feedback: 'ok' },
      { date: '2027-04-28', distanceKm: 3, feedback: 'hard' },
      { date: '2027-04-30', distanceKm: 3, feedback: 'hard' },
    ];
    let week = 0;
    let all = runs;
    for (const d of ['2027-05-03', '2027-05-05', '2027-05-07']) {
      const p = runPlan(base({ today: d, lastRuns: all, timeMin: 60 }));
      all = [...all, { date: d, distanceKm: p.distanceKm, feedback: 'ok' }];
      week += p.distanceKm;
    }
    expect(week).toBeLessThanOrEqual(9 + 1e-6);
  });

  it('R-04 P3 목표 페이스 = 2마일 기록 × 0.95', () => {
    const p = runPlan(base({ phase: 'P3', mock2mrSec: 1185, hiitAllowed: true, lastRuns: [{ date: '2027-04-28', distanceKm: 8, feedback: 'ok' }] }));
    expect(p.type).toBe('tempo');
    const target = Math.round((3.2187 / (1185 * 0.95)) * 3600 * 10) / 10;
    expect(p.segments.some((s) => s.kmh === target)).toBe(true);
    const noHiit = runPlan(base({ phase: 'P3', mock2mrSec: 1185, hiitAllowed: false }));
    expect(noHiit.type).toBe('easy');
  });

  it('R-05 무릎·발목 통증이면 실내 자전거', () => {
    expect(runPlan(base({ painJoints: ['knee'] })).type).toBe('bike');
    expect(runPlan(base({ painJoints: ['ankle'], phase: 'P1', weekIndex: 1 })).type).toBe('bike');
    const b = runPlan(base({ painJoints: ['knee'], timeMin: 20 }));
    expect(total(b)).toBeLessThanOrEqual(1200);
    expect(b.distanceKm).toBe(0);
    expect(runPlan(base({ painJoints: ['wrist'] })).type).not.toBe('bike');
  });

  it('R-02b 한 주를 적게 뛰어도 다음 주 거리가 무너지지 않는다 (최근 4주 중 가장 많이 뛴 주 기준)', () => {
    const runs = [
      { date: '2027-04-06', distanceKm: 6, feedback: 'ok' },
      { date: '2027-04-13', distanceKm: 6, feedback: 'ok' },
      { date: '2027-04-20', distanceKm: 6, feedback: 'ok' },
      { date: '2027-04-27', distanceKm: 1.5, feedback: 'ok' },
    ];
    const p = runPlan(base({ today: '2027-05-03', lastRuns: runs, timeMin: 60, runsPerWeek: 3 }));
    expect(p.distanceKm).toBeCloseTo(2.2, 5);
    // 5주 전 기록은 기준에 들지 않는다
    const old = runPlan(base({ today: '2027-05-03', lastRuns: [{ date: '2027-03-29', distanceKm: 20, feedback: 'ok' }, runs[3]], timeMin: 60, runsPerWeek: 3 }));
    expect(old.distanceKm).toBeCloseTo((1.5 * 1.1) / 3, 2);
  });

  it('R-02c 주에 달리는 날 수로 나눈다', () => {
    const runs = [{ date: '2027-04-27', distanceKm: 6, feedback: 'ok' }];
    expect(runPlan(base({ today: '2027-05-03', lastRuns: runs, timeMin: 60, runsPerWeek: 2 })).distanceKm).toBeCloseTo(3.3, 5);
  });

  it('R-06 인터벌은 hiitAllowed일 때만 (하체 날 금지)', () => {
    const runs = [{ date: '2027-04-28', distanceKm: 8, feedback: 'ok' }];
    expect(runPlan(base({ lastRuns: runs, hiitAllowed: true })).type).toBe('interval');
    expect(runPlan(base({ lastRuns: runs, hiitAllowed: false })).type).toBe('easy');
  });
});
