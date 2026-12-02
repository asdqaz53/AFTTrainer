import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { onboard, doSets } from './helpers.js';

const SW = fileURLToPath(new URL('../../sw.js', import.meta.url));

// E-10: 새 서비스 워커가 와도 운동 중에는 배너가 없고, 세션이 끝난 뒤 홈에 배너. [적용]을 누르면 새 버전으로 다시 열린다
test.describe('업데이트', () => {
  test.use({ serviceWorkers: 'allow' });
  test('E-10 운동 중에는 업데이트 배너 없음, 끝난 뒤 홈에 배너와 적용', async ({ page }, info) => {
    test.skip(info.project.name !== 'note8', '서버의 sw.js를 잠깐 바꾸므로 한 번만 돈다');
    const original = readFileSync(SW, 'utf8');
    try {
      await onboard(page);
      await page.evaluate(async () => { await navigator.serviceWorker.ready; });
      await page.reload();
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
      await page.getByRole('button', { name: '오늘 운동 시작' }).click();
      await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
      await expect(page.locator('[data-screen="session"]')).toBeVisible();

      writeFileSync(SW, original.replace(/const VERSION = '[^']*';/, "const VERSION = 'e2e-update';"));
      await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
      await page.waitForFunction(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r.waiting; });
      await page.waitForTimeout(300);
      await expect(page.getByText('업데이트가 있어요')).toHaveCount(0);

      await page.getByRole('button', { name: '다 했어요' }).click();
      await page.getByRole('button', { name: '다 했어요' }).click();
      await doSets(page, 1);
      await page.getByRole('button', { name: '그만하기' }).click();
      await page.getByRole('button', { name: '여기서 끝내기' }).click();
      await expect(page.getByText('업데이트가 있어요')).toHaveCount(0);
      await page.getByRole('button', { name: '홈으로' }).click();
      await expect(page.getByText('업데이트가 있어요')).toBeVisible();
      await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: '적용' }).click()]);
      await expect(page.locator('[data-screen="home"]')).toBeVisible();
      const v = await page.evaluate(() => new Promise((res) => {
        navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'version') res(e.data.version); });
        navigator.serviceWorker.controller.postMessage('version');
      }));
      expect(v).toBe('e2e-update');
    } finally {
      writeFileSync(SW, original);
    }
  });
});
