// 이어폰 알림 (설계 8.6). 보이면 소리 + 앱 팝업, 숨겨졌으면 시스템 알림(권한 있을 때) 또는 돌아왔을 때 팝업.
// 같은 id의 알림은 한 번만 (E-20). 진동은 설정이 켜졌을 때만. 음성은 한국어 음성이 있을 때만 (E-19).

export function spokenDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m && s) return `${m}분 ${s}초`;
  if (m) return `${m}분`;
  return `${s}초`;
}

export function segmentText({ label, sec, kmh }) {
  return `${spokenDuration(sec)} ${label}${kmh ? `, 시속 ${kmh}` : ''}`;
}

export function createAlerts({ audioCtxFactory, notifier, speak, vibrate, isVisible, popup, settings = {} } = {}) {
  const seen = new Set();
  let pending = [];
  let audio = null;
  const opt = (k, d) => (settings[k] === undefined ? d : settings[k]);

  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const sound = () => {
    const name = opt('alertSound', 'beep-1');
    if (!name || name === 'none') return;
    if (!audio && audioCtxFactory) audio = safe(audioCtxFactory);
    if (audio) safe(() => audio.play(name, opt('alertVolume', 1)));
  };
  const buzz = () => { if (opt('vibration', false) && vibrate) safe(() => vibrate([200, 100, 200])); };
  const visible = () => (isVisible ? !!safe(isVisible) : true);

  function notify(id, title, body) {
    if (seen.has(id)) return;
    seen.add(id);
    sound();
    buzz();
    if (visible()) {
      if (popup) safe(() => popup({ id, title, body }));
      return;
    }
    const canSystem = opt('systemNotify', true) && notifier && safe(() => notifier.permission()) === 'granted';
    if (canSystem) {
      safe(() => notifier.show(title, { body, tag: id }));
      return;
    }
    pending.push({ id, title, body });
  }

  return {
    settings,
    unlockAudio() {
      if (!audio && audioCtxFactory) audio = safe(audioCtxFactory);
      if (audio && audio.resume) safe(() => audio.resume());
    },
    restDone({ id, nextLabel }) {
      notify(id, '휴식 끝', nextLabel || '');
    },
    segmentChange(seg) {
      const text = segmentText(seg);
      const fresh = !seen.has(seg.id);
      notify(seg.id, text, '');
      if (fresh && opt('voiceGuide', false) && speak) {
        const voices = safe(() => speak.voices()) || [];
        if (voices.some((v) => String(v.lang || '').toLowerCase().startsWith('ko'))) safe(() => speak.say(text));
      }
    },
    message({ id, title, body }) {
      notify(id, title, body || '');
    },
    onVisible() {
      const list = pending;
      pending = [];
      if (popup) for (const p of list) safe(() => popup(p));
    },
    setSettings(next) { Object.assign(settings, next); },
  };
}

// 실제 브라우저용 부품. 하나라도 없으면 그 기능만 빠진다 (E-11)
export function browserAlertParts({ win, loadBinary, onPopup }) {
  const buffers = {};
  const audioCtxFactory = () => {
    const AC = win.AudioContext || win.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    for (const n of ['beep-1', 'beep-2', 'beep-3']) {
      loadBinary(`./sounds/${n}.wav`).then((buf) => ctx.decodeAudioData(buf)).then((b) => { buffers[n] = b; }).catch(() => {});
    }
    return {
      resume: () => (ctx.state === 'suspended' ? ctx.resume() : Promise.resolve()),
      play(name, volume = 1) {
        const b = buffers[name];
        if (!b) return;
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = volume;
        src.buffer = b;
        src.connect(gain).connect(ctx.destination);
        src.start();
      },
    };
  };
  const notifier = {
    permission: () => (win.Notification ? win.Notification.permission : 'denied'),
    // 서비스 워커가 페이지를 맡고 있으면 그쪽으로(안드로이드는 이 방법만 됨), 아니면 Notification 생성자로
    show: (title, opts) => {
      const o = { ...opts, icon: './icons/icon-192.png', silent: false };
      const sw = win.navigator.serviceWorker;
      if (sw && sw.controller) return sw.ready.then((reg) => reg.showNotification(title, o));
      return Promise.resolve(new win.Notification(title, o));
    },
  };
  const speak = win.speechSynthesis && win.SpeechSynthesisUtterance ? {
    voices: () => win.speechSynthesis.getVoices(),
    say: (text) => {
      const u = new win.SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      win.speechSynthesis.speak(u);
    },
  } : null;
  const vibrate = win.navigator.vibrate ? (p) => win.navigator.vibrate(p) : null;
  return { audioCtxFactory, notifier, speak, vibrate, isVisible: () => win.document.visibilityState === 'visible', popup: onPopup };
}
