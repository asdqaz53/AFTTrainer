import { test, expect } from '@playwright/test';
import { onboard } from './helpers.js';

async function seed(page) {
  await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    const mk = (id, date, kg, place) => ({ schemaVersion: 1, id, date, phase: 'P1', place, mode: 'gym', slotId: 'P1-A', items: [{ exerciseId: 'leg_press', kind: 'strength', sets: [1, 2, 3].map(() => ({ targetReps: 10, targetKg: kg, done: true })), feedback: 'ok', skipped: null }], startedAt: 1, completedAt: 2 });
    const sessions = [mk('a', '2026-11-20', 40, 'g1'), mk('b', '2026-11-24', 45, 'gone'), mk('c', '2026-11-27', 50, 'g1')];
    await new Promise((r) => { const t = db.transaction('sessions', 'readwrite'); for (const s of sessions) t.objectStore('sessions').put(s); t.oncomplete = r; });
  });
}

test('기록 화면: 최고 기록 목록, 그래프, 삭제된 헬스장 표시, 달력', async ({ page }) => {
  await onboard(page);
  await seed(page);
  await page.getByRole('button', { name: '기록', exact: true }).click();
  await expect(page.locator('[data-screen="records"]')).toBeVisible();
  await expect(page.locator('[data-pr-list]')).toContainText('레그프레스 50 kg');
  await expect(page.locator('[data-chart] svg polyline')).toHaveCount(1);
  await expect(page.getByText('삭제된 헬스장')).toBeVisible();
  await expect(page.locator('[data-cal-day].on')).not.toHaveCount(0);
});
