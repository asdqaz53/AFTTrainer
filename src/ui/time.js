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
