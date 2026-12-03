// 서비스 워커: 앱 파일 전체를 캐시하고 같은 출처 요청은 캐시 우선으로 답한다 (설계 10).
// 새 버전은 앱이 'skipWaiting' 메시지를 보낼 때만 적용한다 (운동 중에는 바꾸지 않음, E-10).
/* eslint-env serviceworker */
// STAMP-BEGIN (npm run stamp가 쓴다. 직접 고치지 않는다)
const VERSION = '6cc376dac6d0';
const FILES = [
 "./",
 "./index.html",
 "./manifest.webmanifest",
 "./src/anim/figure.js",
 "./src/anim/pose.js",
 "./src/core/aft.js",
 "./src/core/backup.js",
 "./src/core/checkin.js",
 "./src/core/dates.js",
 "./src/core/gaps.js",
 "./src/core/locks.js",
 "./src/core/phases.js",
 "./src/core/planner.js",
 "./src/core/profile.js",
 "./src/core/progression.js",
 "./src/core/records.js",
 "./src/core/running.js",
 "./src/core/substitutes.js",
 "./src/core/timer.js",
 "./src/core/units.js",
 "./src/data/aft-scoring.json",
 "./src/data/equipment.json",
 "./src/data/exercises.json",
 "./src/data/poses.json",
 "./src/data/programs.json",
 "./src/data/skeleton.json",
 "./src/store/db.js",
 "./src/store/migrations.js",
 "./src/store/schema.js",
 "./src/ui/alerts.js",
 "./src/ui/app.js",
 "./src/ui/chart.js",
 "./src/ui/components.js",
 "./src/ui/defaults.js",
 "./src/ui/history.js",
 "./src/ui/hometext.js",
 "./src/ui/loaddata.js",
 "./src/ui/router.js",
 "./src/ui/screens/backup.js",
 "./src/ui/screens/bodylog.js",
 "./src/ui/screens/checkin.js",
 "./src/ui/screens/formcheck.js",
 "./src/ui/screens/help.js",
 "./src/ui/screens/home.js",
 "./src/ui/screens/mockaft.js",
 "./src/ui/screens/onboarding.js",
 "./src/ui/screens/records.js",
 "./src/ui/screens/running.js",
 "./src/ui/screens/session.js",
 "./src/ui/screens/settings.js",
 "./src/ui/screens/summary.js",
 "./src/ui/theme.css",
 "./src/ui/time.js",
 "./src/ui/wakelock.js",
 "./src/ui/workout.js",
 "./src/version.js",
 "./icons/icon-192.png",
 "./icons/icon-512.png",
 "./icons/icon-maskable-512.png",
 "./sounds/beep-1.wav",
 "./sounds/beep-2.wav",
 "./sounds/beep-3.wav"
];
// STAMP-END
const CACHE = `aft-${VERSION}`;

self.addEventListener('install', (event) => {
  // HTTP 캐시(GitHub Pages는 10분)를 건너뛰어 새 버전 파일을 확실히 받는다
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('aft-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
  if (event.data === 'version' && event.source) event.source.postMessage({ type: 'version', version: VERSION });
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true })).then((hit) => hit || fetch(req)),
  );
});

// 시스템 알림(휴식 끝 등)을 누르면 열려 있는 앱으로 돌아가거나 새로 연다
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});
