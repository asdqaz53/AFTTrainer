import { describe, it, expect } from 'vitest';
import {
  defaultCheckIn, deriveAdjustments, validateWeekOverride, effectiveDaysPerWeek, canPlan, JOINTS, MUSCLES,
} from '../../src/core/checkin.js';

const profile = (patch = {}) => ({
  daysPerWeek: 4,
  gyms: [{ id: 'g1', name: 'A', equipment: [] }, { id: 'g2', name: 'B', equipment: [] }],
  lastPlace: null,
  weekOverride: null,
  healthScreen: { answers: [false, false, false], date: '2026-12-01', noticeAcknowledgedAt: null },
  ...patch,
});
const ci = (patch = {}) => ({
  id: 'c', date: '2026-12-03', place: 'g1', condition: 'good', sleep: 'good', soreness: [], pain: [], minutes: 60, ...patch,
});

describe('check-in', () => {
  it('C-00 부위 상수', () => {
    expect(JOINTS).toEqual(['shoulder', 'elbow', 'wrist', 'lowerback', 'knee', 'ankle']);
    expect(MUSCLES).toEqual(['chest', 'back', 'shoulders', 'arms', 'core', 'legs']);
  });

  it('C-03 tired → 세트 -1, 가벼운 날은 아님', () => {
    const a = deriveAdjustments(ci({ condition: 'tired' }), []);
    expect(a.setDelta).toBe(-1);
    expect(a.lightDay).toBe(false);
    expect(a.swapHiit).toBe(true);
    const g = deriveAdjustments(ci(), []);
    expect(g).toMatchObject({ setDelta: 0, lightDay: false, swapHiit: false, timeMin: 60, place: 'g1' });
    expect(deriveAdjustments(ci({ sleep: 'poor' }), []).setDelta).toBe(-1);
  });

  it('C-04 tired + 잠 poor → 가벼운 날', () => {
    const a = deriveAdjustments(ci({ condition: 'tired', sleep: 'poor' }), []);
    expect(a).toMatchObject({ setDelta: -1, lightDay: true, swapHiit: true });
  });

  it('C-05 근육통 부위 전달', () => {
    expect(deriveAdjustments(ci({ soreness: ['legs'] }), []).soreParts).toEqual(['legs']);
  });

  it('C-06 통증 knee → 관절 제외 + 진료 안내', () => {
    const a = deriveAdjustments(ci({ pain: ['knee'] }), []);
    expect(a.excludedJoints).toEqual(['knee']);
    expect(a.needsDoctorNotice).toBe(true);
    expect(deriveAdjustments(ci(), []).needsDoctorNotice).toBe(false);
  });

  it('C-07 같은 부위 통증 3회 연속 → 경고', () => {
    const prev = [
      ci({ id: 'a', date: '2026-12-01', pain: ['knee'] }),
      ci({ id: 'b', date: '2026-12-02', pain: ['knee', 'wrist'] }),
    ];
    expect(deriveAdjustments(ci({ pain: ['knee'] }), prev).painWarning).toEqual({ joint: 'knee', streak: 3 });
    expect(deriveAdjustments(ci({ pain: ['wrist'] }), prev).painWarning).toBeNull();
    const broken = [prev[0], ci({ id: 'b', date: '2026-12-02', pain: [] })];
    expect(deriveAdjustments(ci({ pain: ['knee'] }), broken).painWarning).toBeNull();
    // 순서가 섞여 들어와도 날짜순으로 본다
    expect(deriveAdjustments(ci({ pain: ['knee'] }), [prev[1], prev[0]]).painWarning).toEqual({ joint: 'knee', streak: 3 });
    // 같은 체크인이 목록에 들어 있어도 두 번 세지 않는다
    const me = ci({ id: 'c', pain: ['knee'] });
    expect(deriveAdjustments(me, [prev[1], me]).painWarning).toBeNull();
  });

  it('C-08 기본값 = 지난 체크인, 통증은 없음', () => {
    const last = ci({ condition: 'tired', sleep: 'poor', soreness: ['legs'], pain: ['knee'], minutes: 45, place: 'g2' });
    const d = defaultCheckIn(last, profile({ lastPlace: 'g2' }));
    expect(d).toMatchObject({ condition: 'tired', sleep: 'poor', soreness: ['legs'], pain: [], minutes: 45, place: 'g2' });
    const first = defaultCheckIn(null, profile());
    expect(first).toMatchObject({ condition: 'ok', sleep: 'good', soreness: [], pain: [], minutes: 60, place: 'g1' });
    expect(d.soreness).not.toBe(last.soreness);
  });

  it('C-09 이번 주만 바꾸기: 최소 2, 다음 주 월요일부터 원래대로', () => {
    expect(validateWeekOverride({ weekStart: '2026-11-30', days: 2 }).ok).toBe(true);
    expect(validateWeekOverride({ weekStart: '2026-11-30', days: 1 }).ok).toBe(false);
    expect(validateWeekOverride({ weekStart: '2026-11-30', days: 6 }).ok).toBe(false);
    expect(validateWeekOverride({ weekStart: '2026-12-01', days: 3 }).ok).toBe(false);
    const p = profile({ weekOverride: { weekStart: '2026-11-30', days: 2 } });
    expect(effectiveDaysPerWeek(p, '2026-12-06')).toBe(2);
    expect(effectiveDaysPerWeek(p, '2026-12-07')).toBe(4);
    expect(effectiveDaysPerWeek(profile(), '2026-12-03')).toBe(4);
  });

  it('C-10 건강 확인 예 + 진료 권유 미확인 → 루틴 안 만듦', () => {
    expect(canPlan(profile()).ok).toBe(true);
    const yes = profile({ healthScreen: { answers: [false, true, false], date: '2026-12-01', noticeAcknowledgedAt: null } });
    expect(canPlan(yes).ok).toBe(false);
    expect(typeof canPlan(yes).reason).toBe('string');
    const ack = profile({ healthScreen: { answers: [false, true, false], date: '2026-12-01', noticeAcknowledgedAt: '2026-12-01' } });
    expect(canPlan(ack).ok).toBe(true);
    expect(canPlan(profile({ healthScreen: null })).ok).toBe(false);
  });

  it('C-11 장소 기본값 = 지난 장소, 집이면 20/30분', () => {
    expect(defaultCheckIn(null, profile({ lastPlace: 'g2' })).place).toBe('g2');
    expect(defaultCheckIn(null, profile({ lastPlace: 'gone' })).place).toBe('g1');
    const home = defaultCheckIn(ci({ place: 'home', minutes: 30 }), profile({ lastPlace: 'home' }));
    expect(home).toMatchObject({ place: 'home', minutes: 30 });
    expect(defaultCheckIn(ci({ minutes: 90 }), profile({ lastPlace: 'home' })).minutes).toBe(30);
    expect(defaultCheckIn(ci({ minutes: 20, place: 'home' }), profile({ lastPlace: 'g1' })).minutes).toBe(30);
    expect(deriveAdjustments(ci({ place: 'home', minutes: 20 }), [])).toMatchObject({ place: 'home', timeMin: 20 });
  });
});
