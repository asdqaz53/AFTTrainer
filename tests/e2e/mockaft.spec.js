import { test, expect } from '@playwright/test';
import { onboard } from './helpers.js';

test('E-09 모의 AFT 기록 입력 → 종목 점수·총점·통과, kg → lbs 표시', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '모의 AFT' }).click();
  await expect(page.locator('[data-screen="mock"]')).toBeVisible();
  await page.getByRole('button', { name: '기록 입력' }).click();
  await page.getByLabel('데드리프트 (3회 최대)').fill('68');
  await expect(page.getByText('= 149 lbs')).toBeVisible();
  await page.getByLabel('핸드릴리즈 푸쉬업').fill('20');
  await page.getByLabel('스프린트·드래그·캐리').fill('2:28');
  await page.getByLabel('플랭크').fill('1:30');
  await page.getByLabel('2마일 달리기').fill('19:57');
  await page.getByRole('button', { name: '점수 보기' }).click();
  const res = page.locator('[data-mock-result]');
  await expect(res.locator('[data-ev="MDL"]')).toContainText('50점');
  await expect(res.locator('[data-ev="SDC"]')).toContainText('60점');
  await expect(res.locator('[data-ev="PLK"]')).toContainText('60점');
  await expect(res.locator('[data-ev="2MR"]')).toContainText('60점');
  await expect(res).toContainText('일반 300점: 통과 못함');
  await expect(res).toContainText('전투 350점: 통과 못함');
  await expect(page.getByText('점수표 미확인')).toHaveCount(0);
  await expect(page.getByText(/2025-06-01/)).toBeVisible();
});

test('E-09b 잘못된 시간 형식은 거부', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '모의 AFT' }).click();
  await page.getByRole('button', { name: '기록 입력' }).click();
  await page.getByLabel('플랭크').fill('1:75');
  await page.getByRole('button', { name: '점수 보기' }).click();
  await expect(page.getByText('분:초 형식으로 적어 주세요')).toBeVisible();
});
