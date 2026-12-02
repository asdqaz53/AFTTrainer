// 해시 라우터. #/home, #/records, #/mock, #/settings, #/checkin, #/session, #/onboarding ...
// 운동 관련 전체 화면에서는 아래 탭을 숨긴다 (설계 8.0-5).
export const TABS = ['home', 'records', 'mock', 'settings'];
export const FULLSCREEN = ['onboarding', 'checkin', 'session', 'running', 'summary', 'bodylog', 'backup', 'formcheck', 'help', 'storage'];

export function parseHash(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const [name, query = ''] = raw.split('?');
  const params = {};
  for (const part of query.split('&').filter(Boolean)) {
    const [k, v = ''] = part.split('=');
    params[decodeURIComponent(k)] = decodeURIComponent(v);
  }
  return { name: name || '', params };
}

export function createRouter({ onRoute, win = window }) {
  const go = () => onRoute(parseHash(win.location.hash));
  win.addEventListener('hashchange', go);
  return {
    start: go,
    navigate(name, params = {}) {
      const q = Object.keys(params).map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`).join('&');
      const next = `#/${name}${q ? `?${q}` : ''}`;
      if (win.location.hash === next) go();
      else win.location.hash = next;
    },
    replace(name) {
      win.history.replaceState(null, '', `#/${name}`);
      go();
    },
    current: () => parseHash(win.location.hash),
  };
}
