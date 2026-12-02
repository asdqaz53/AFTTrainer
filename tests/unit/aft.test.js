import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ageBandFor, scoreEvent, scoreMockTest, rescore } from '../../src/core/aft.js';

const S = JSON.parse(readFileSync(new URL('../fixtures/scoring-small.json', import.meta.url), 'utf8'));
const MC = { ageBand: '17-21', column: 'M|C' };
const me = { birthYear: 2007, sex: 'M', standard: 'general' };
// 2028-05-01: ageOn = 20 → 17-21
const allSixty = { MDL: 68.1, HRP: 14, SDC: 151, PLK: 85, '2MR': 1185 };

describe('AFT scoring', () => {
  it('A-01 표에 딱 있는 값 → 그 점수', () => {
    expect(scoreEvent(S, 'MDL', 150, MC)).toBe(60);
    expect(scoreEvent(S, 'HRP', 61, MC)).toBe(100);
    expect(scoreEvent(S, 'SDC', 151, MC)).toBe(60);
    expect(scoreEvent(S, '2MR', 1185, MC)).toBe(60);
  });

  it('A-02 높을수록 좋은 종목, 두 값 사이 → 낮은 쪽 점수', () => {
    expect(scoreEvent(S, 'MDL', 199, MC)).toBe(69);
    expect(scoreEvent(S, 'HRP', 44, MC)).toBe(80);
    expect(scoreEvent(S, 'PLK', 179, MC)).toBe(80);
  });

  it('A-03 낮을수록 좋은 종목, 두 값 사이 → 낮은 쪽 점수 (19:46은 19:45 점수가 아님)', () => {
    expect(scoreEvent(S, '2MR', 1186, MC)).toBe(50);
    expect(scoreEvent(S, '2MR', 1184, MC)).toBe(60);
    expect(scoreEvent(S, 'SDC', 152, MC)).toBe(50);
  });

  it('A-04 범위 밖 → 0 또는 100', () => {
    expect(scoreEvent(S, 'MDL', 70, MC)).toBe(0);
    expect(scoreEvent(S, 'MDL', 400, MC)).toBe(100);
    expect(scoreEvent(S, '2MR', 1700, MC)).toBe(0);
    expect(scoreEvent(S, '2MR', 700, MC)).toBe(100);
    expect(scoreEvent(S, 'HRP', 0, MC)).toBe(0);
  });

  it('A-05 combat이면 성별 F여도 M|C 열', () => {
    const r = scoreMockTest(S, { birthYear: 2007, sex: 'F', standard: 'combat' }, allSixty, '2028-05-01');
    expect(r.column).toBe('M|C');
    const g = scoreMockTest(S, { birthYear: 2007, sex: 'F', standard: 'general' }, allSixty, '2028-05-01');
    expect(g.column).toBe('F');
  });

  it('A-06 나이대는 모의 AFT 날짜 기준, 21→22 경계에서 열이 바뀐다', () => {
    expect(ageBandFor(21, S.ageBands)).toBe('17-21');
    expect(ageBandFor(22, S.ageBands)).toBe('22-26');
    expect(ageBandFor(16, S.ageBands)).toBeNull();
    expect(scoreMockTest(S, { ...me, birthYear: 2006 }, allSixty, '2028-12-31').ageBand).toBe('17-21');
    expect(scoreMockTest(S, { ...me, birthYear: 2006 }, allSixty, '2029-01-01').ageBand).toBe('22-26');
  });

  it('A-06b 표에 없는 나이대 → 점수 없음과 이유', () => {
    const r = scoreMockTest(S, { ...me, birthYear: 1990 }, allSixty, '2028-05-01');
    expect(r.ageBand).toBeNull();
    expect(r.scores).toEqual({});
    expect(r.total).toBeNull();
    expect(r.reason).toBe('점수표에 없는 나이대');
    expect(r.pass).toEqual({ general: false, combat: false });
  });

  it('A-07 한 종목 59점 이하면 총점이 높아도 불통과', () => {
    const r = scoreMockTest(S, me, { MDL: 160, HRP: 61, SDC: 90, PLK: 60, '2MR': 805 }, '2028-05-01');
    expect(r.scores.PLK).toBe(50);
    expect(r.total).toBeGreaterThan(350);
    expect(r.pass).toEqual({ general: false, combat: false });
  });

  it('A-08 총점 349 → general 통과, combat 불통과', () => {
    // MDL 190lbs=69, HRP 20=70, SDC 130=70, PLK 120=70, 2MR 1140=70 → 349
    const kg = 190 / 2.20462262 + 0.001;
    const r = scoreMockTest(S, me, { MDL: kg, HRP: 20, SDC: 130, PLK: 120, '2MR': 1140 }, '2028-05-01');
    expect(r.total).toBe(349);
    expect(r.pass.general).toBe(true);
    expect(r.pass.combat).toBe(false);
  });

  it('A-09 kg 데드리프트는 lbs 내림 후 점수 (68.0kg → 149 lbs)', () => {
    const r = scoreMockTest(S, me, { ...allSixty, MDL: 68.0 }, '2028-05-01');
    expect(r.scores.MDL).toBe(50);
    const r2 = scoreMockTest(S, me, { ...allSixty, MDL: 68.1 }, '2028-05-01');
    expect(r2.scores.MDL).toBe(60);
  });

  it('A-10 대체 종목 기록 → estimated', () => {
    expect(scoreMockTest(S, me, allSixty, '2028-05-01').estimated).toBe(false);
    expect(scoreMockTest(S, me, allSixty, '2028-05-01', { substitutions: { '2MR': 'bike' } }).estimated).toBe(true);
  });

  it('A-11 verifiedAt null → scoringUnverified', () => {
    expect(scoreMockTest(S, me, allSixty, '2028-05-01').scoringUnverified).toBe(true);
    expect(scoreMockTest({ ...S, verifiedAt: '2026-12-03' }, me, allSixty, '2028-05-01').scoringUnverified).toBe(false);
  });

  it('A-12 점수표 version 저장, 다시 계산은 별도 필드', () => {
    const r = scoreMockTest(S, me, allSixty, '2028-05-01');
    expect(r.scoringVersion).toBe('test-1');
    const mock = { date: '2028-05-01', results: allSixty, ...r };
    const S2 = JSON.parse(JSON.stringify(S));
    S2.version = 'test-2';
    S2.events.MDL.table['17-21']['M|C'] = [[350, 100], [140, 70], [80, 0]];
    const before = JSON.stringify(mock);
    const x = rescore(mock, S2);
    expect(JSON.stringify(mock)).toBe(before);
    expect(x.scoringVersion).toBe('test-2');
    expect(x.rescored.scores.MDL).toBe(70);
    expect(mock.scores.MDL).toBe(60);
    expect(x.rescored.total).toBe(r.total + 10);
  });

  it('A-07b 빠진 종목이 있으면 총점은 null, 불통과', () => {
    const r = scoreMockTest(S, me, { ...allSixty, PLK: null }, '2028-05-01');
    expect(r.scores.PLK).toBeNull();
    expect(r.total).toBeNull();
    expect(r.pass).toEqual({ general: false, combat: false });
  });
});
