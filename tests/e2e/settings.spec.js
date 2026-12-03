import { test, expect } from '@playwright/test';
import { onboard, noSmallButtons } from './helpers.js';

test('E-24 설정에서 헬스장 추가·기구 체크 → 목록에 나타남, 삭제는 확인 창', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '설정' }).click();
  await expect(page.locator('[data-screen="settings"]')).toBeVisible();
  await noSmallButtons(page);
  await page.getByRole('button', { name: '헬스장 추가' }).click();
  await page.getByLabel('헬스장 이름').fill('학교 앞');
  await page.locator('[data-gym-editor]').getByRole('button', { name: '덤벨' }).click();
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.locator('[data-gym]', { hasText: '학교 앞' })).toBeVisible();
  await page.locator('[data-gym]', { hasText: '학교 앞' }).getByRole('button', { name: '삭제' }).click();
  await expect(page.getByText('이 헬스장을 지울까요?')).toBeVisible();
  await page.getByRole('button', { name: '취소' }).click();
  await expect(page.locator('[data-gym]', { hasText: '학교 앞' })).toBeVisible();
  await page.locator('[data-gym]', { hasText: '학교 앞' }).getByRole('button', { name: '삭제' }).click();
  await page.locator('[data-role="ok"]').click();
  await expect(page.locator('[data-gym]', { hasText: '학교 앞' })).toHaveCount(0);
});

test('L-12 화면: 자세 확인 체크리스트를 다 체크하면 확인됨', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByRole('button', { name: '바벨 운동 자세 확인' }).click();
  const card = page.locator('[data-lock="trapbar_deadlift"]');
  await expect(card.getByText('운동 4주 + 자세 확인')).toBeVisible();
  const items = card.locator('[data-check]');
  const n = await items.count();
  expect(n).toBeGreaterThanOrEqual(4);
  await expect(card.getByRole('button', { name: '자세 확인 완료' })).toBeDisabled();
  for (let i = 0; i < n; i++) await items.nth(i).click();
  await card.getByRole('button', { name: '자세 확인 완료' }).click();
  await expect(card.getByText(/확인함/)).toBeVisible();
});

test('알림·테마 설정이 저장되고 다시 열어도 유지', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '설정' }).click();
  await page.locator('[data-setting="theme"]').getByRole('button', { name: '밝게' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('[data-setting="vibration"]').getByRole('button', { name: '켬' }).click();
  await expect.poll(() => page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    return new Promise((r) => { const q = db.transaction('settings').objectStore('settings').get('app'); q.onsuccess = () => r(q.result && q.result.vibration); });
  })).toBe(true);
  await page.reload();
  await page.getByRole('button', { name: '설정' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('[data-setting="vibration"]').getByRole('button', { name: '켬' })).toHaveAttribute('aria-pressed', 'true');
});

test('체중 기록: 770은 거부, 77,3은 저장되어 홈에 보임', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '체중·허리 기록' }).click();
  await page.getByLabel('체중').fill('770');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('30~250 사이로 입력해 주세요')).toBeVisible();
  await page.getByLabel('체중').fill('77,3');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.locator('[data-screen="home"]')).toBeVisible();
  await expect(page.getByText(/77\.3 kg/)).toBeVisible();
});

test('이번 주만 바꾸기: 2회로 바꾸면 홈의 주간 목표가 2', async ({ page }) => {
  await onboard(page);
  await expect(page.getByText('이번 주 0/3')).toBeVisible();
  await expect(page.locator('[data-home-week]')).toContainText('홈트 0/2'); // 결정 58
  await page.getByRole('button', { name: '이번 주만 바꾸기' }).click();
  await page.locator('[data-week-override]').getByRole('button', { name: '2회' }).click();
  await expect(page.getByText('이번 주 0/2')).toBeVisible();
});
