import { describe, it, expect } from 'vitest';
import { createAlerts } from '../../src/ui/alerts.js';

function fakes({ visible = true, permission = 'granted', voices = [{ lang: 'ko-KR' }], settings = {} } = {}) {
  const calls = { beep: 0, popups: [], notify: [], vibrate: 0, speak: [] };
  let vis = visible;
  const audioCtxFactory = () => ({
    state: 'running',
    resume() { return Promise.resolve(); },
    play(name) { calls.beep += 1; calls.lastSound = name; },
  });
  const notifier = {
    permission: () => permission,
    show(title, opts) { calls.notify.push({ title, ...opts }); return Promise.resolve(); },
  };
  const speak = { voices: () => voices, say(text) { calls.speak.push(text); } };
  const alerts = createAlerts({
    audioCtxFactory,
    notifier,
    speak,
    vibrate: () => { calls.vibrate += 1; },
    isVisible: () => vis,
    popup: (p) => calls.popups.push(p),
    settings: { alertSound: 'beep-1', systemNotify: true, voiceGuide: false, vibration: false, ...settings },
  });
  return { alerts, calls, setVisible: (v) => { vis = v; } };
}

describe('alerts', () => {
  it('E-17 보일 때: 앱 팝업 + 알림음 1번, 진동 없음 (기본값)', () => {
    const { alerts, calls } = fakes();
    alerts.unlockAudio();
    alerts.restDone({ id: 'r1', nextLabel: '3세트째 시작' });
    expect(calls.beep).toBe(1);
    expect(calls.popups).toEqual([{ id: 'r1', title: '휴식 끝', body: '3세트째 시작' }]);
    expect(calls.notify).toEqual([]);
    expect(calls.vibrate).toBe(0);
  });

  it('E-18 숨겨졌을 때: 권한이 있으면 시스템 알림 1개, 없으면 돌아왔을 때 팝업', () => {
    const a = fakes({ visible: false });
    a.alerts.restDone({ id: 'r2', nextLabel: '2세트째 시작' });
    expect(a.calls.notify).toHaveLength(1);
    expect(a.calls.notify[0].title).toBe('휴식 끝');
    expect(a.calls.popups).toEqual([]);
    const b = fakes({ visible: false, permission: 'denied' });
    b.alerts.restDone({ id: 'r3', nextLabel: '2세트째 시작' });
    expect(b.calls.notify).toEqual([]);
    expect(b.calls.popups).toEqual([]);
    b.setVisible(true);
    b.alerts.onVisible();
    expect(b.calls.popups).toHaveLength(1);
    b.alerts.onVisible();
    expect(b.calls.popups).toHaveLength(1);
  });

  it('E-19 러닝 구간 변경: 알림음 + 음성(켜져 있고 한국어 음성이 있을 때만)', () => {
    const on = fakes({ settings: { voiceGuide: true } });
    on.alerts.segmentChange({ id: 's1', label: '걷기', sec: 120, kmh: 5.5 });
    expect(on.calls.beep).toBe(1);
    expect(on.calls.speak).toEqual(['2분 걷기, 시속 5.5']);
    const noKo = fakes({ settings: { voiceGuide: true }, voices: [{ lang: 'en-US' }] });
    expect(() => noKo.alerts.segmentChange({ id: 's2', label: '뛰기', sec: 60, kmh: 8 })).not.toThrow();
    expect(noKo.calls.speak).toEqual([]);
    expect(noKo.calls.beep).toBe(1);
    const off = fakes();
    off.alerts.segmentChange({ id: 's3', label: '뛰기', sec: 90, kmh: 8 });
    expect(off.calls.speak).toEqual([]);
  });

  it('E-20 같은 알림은 한 번만 (팝업과 시스템 알림 중복 없음)', () => {
    const { alerts, calls, setVisible } = fakes({ visible: false });
    alerts.restDone({ id: 'r4', nextLabel: 'x' });
    alerts.restDone({ id: 'r4', nextLabel: 'x' });
    setVisible(true);
    alerts.onVisible();
    expect(calls.notify).toHaveLength(1);
    expect(calls.popups).toHaveLength(0);
  });

  it('E-20b 진동은 설정이 켜졌을 때만, 소리를 끄면 소리 없음, 기능이 없어도 오류 없음', () => {
    const v = fakes({ settings: { vibration: true, alertSound: 'none' } });
    v.alerts.restDone({ id: 'r5', nextLabel: 'x' });
    expect(v.calls.vibrate).toBe(1);
    expect(v.calls.beep).toBe(0);
    const bare = createAlerts({ isVisible: () => true, popup: () => {}, settings: {} });
    expect(() => { bare.unlockAudio(); bare.restDone({ id: 'z', nextLabel: 'x' }); bare.segmentChange({ id: 'y', label: '뛰기', sec: 60, kmh: 8 }); bare.onVisible(); }).not.toThrow();
  });

  it('E-19b 음성 문구: 초를 분·초로 읽는다', () => {
    const on = fakes({ settings: { voiceGuide: true } });
    on.alerts.segmentChange({ id: 'a', label: '뛰기', sec: 90, kmh: 8 });
    on.alerts.segmentChange({ id: 'b', label: '빠르게', sec: 60, kmh: 11 });
    on.alerts.segmentChange({ id: 'c', label: '실내 자전거', sec: 600, kmh: 0 });
    expect(on.calls.speak).toEqual(['1분 30초 뛰기, 시속 8', '1분 빠르게, 시속 11', '10분 실내 자전거']);
  });
});
