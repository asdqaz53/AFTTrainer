// 브라우저 기능 가짜: 오디오·알림·Wake Lock·음성·진동 호출을 window.__calls에 기록한다
export async function installFakes(page, { permission = 'granted', wakeLock = true, vibrate = true, share = true, voices = ['ko-KR'] } = {}) {
  await page.addInitScript(({ permission, wakeLock, vibrate, share, voices }) => {
    const calls = { sounds: 0, notifications: [], wakeLock: 0, wakeRelease: 0, speak: [], vibrate: 0, permissionAsked: 0 };
    window.__calls = calls;
    class FakeCtx {
      constructor() { this.state = 'running'; this.destination = {}; }
      resume() { return Promise.resolve(); }
      decodeAudioData() { return Promise.resolve({ fake: true }); }
      createBufferSource() { return { connect: (x) => x, start: () => { calls.sounds += 1; } }; }
      createGain() { return { gain: { value: 1 }, connect: (x) => x }; }
    }
    window.AudioContext = FakeCtx;
    window.webkitAudioContext = FakeCtx;
    class FakeNotification {
      constructor(title, opts) { calls.notifications.push({ title, ...(opts || {}) }); }
      static requestPermission() { calls.permissionAsked += 1; FakeNotification.permission = 'granted'; return Promise.resolve('granted'); }
    }
    FakeNotification.permission = permission;
    window.Notification = FakeNotification;
    if (wakeLock) {
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => { calls.wakeLock += 1; return Promise.resolve({ release: () => { calls.wakeRelease += 1; return Promise.resolve(); }, addEventListener() {} }); } } });
    } else {
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined });
    }
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate ? () => { calls.vibrate += 1; return true; } : undefined });
    if (!share) Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => voices.map((lang) => ({ lang })), speak: (u) => calls.speak.push(u.text), cancel() {} } });
    window.SpeechSynthesisUtterance = function U(text) { this.text = text; };
    // 화면 숨김 흉내: window.__setHidden(true)
    let hidden = false;
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    window.__setHidden = (v) => { hidden = v; document.dispatchEvent(new Event('visibilitychange')); };
  }, { permission, wakeLock, vibrate, share, voices });
}

export const calls = (page) => page.evaluate(() => window.__calls);
