// 단위 변환과 숫자 입력 처리. 순수 함수만 둔다.

const LBS_PER_KG = 2.20462262;

export const INCREMENTS = { barbell: 2.5, dumbbell: 2, machine: 5, bodyweight: 0 };

export function kgToLbs(kg) {
  return Math.round(kg * LBS_PER_KG * 100) / 100;
}

// 점수 계산용: 정수 lbs로 내림 (설계 11.2, U-01)
export function kgToLbsFloor(kg) {
  return Math.floor(kg * LBS_PER_KG + 1e-9);
}

// "77,3" 같은 쉼표 입력은 소수점으로 받는다. 범위 밖이면 거부한다 (RF-3)
export function parseKg(text, { min, max }) {
  const s = String(text == null ? '' : text).trim().replace(',', '.');
  if (s === '') return { ok: false, reason: '숫자를 입력해 주세요' };
  if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false, reason: '숫자만 입력해 주세요' };
  const value = Number(s);
  if (!Number.isFinite(value) || value < min || value > max || (min > 0 && value === 0)) {
    return { ok: false, reason: `${min}~${max} 사이로 입력해 주세요` };
  }
  return { ok: true, value };
}

export function parseDuration(text) {
  const m = /^(\d{1,3}):([0-5]\d)$/.exec(String(text == null ? '' : text).trim());
  if (!m) throw new Error('시간 형식');
  return Number(m[1]) * 60 + Number(m[2]);
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.round(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${mm}:${ss < 10 ? '0' : ''}${ss}`;
}

// 기구 단위로 반올림. down이면 내림. step으로 데이터의 단위를 덮어쓸 수 있다 (U-05)
export function roundToIncrement(kg, equipment, { down = false, step } = {}) {
  const inc = step != null ? step : INCREMENTS[equipment];
  if (!inc) return Math.max(0, kg);
  const q = kg / inc;
  const n = down ? Math.floor(q + 1e-9) : Math.round(q + 1e-9);
  return Math.max(0, Math.round(n * inc * 100) / 100);
}
