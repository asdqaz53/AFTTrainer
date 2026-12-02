import { describe, it, expect } from 'vitest';
import { daysBetween, addDays, weekStart, enlistCountdown, ageOn } from '../../src/core/dates.js';

describe('dates', () => {
  it('U-03 두 날짜 사이 일수: 월말·윤년·연말', () => {
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1);
    expect(daysBetween('2027-12-31', '2028-01-01')).toBe(1);
    expect(daysBetween('2027-01-31', '2027-01-01')).toBe(-30);
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('U-03b 주의 시작은 월요일', () => {
    expect(weekStart('2026-12-03')).toBe('2026-11-30'); // 목
    expect(weekStart('2026-11-30')).toBe('2026-11-30'); // 월
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // 일
    expect(weekStart('2027-01-01')).toBe('2026-12-28');
  });

  it('U-04 입대 D-day와 남은 주 수', () => {
    expect(enlistCountdown('2028-02-01', { year: 2028, month: 3 })).toEqual({ days: 29, weeks: 4 });
    expect(enlistCountdown('2028-03-01', { year: 2028, month: 3 })).toEqual({ days: 0, weeks: 0 });
    expect(enlistCountdown('2028-03-05', { year: 2028, month: 3 })).toEqual({ days: -4, weeks: 0 });
  });

  it('U-04b 나이 근사: 더 어린 쪽', () => {
    expect(ageOn(2007, '2028-03-01')).toBe(20);
    expect(ageOn(2007, '2028-12-31')).toBe(20);
  });
});
