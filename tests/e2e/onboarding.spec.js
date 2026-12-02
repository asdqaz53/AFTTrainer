import { test, expect } from '@playwright/test';
import { onboard, noSmallButtons } from './helpers.js';

test('E-01 첫 화면에 백업에서 불러오기, 첫 설정 후 홈에 D-day·단계·시작 버튼', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: '백업에서 불러오기' })).toBeVisible();
  await noSmallButtons(page);
  await onboard(page);
  await expect(page.getByText(/입대까지 D-\d+/)).toBeVisible();
  await expect(page.getByText(/P1 기초 1주차/)).toBeVisible();
  await expect(page.getByRole('button', { name: '오늘 운동 시작' })).toBeVisible();
  await noSmallButtons(page);
});

test('E-14 기구·수준 확인을 나중에로 넘겨도 루틴이 만들어진다', async ({ page }) => {
  await onboard(page, { gymLater: true, levelLater: true });
  await expect(page.getByText(/다음: 전신 A \(약 \d+분\)/)).toBeVisible();
});

test('C-10 화면: 건강 확인에 예가 있으면 진료 권유를 확인해야 다음으로 간다', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '시작하기' }).click();
  const groups = page.locator('[data-q]');
  await groups.nth(0).getByRole('button', { name: '예' }).click();
  for (let i = 1; i < 5; i++) await groups.nth(i).getByRole('button', { name: '아니오' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByText('진료를 먼저 받아 보세요')).toBeVisible();
  await expect(page.getByRole('button', { name: '다음' })).toHaveCount(0);
  await page.getByRole('button', { name: '확인했어요' }).click();
  await expect(page.getByLabel('키')).toBeVisible();
});

test('온보딩 입력 검사: 질문에 다 답해야 다음, 체중 770은 거부', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '시작하기' }).click();
  await expect(page.getByRole('button', { name: '다음' })).toBeDisabled();
  const groups = page.locator('[data-q]');
  for (let i = 0; i < 5; i++) await groups.nth(i).getByRole('button', { name: '아니오' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('키').fill('175');
  await page.getByLabel('출생연도').fill('2007');
  await page.getByRole('button', { name: '남성' }).click();
  await page.getByLabel('체중').fill('770');
  await page.getByRole('button', { name: '다음' }).click();
  await expect(page.getByText('30~250 사이로 입력해 주세요')).toBeVisible();
  await expect(page.getByLabel('키')).toBeVisible();
});

test('수준 확인: 푸쉬업 12개면 무릎 푸쉬업부터', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: '시작하기' }).click();
  const groups = page.locator('[data-q]');
  for (let i = 0; i < 5; i++) await groups.nth(i).getByRole('button', { name: '아니오' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('키').fill('175');
  await page.getByLabel('출생연도').fill('2007');
  await page.getByRole('button', { name: '남성' }).click();
  await page.getByLabel('체중').fill('78');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('button', { name: '미정' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('button', { name: '4회' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('헬스장 이름').fill('본가 헬스장');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByLabel('푸쉬업 (한 번에)').fill('12');
  await page.getByLabel('쉬지 않고 달리기').fill('10');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('button', { name: '동의하고 시작' }).click();
  await expect(page.getByText(/입대까지 D-\d+ \(가정\)/)).toBeVisible();
  const variant = await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    return new Promise((r) => { const q = db.transaction('exerciseStates').objectStore('exerciseStates').get('pushup'); q.onsuccess = () => r(q.result && q.result.variant); });
  });
  expect(variant).toBe('pushup_knee');
});
