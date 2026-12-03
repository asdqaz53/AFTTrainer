import { describe, it, expect } from 'vitest';
import { phaseFor, isDeloadWeek } from '../../src/core/phases.js';
import { addDays } from '../../src/core/dates.js';

const enlist = { year: 2028, month: 3 };
const D = '2028-03-01';
const minusWeeks = (w) => addDays(D, -7 * w);

describe('phases', () => {
  it('P-03 시작 D-60주 → P1 12주, P2, D-16주 P3, D-1주 테이퍼', () => {
    const startDate = minusWeeks(60);
    expect(phaseFor({ startDate, enlist, today: startDate })).toMatchObject({ phase: 'P1', weekInPhase: 1, p1WeeksDone: 0, shortWarning: false });
    expect(phaseFor({ startDate, enlist, today: addDays(startDate, 7 * 12 - 1) }).phase).toBe('P1');
    expect(phaseFor({ startDate, enlist, today: addDays(startDate, 7 * 12) })).toMatchObject({ phase: 'P2', weekInPhase: 1, p1WeeksDone: 12 });
    expect(phaseFor({ startDate, enlist, today: addDays(minusWeeks(16), -1) }).phase).toBe('P2');
    expect(phaseFor({ startDate, enlist, today: minusWeeks(16) })).toMatchObject({ phase: 'P3', weekInPhase: 1 });
    expect(phaseFor({ startDate, enlist, today: addDays(minusWeeks(1), -1) }).phase).toBe('P3');
    expect(phaseFor({ startDate, enlist, today: minusWeeks(1) })).toMatchObject({ phase: 'TAPER', weekInPhase: 1 });
  });

  it('P-04 시작 D-20주 → P1 4주 보장, P2 없이 P3', () => {
    const startDate = minusWeeks(20);
    expect(phaseFor({ startDate, enlist, today: addDays(startDate, 27) }).phase).toBe('P1');
    expect(phaseFor({ startDate, enlist, today: addDays(startDate, 28) })).toMatchObject({ phase: 'P3', weekInPhase: 1, p1WeeksDone: 4 });
    for (let d = 0; d < 140; d++) expect(phaseFor({ startDate, enlist, today: addDays(startDate, d) }).phase).not.toBe('P2');
  });

  it('P-05 시작 D-10주 → P1 4주 후 P3, 짧다는 경고', () => {
    const startDate = minusWeeks(10);
    expect(phaseFor({ startDate, enlist, today: startDate })).toMatchObject({ phase: 'P1', shortWarning: true });
    expect(phaseFor({ startDate, enlist, today: addDays(startDate, 27) }).phase).toBe('P1');
    expect(phaseFor({ startDate, enlist, today: addDays(startDate, 28) }).phase).toBe('P3');
    expect(phaseFor({ startDate: minusWeeks(60), enlist, today: minusWeeks(60) }).shortWarning).toBe(false);
  });

  it('P-06 입대일을 바꾸면 단계가 다시 계산된다', () => {
    const startDate = '2027-01-04';
    const today = '2027-08-02';
    expect(phaseFor({ startDate, enlist: { year: 2028, month: 3 }, today }).phase).toBe('P2');
    expect(phaseFor({ startDate, enlist: { year: 2027, month: 11 }, today }).phase).toBe('P3');
  });

  it('P-07 단계는 날짜로만 정해진다 (잠금 해제와 무관)', () => {
    const args = { startDate: minusWeeks(60), enlist, today: addDays(minusWeeks(60), 7 * 9) };
    expect(phaseFor({ ...args, formChecked: {} })).toEqual(phaseFor({ ...args, formChecked: { bench_press: '2027-01-01' } }));
  });

  it('P-08 회복 주간: P2·P3에서 6주마다 6번째 주, P1·테이퍼 제외', () => {
    const startDate = minusWeeks(60); // P1 12주
    const at = (w) => addDays(startDate, 7 * w + 2);
    expect(isDeloadWeek({ startDate, enlist, today: at(5) })).toBe(false);
    expect(isDeloadWeek({ startDate, enlist, today: at(12 + 4) })).toBe(false);
    expect(isDeloadWeek({ startDate, enlist, today: at(12 + 5) })).toBe(true);
    expect(isDeloadWeek({ startDate, enlist, today: at(12 + 6) })).toBe(false);
    expect(isDeloadWeek({ startDate, enlist, today: at(12 + 11) })).toBe(true);
    expect(isDeloadWeek({ startDate, enlist, today: minusWeeks(1) })).toBe(false);
  });
});
