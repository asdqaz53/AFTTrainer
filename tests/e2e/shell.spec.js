import { test, expect } from '@playwright/test';

// 모든 요청이 하위 경로 /AFTTrainer/ 아래 같은 출처인지 기록한다 (E-13, X-04)
function watchRequests(page) {
  const bad = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol === 'data:' || u.protocol === 'blob:') return;
    if (u.host !== 'localhost:4173' || !u.pathname.startsWith('/AFTTrainer/')) bad.push(r.url());
  });
  return bad;
}

test('E-13 모든 요청이 /AFTTrainer/ 아래 같은 출처', async ({ page }) => {
  const bad = watchRequests(page);
  await page.goto('./');
  await expect(page.locator('[data-screen]')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(bad).toEqual([]);
});

test('E-12 첫 화면: 버튼 높이 56px 이상, 가로 스크롤 없음', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('[data-screen]')).toBeVisible();
  const r = await page.evaluate(() => ({
    small: [...document.querySelectorAll('button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 56).map((b) => b.textContent),
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
  }));
  expect(r.small).toEqual([]);
  expect(r.sw).toBeLessThanOrEqual(r.iw);
});

test('D-07 저장소를 못 열면 안내 화면 (앱이 죽지 않음)', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expect(page.getByText('기록을 저장할 수 없는 상태')).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('오프라인', () => {
  test.use({ serviceWorkers: 'allow' });
  test('E-04 오프라인 새로고침 후에도 앱이 열린다', async ({ page, context }) => {
    await page.goto('./');
    await expect(page.locator('[data-screen]')).toBeVisible();
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await expect(page.locator('[data-screen]')).toBeVisible();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('[data-screen]')).toBeVisible();
    await context.setOffline(false);
  });
});
