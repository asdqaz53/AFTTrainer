// 화면 쪽 시계. core는 시간을 직접 읽지 않으므로 여기서 오늘 날짜와 지금 시각을 만들어 넘긴다.
export function localToday(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function nowMs() {
  return Date.now();
}

export function nowIso(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${localToday(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function formatKoreanDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const dow = '일월화수목금토'[new Date(y, m - 1, d).getDay()];
  return `${m}월 ${d}일 (${dow})`;
}

// 분:초 입력. 2:28, 2.28, 2,28, 2 28, 228(뒤 두 자리가 초), 45(초)를 받는다. 초가 60 이상이면 null
export function parseClock(text) {
  const t = String(text == null ? '' : text).trim();
  let m;
  let s;
  const sep = /^(\d{1,3})\s*[:.,\s]\s*(\d{1,2})$/.exec(t);
  if (sep) { m = Number(sep[1]); s = Number(sep[2].length === 1 ? `${sep[2]}0` : sep[2]); } else if (/^\d{3,5}$/.test(t)) { m = Number(t.slice(0, -2)); s = Number(t.slice(-2)); } else if (/^\d{1,2}$/.test(t)) { m = 0; s = Number(t); } else return null;
  if (s >= 60) return null;
  return m * 60 + s;
}
