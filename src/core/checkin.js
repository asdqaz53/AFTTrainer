// 운동 직전 체크인과 그날 조정 (설계 5.3, 6.3)
import { weekStart } from './dates.js';

export const JOINTS = ['shoulder', 'elbow', 'wrist', 'lowerback', 'knee', 'ankle'];
export const MUSCLES = ['chest', 'back', 'shoulders', 'arms', 'core', 'legs'];
export const GYM_MINUTES = [30, 45, 60, 90];
export const HOME_MINUTES = [20, 30];

function fitMinutes(minutes, place) {
  const options = place === 'home' ? HOME_MINUTES : GYM_MINUTES;
  if (options.includes(minutes)) return minutes;
  // 가장 가까운 선택지. 같으면 짧은 쪽
  let best = options[0];
  for (const o of options) if (Math.abs(o - minutes) < Math.abs(best - minutes)) best = o;
  return best;
}

function defaultPlace(profile) {
  const gyms = profile.gyms || [];
  const lp = profile.lastPlace;
  if (lp === 'home') return 'home';
  if (lp && gyms.some((g) => g.id === lp)) return lp;
  return gyms.length ? gyms[0].id : 'home';
}

export function defaultCheckIn(last, profile) {
  const place = defaultPlace(profile);
  if (!last) {
    return { place, condition: 'ok', sleep: 'good', soreness: [], pain: [], minutes: fitMinutes(60, place) };
  }
  return {
    place,
    condition: last.condition,
    sleep: last.sleep,
    soreness: [...(last.soreness || [])],
    pain: [],
    minutes: fitMinutes(last.minutes, place),
  };
}

function painStreak(joint, current, recent) {
  const prev = recent
    .filter((c) => c.id !== current.id && c.date <= current.date)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  let streak = 1;
  for (const c of prev) {
    if ((c.pain || []).includes(joint)) streak += 1;
    else break;
  }
  return streak;
}

export function deriveAdjustments(checkIn, recentCheckIns) {
  const tired = checkIn.condition === 'tired';
  const poor = checkIn.sleep === 'poor';
  const pain = [...(checkIn.pain || [])];
  let painWarning = null;
  for (const joint of pain) {
    const streak = painStreak(joint, checkIn, recentCheckIns || []);
    if (streak >= 3 && (!painWarning || streak > painWarning.streak)) painWarning = { joint, streak };
  }
  return {
    setDelta: tired || poor ? -1 : 0,
    lightDay: tired && poor,
    swapHiit: tired || poor,
    soreParts: [...(checkIn.soreness || [])],
    excludedJoints: pain,
    painWarning,
    needsDoctorNotice: pain.length > 0,
    timeMin: checkIn.minutes,
    place: checkIn.place,
  };
}

export function validateWeekOverride({ weekStart: ws, days }) {
  if (!Number.isInteger(days) || days < 2) return { ok: false, reason: '이번 주는 최소 2회예요' };
  if (days > 5) return { ok: false, reason: '최대 5회까지 고를 수 있어요' };
  if (typeof ws !== 'string' || weekStart(ws) !== ws) return { ok: false, reason: '주 시작 날짜가 월요일이 아니에요' };
  return { ok: true, reason: '' };
}

export function effectiveDaysPerWeek(profile, today) {
  const o = profile.weekOverride;
  if (o && o.weekStart === weekStart(today)) return o.days;
  return profile.daysPerWeek;
}

export function canPlan(profile) {
  const hs = profile.healthScreen;
  if (!hs) return { ok: false, reason: '건강 확인을 먼저 해 주세요' };
  const anyYes = (hs.answers || []).some(Boolean);
  if (anyYes && !hs.noticeAcknowledgedAt) return { ok: false, reason: '진료 권유를 확인해야 루틴을 만들 수 있어요' };
  return { ok: true, reason: '' };
}
