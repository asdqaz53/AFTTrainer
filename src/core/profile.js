// 프로필 검증과 파생 값 (설계 5.1)

export const DEFAULT_ENLIST = { year: 2028, month: 3 };

const isInt = (v) => typeof v === 'number' && Number.isInteger(v);

export function validateProfile(p) {
  const errors = [];
  if (!p || typeof p !== 'object') return { ok: false, errors: ['프로필이 없어요'] };
  if (typeof p.heightCm !== 'number' || !(p.heightCm >= 100 && p.heightCm <= 250)) errors.push('키는 100~250cm로 입력해 주세요');
  if (!isInt(p.birthYear) || p.birthYear < 1940 || p.birthYear > 2020) errors.push('출생연도를 확인해 주세요');
  if (p.sex !== 'M' && p.sex !== 'F') errors.push('성별을 골라 주세요');
  if (p.standard !== 'general' && p.standard !== 'combat') errors.push('AFT 기준을 골라 주세요');
  if (!isInt(p.daysPerWeek) || p.daysPerWeek < 3 || p.daysPerWeek > 5) errors.push('주 운동 횟수는 3~5회예요');
  if (!Array.isArray(p.gyms) || p.gyms.length < 1) errors.push('헬스장을 하나 이상 넣어 주세요');
  else if (p.gyms.some((g) => !g || typeof g.id !== 'string' || typeof g.name !== 'string' || !g.name.trim() || !Array.isArray(g.equipment))) errors.push('헬스장 정보를 확인해 주세요');
  if (p.enlistTarget != null) {
    const e = p.enlistTarget;
    if (!isInt(e.year) || e.year < 2025 || e.year > 2040 || !isInt(e.month) || e.month < 1 || e.month > 12) errors.push('입대 예정 연월을 확인해 주세요');
  }
  return { ok: errors.length === 0, errors };
}

export function resolveEnlist(p) {
  if (p && p.enlistTarget) return { year: p.enlistTarget.year, month: p.enlistTarget.month, assumed: false };
  return { ...DEFAULT_ENLIST, assumed: true };
}

// 세션 장소 표시. 지운 헬스장은 "삭제된 헬스장" (D-09)
export function placeLabel(place, profile) {
  if (place === 'home') return '집';
  const g = ((profile && profile.gyms) || []).find((x) => x.id === place);
  return g ? g.name : '삭제된 헬스장';
}

export function aftColumn(p) {
  if (p.standard === 'combat') return 'M|C';
  return p.sex === 'F' ? 'F' : 'M|C';
}
