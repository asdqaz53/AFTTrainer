// 저장 객체 검증 (설계 5, 9.1). 쓰기 전에 검사하고, 실패하면 저장하지 않는다 (D-02).
import { validateProfile } from '../core/profile.js';

export const SCHEMA_VERSION = 1;
export const DATA_STORES = ['profile', 'bodyLogs', 'checkIns', 'sessions', 'exerciseStates', 'mockTests', 'setupNotes', 'settings'];
export const STORES = [...DATA_STORES, 'snapshots', 'meta'];
export const KEY_PATHS = {
  profile: 'id', bodyLogs: 'date', checkIns: 'id', sessions: 'id', exerciseStates: 'exerciseId',
  mockTests: 'date', setupNotes: 'key', settings: 'id', snapshots: null, meta: 'id',
};
export const SETUP_NOTE_MAX = 100;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v) => typeof v === 'string' && DATE.test(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const RULES = {
  profile(o, e) {
    if (o.id !== 'me') e.push('profile id는 me');
    if (!isDate(o.startDate)) e.push('시작 날짜 형식');
    e.push(...validateProfile(o).errors);
  },
  bodyLogs(o, e) {
    if (!isDate(o.date)) e.push('날짜 형식');
    if (!isNum(o.weightKg) || o.weightKg < 30 || o.weightKg > 250) e.push('체중은 30~250kg');
    if (o.waistCm != null && (!isNum(o.waistCm) || o.waistCm < 40 || o.waistCm > 200)) e.push('허리둘레는 40~200cm');
  },
  checkIns(o, e) {
    if (!isStr(o.id)) e.push('id');
    if (!isDate(o.date)) e.push('날짜 형식');
    if (!isStr(o.place)) e.push('장소');
    if (!['good', 'ok', 'tired'].includes(o.condition)) e.push('컨디션');
    if (!['good', 'poor'].includes(o.sleep)) e.push('잠');
    if (!Array.isArray(o.soreness) || !Array.isArray(o.pain)) e.push('부위 목록');
    if (!isNum(o.minutes)) e.push('시간');
  },
  sessions(o, e) {
    if (!isStr(o.id)) e.push('id');
    if (!isDate(o.date)) e.push('날짜 형식');
    if (!['gym', 'home', 'mockAft'].includes(o.mode)) e.push('세션 종류');
    if (!Array.isArray(o.items)) e.push('운동 목록');
  },
  exerciseStates(o, e) {
    if (!isStr(o.exerciseId)) e.push('운동 id');
    if (!isNum(o.workingKg) || o.workingKg < 0 || o.workingKg > 400) e.push('무게는 0~400kg');
    if (!isNum(o.repTarget)) e.push('목표 반복');
    if (!Array.isArray(o.history)) e.push('기록');
  },
  mockTests(o, e) {
    if (!isDate(o.date)) e.push('날짜 형식');
    if (!isObj(o.results)) e.push('결과');
  },
  setupNotes(o, e) {
    if (!isStr(o.gymId) || !isStr(o.exerciseId)) e.push('헬스장·운동');
    if (o.key !== `${o.gymId}|${o.exerciseId}`) e.push('메모 키');
    if (typeof o.text !== 'string') e.push('메모');
    else if (o.text.length > SETUP_NOTE_MAX) e.push(`메모는 ${SETUP_NOTE_MAX}자까지`);
  },
  settings(o, e) {
    if (o.id !== 'app') e.push('settings id는 app');
  },
};

export function validate(storeName, obj) {
  const errors = [];
  if (storeName === 'snapshots') {
    if (!isObj(obj) || !isStr(obj.label) || !isObj(obj.dump)) errors.push('보관본 형식');
    return { ok: errors.length === 0, errors };
  }
  if (storeName === 'meta') {
    if (!isObj(obj) || !isStr(obj.id)) errors.push('meta 형식');
    return { ok: errors.length === 0, errors };
  }
  const rule = RULES[storeName];
  if (!rule) return { ok: false, errors: [`모르는 저장소: ${storeName}`] };
  if (!isObj(obj)) return { ok: false, errors: ['객체가 아님'] };
  if (obj.schemaVersion !== SCHEMA_VERSION && typeof obj.schemaVersion !== 'number') errors.push('schemaVersion 없음');
  rule(obj, errors);
  return { ok: errors.length === 0, errors };
}
