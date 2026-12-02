import { describe, it, expect } from 'vitest';
import { kgToLbs, kgToLbsFloor, parseKg, parseDuration, formatDuration, roundToIncrement } from '../../src/core/units.js';

describe('units', () => {
  it('U-01 kg→lbs, 점수용은 내림', () => {
    expect(kgToLbs(100)).toBe(220.46);
    expect(kgToLbsFloor(68)).toBe(149);
    expect(kgToLbsFloor(0)).toBe(0);
  });

  it('U-02 m:ss ↔ 초, 잘못된 형식은 오류', () => {
    expect(parseDuration('19:45')).toBe(1185);
    expect(parseDuration('0:05')).toBe(5);
    expect(parseDuration(' 3:35 ')).toBe(215);
    expect(formatDuration(1185)).toBe('19:45');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(0)).toBe('0:00');
    expect(() => parseDuration('19:75')).toThrow('시간 형식');
    expect(() => parseDuration('abc')).toThrow('시간 형식');
    expect(() => parseDuration('')).toThrow('시간 형식');
    expect(() => parseDuration('1:5')).toThrow('시간 형식');
  });

  it('U-05 기구 단위 반올림', () => {
    expect(roundToIncrement(41, 'barbell')).toBe(40);
    expect(roundToIncrement(41.3, 'barbell')).toBe(42.5);
    expect(roundToIncrement(13, 'dumbbell')).toBe(14);
    expect(roundToIncrement(12.9, 'dumbbell', { down: true })).toBe(12);
    expect(roundToIncrement(47, 'machine')).toBe(45);
    expect(roundToIncrement(48, 'machine')).toBe(50);
    expect(roundToIncrement(49, 'machine', { down: true })).toBe(45);
    expect(roundToIncrement(0, 'bodyweight')).toBe(0);
    expect(roundToIncrement(-3, 'machine')).toBe(0);
  });

  it('RF-3 쉼표·빈칸·범위', () => {
    expect(parseKg('77,3', { min: 30, max: 250 })).toEqual({ ok: true, value: 77.3 });
    expect(parseKg('', { min: 30, max: 250 }).ok).toBe(false);
    expect(parseKg('0', { min: 30, max: 250 }).ok).toBe(false);
    expect(parseKg('770', { min: 30, max: 250 }).ok).toBe(false);
    expect(parseKg(' 72.5 ', { min: 30, max: 250 })).toEqual({ ok: true, value: 72.5 });
    expect(parseKg('7a', { min: 30, max: 250 }).ok).toBe(false);
    expect(parseKg('1.2.3', { min: 0, max: 400 }).ok).toBe(false);
    expect(parseKg('0', { min: 0, max: 400 })).toEqual({ ok: true, value: 0 });
    expect(typeof parseKg('770', { min: 30, max: 250 }).reason).toBe('string');
  });
});
