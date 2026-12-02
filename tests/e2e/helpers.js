// 화면 테스트 공용 도우미
import { expect } from '@playwright/test';

// 첫 설정을 빠르게 마친다. opts.healthYes면 첫 질문에 예
export async function onboard(page, { healthYes = false, gymLater = true, levelLater = true, days = '3회' } = {}) {
  await page.goto('./');
  await page.getByRole('button', { name: '시작하기' }).click();
  const groups = page.locator('[data-q]');
  await expect(groups).toHaveCount(5);
  for (let i = 0; i < 5; i++) await groups.nth(i).getByRole('button', { name: i === 0 && healthYes ? '예' : '아니오' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  if (healthYes) {
    await expect(page.getByText('진료를 먼저 받아 보세요')).toBeVisible();
    await page.getByRole('button', { name: '확인했어요' }).click();
  }
  await page.getByLabel('키').fill('175');
  await page.getByLabel('출생연도').fill('2007');
  await page.getByRole('button', { name: '남성' }).click();
  await page.getByLabel('체중').fill('78,4');
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('button', { name: '2028년' }).click();
  await page.getByRole('button', { name: '3월' }).click();
  await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('button', { name: days }).click();
  await page.getByRole('button', { name: '다음' }).click();
  if (gymLater) await page.getByRole('button', { name: '나중에' }).click();
  else await page.getByRole('button', { name: '다음' }).click();
  if (levelLater) await page.getByRole('button', { name: '나중에' }).click();
  else await page.getByRole('button', { name: '다음' }).click();
  await page.getByRole('button', { name: '동의하고 시작' }).click();
  await expect(page.locator('[data-screen="home"]')).toBeVisible();
}

export async function noSmallButtons(page) {
  const r = await page.evaluate(() => ({
    small: [...document.querySelectorAll('button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 56).map((b) => b.textContent.trim()),
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
  }));
  expect(r.small, '56px 미만 버튼').toEqual([]);
  expect(r.sw, '가로 스크롤').toBeLessThanOrEqual(r.iw);
}
