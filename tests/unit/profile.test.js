import { describe, it, expect } from 'vitest';
import { validateProfile, resolveEnlist, aftColumn } from '../../src/core/profile.js';

const goodProfile = () => ({
  schemaVersion: 1,
  heightCm: 175, birthYear: 2007, sex: 'M', standard: 'combat', daysPerWeek: 3,
  enlistTarget: { year: 2028, month: 3 },
  gyms: [{ id: 'g1', name: '본가 헬스장', equipment: ['machine', 'dumbbell'] }],
  lastPlace: null, formChecked: {}, weekOverride: null, healthScreen: null,
});

describe('profile', () => {
  it('P-01 범위 밖은 검증 실패', () => {
    expect(validateProfile(goodProfile())).toEqual({ ok: true, errors: [] });
    const ok = (patch) => validateProfile({ ...goodProfile(), ...patch }).ok;
    expect(ok({ heightCm: 99 })).toBe(false);
    expect(ok({ heightCm: 251 })).toBe(false);
    expect(ok({ heightCm: 250 })).toBe(true);
    expect(ok({ birthYear: 1800 })).toBe(false);
    expect(ok({ birthYear: '2007' })).toBe(false);
    expect(ok({ sex: 'X' })).toBe(false);
    expect(ok({ daysPerWeek: 2 })).toBe(false);
    expect(ok({ daysPerWeek: 6 })).toBe(false);
    expect(ok({ daysPerWeek: 5 })).toBe(true);
    expect(ok({ gyms: [] })).toBe(false);
    expect(ok({ standard: 'elite' })).toBe(false);
    expect(ok({ enlistTarget: { year: 2028, month: 13 } })).toBe(false);
    expect(ok({ enlistTarget: null })).toBe(true);
    expect(validateProfile({ ...goodProfile(), heightCm: 99 }).errors.length).toBe(1);
  });

  it('P-02 입대 미정 → 2028-03 가정', () => {
    expect(resolveEnlist({ ...goodProfile(), enlistTarget: null })).toEqual({ year: 2028, month: 3, assumed: true });
    expect(resolveEnlist(goodProfile())).toEqual({ year: 2028, month: 3, assumed: false });
    expect(resolveEnlist({ ...goodProfile(), enlistTarget: { year: 2028, month: 7 } })).toEqual({ year: 2028, month: 7, assumed: false });
  });

  it('P-02b AFT 열: combat이면 M|C, general이면 성별', () => {
    expect(aftColumn({ sex: 'F', standard: 'combat' })).toBe('M|C');
    expect(aftColumn({ sex: 'F', standard: 'general' })).toBe('F');
    expect(aftColumn({ sex: 'M', standard: 'general' })).toBe('M|C');
  });
});
