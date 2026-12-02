// 앱 시작 (설계 8, 13). 순서: 테마 → 저장소 열기 → 못 열면 안내 → 프로필 없으면 첫 설정 → 홈.
import { openStore } from '../store/db.js';
import { createRouter, TABS, FULLSCREEN } from './router.js';
import { h, clear, icon, alertPopup } from './components.js';
import { createAlerts, browserAlertParts } from './alerts.js';
import { loadAppData, loadBinary } from './loaddata.js';
import { localToday, nowMs, nowIso } from './time.js';

export const DEFAULT_SETTINGS = {
  schemaVersion: 1, id: 'app', lastBackupAt: null, firstUseAt: null, theme: 'dark', restSecDefault: null,
  alertSound: 'beep-1', alertVolume: 1, voiceGuide: false, systemNotify: true, vibration: false, wakeLock: true,
  reducedMotion: false, appVersionSeen: null, splitScreenTipShown: false,
};

const TAB_LABELS = { home: '홈', records: '기록', mock: '모의 AFT', settings: '설정' };
const TAB_ICONS = { home: 'home', records: 'records', mock: 'mock', settings: 'settings' };

const SCREENS = {
  onboarding: () => import('./screens/onboarding.js'),
  home: () => import('./screens/home.js'),
  records: () => import('./screens/records.js'),
  mock: () => import('./screens/mockaft.js'),
  settings: () => import('./screens/settings.js'),
  checkin: () => import('./screens/checkin.js'),
  session: () => import('./screens/session.js'),
  running: () => import('./screens/running.js'),
  summary: () => import('./screens/summary.js'),
  bodylog: () => import('./screens/bodylog.js'),
  backup: () => import('./screens/backup.js'),
  formcheck: () => import('./screens/formcheck.js'),
  help: () => import('./screens/help.js'),
};

function safeLocal(key, value) {
  try {
    if (value === undefined) return window.localStorage.getItem(key);
    window.localStorage.setItem(key, value);
  } catch { /* 사생활 보호 모드 등: 무시 */ }
  return null;
}

export function applyTheme(theme) {
  const t = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', t);
  safeLocal('aft-theme', t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'light' ? '#F7F8FA' : '#0F1115');
}

function buildTabbar(router) {
  const nav = h('nav', { class: 'tabbar', 'aria-label': '메뉴' });
  for (const t of TABS) {
    nav.appendChild(h('button', { type: 'button', class: 'tab', dataset: { tab: t }, onClick: () => router.navigate(t) }, icon(TAB_ICONS[t]), h('span', { text: TAB_LABELS[t] })));
  }
  return nav;
}

function storageNotice(reason) {
  return h('main', { class: 'screen full', dataset: { screen: 'storage' } },
    h('h1', { text: '기록을 저장할 수 없는 상태예요' }),
    h('p', { text: '이 브라우저가 저장 공간을 막고 있어요. 사생활 보호(시크릿) 모드라면 일반 모드로 열어 주세요. 홈 화면에 추가한 앱으로 열면 가장 안전해요.' }),
    h('p', { class: 'muted small', text: `이유: ${reason}` }));
}

async function start() {
  applyTheme(safeLocal('aft-theme') || 'dark');
  const root = document.getElementById('app');
  const store = await openStore({ indexedDB: window.indexedDB });
  if (store.unavailable) {
    clear(root).appendChild(storageNotice(store.reason));
    return;
  }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch { /* 지원 안 함 */ }

  const data = await loadAppData();
  let settings = { ...DEFAULT_SETTINGS, ...((await store.get('settings', 'app')) || {}) };
  if (!settings.firstUseAt) {
    settings.firstUseAt = localToday();
    await store.put('settings', settings);
  }
  applyTheme(settings.theme);

  const parts = browserAlertParts({ win: window, loadBinary, onPopup: (p) => alertPopup(p) });
  const alerts = createAlerts({ ...parts, settings: { ...settings } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') alerts.onVisible(); });
  document.addEventListener('pointerdown', () => alerts.unlockAudio(), { once: true, capture: true });

  let renderToken = 0;
  const ctx = {
    store,
    data,
    alerts,
    today: () => localToday(),
    now: () => nowMs(),
    nowIso: () => nowIso(),
    profile: await store.get('profile', 'me'),
    settings,
    async saveSettings(patch) {
      ctx.settings = { ...ctx.settings, ...patch };
      await store.put('settings', ctx.settings);
      alerts.setSettings(ctx.settings);
      if (patch.theme) applyTheme(patch.theme);
    },
    async saveProfile(p) {
      await store.put('profile', p);
      ctx.profile = p;
    },
    navigate: (name, params) => router.navigate(name, params),
    updateReady: false,
    applyUpdate() {
      const reg = ctx.updateReady;
      if (!reg || !reg.waiting) return;
      ctx.applyingUpdate = true;
      reg.waiting.postMessage('skipWaiting');
    },
    sessionActive: false,
  };

  const tabbar = buildTabbar({ navigate: (n) => router.navigate(n) });
  document.body.appendChild(tabbar);

  async function onRoute({ name, params }) {
    let target = name;
    if (!ctx.profile && target !== 'onboarding' && target !== 'backup' && target !== 'help') target = 'onboarding';
    if (!target || !SCREENS[target]) target = ctx.profile ? 'home' : 'onboarding';
    if (target !== name) { router.replace(target); return; }
    const token = ++renderToken;
    tabbar.hidden = FULLSCREEN.includes(target) || !ctx.profile;
    for (const b of tabbar.querySelectorAll('.tab')) b.setAttribute('aria-current', b.dataset.tab === target ? 'page' : 'false');
    // 이전 화면의 타이머·Wake Lock을 먼저 정리한다. 새 화면은 render 안에서 자기 cleanup을 등록한다
    if (ctx.cleanup) { try { ctx.cleanup(); } catch { /* 무시 */ } ctx.cleanup = null; }
    const mod = await SCREENS[target]();
    const el = await mod.render(ctx, params);
    if (token !== renderToken) { if (ctx.cleanup) { try { ctx.cleanup(); } catch { /* 무시 */ } ctx.cleanup = null; } return; }
    clear(root).appendChild(el);
    if (mod.mounted) mod.mounted(ctx, el, params);
    window.scrollTo(0, 0);
  }
  const router = createRouter({ onRoute });
  ctx.router = router;
  router.start();
  registerServiceWorker(ctx);
}

function registerServiceWorker(ctx) {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
    const markWaiting = () => { if (reg.waiting && navigator.serviceWorker.controller) { ctx.updateReady = reg; window.dispatchEvent(new Event('aft-update')); } };
    markWaiting();
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') markWaiting(); });
    });
  }).catch(() => { /* 오프라인 캐시 없이도 앱은 돈다 */ });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded || !ctx.applyingUpdate) return;
    reloaded = true;
    window.location.reload();
  });
}

start().catch((e) => {
  const root = document.getElementById('app');
  clear(root).appendChild(h('main', { class: 'screen full', dataset: { screen: 'error' } },
    h('h1', { text: '앱을 여는 중 문제가 생겼어요' }),
    h('p', { text: '새로고침해 보세요. 계속되면 설정의 백업을 먼저 내보내 주세요.' }),
    h('p', { class: 'muted small', text: String(e && e.message ? e.message : e) })));
});
