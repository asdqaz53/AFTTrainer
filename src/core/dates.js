// 날짜는 로컬 'YYYY-MM-DD' 문자열. 계산은 UTC 자정으로 해석해 일광 절약 시간 영향을 없앤다.

const DAY_MS = 86400000;

function toUtc(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) throw new Error('날짜 형식');
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fromUtc(ms) {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const da = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${da}`;
}

export function daysBetween(a, b) {
  return Math.round((toUtc(b) - toUtc(a)) / DAY_MS);
}

export function addDays(d, n) {
  return fromUtc(toUtc(d) + n * DAY_MS);
}

// 주의 시작은 월요일
export function weekStart(d) {
  const dow = new Date(toUtc(d)).getUTCDay(); // 0=일
  const back = (dow + 6) % 7;
  return addDays(d, -back);
}

// D-day는 입대 달의 1일
export function enlistCountdown(today, { year, month }) {
  const target = `${year}-${String(month).padStart(2, '0')}-01`;
  const days = daysBetween(today, target);
  return { days, weeks: days > 0 ? Math.floor(days / 7) : 0 };
}

// 생일을 모르므로 보수적으로 근사: 그해 생일이 아직 안 지났다고 본다 (더 어린 쪽)
export function ageOn(birthYear, date) {
  return Number(date.slice(0, 4)) - birthYear - 1;
}

