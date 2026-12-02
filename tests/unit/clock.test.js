import { describe, it, expect } from 'vitest';
import { parseClock } from '../../src/ui/time.js';

describe('parseClock (모의 AFT 시간 입력)', () => {
  it('U-02b 숫자 자판으로 쓰는 여러 형태를 받는다', () => {
    expect(parseClock('2:28')).toBe(148);
    expect(parseClock('2.28')).toBe(148);
    expect(parseClock('2,28')).toBe(148);
    expect(parseClock('2 28')).toBe(148);
    expect(parseClock('228')).toBe(148);
    expect(parseClock('1957')).toBe(1197);
    expect(parseClock('19:57')).toBe(1197);
    expect(parseClock('45')).toBe(45);
    expect(parseClock(' 1:30 ')).toBe(90);
  });
  it('U-02c 초가 60 이상이거나 글자가 섞이면 거부', () => {
    expect(parseClock('1:75')).toBeNull();
    expect(parseClock('175')).toBeNull();
    expect(parseClock('abc')).toBeNull();
    expect(parseClock('')).toBeNull();
    expect(parseClock('1:2:3')).toBeNull();
  });
});
