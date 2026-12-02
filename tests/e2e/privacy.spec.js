import { test, expect } from '@playwright/test';
import { onboard } from './helpers.js';
import { installFakes } from './fakes.js';

// X-04: 앱 전체 흐름을 돌리는 동안 같은 출처(/AFTTrainer/) 밖으로 나가는 요청이 0건
test('X-04 첫 설정·운동·모의 AFT·기록·설정·백업 동안 외부 요청 0건', async ({ page }) => {
  const outside = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol === 'data:' || u.protocol === 'blob:') return;
    if (u.host !== 'localhost:4173' || !u.pathname.startsWith('/AFTTrainer/')) outside.push(r.url());
  });
  await installFakes(page);
  await onboard(page);
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  await page.getByRole('button', { name: '다 했어요' }).click();
  await page.getByRole('button', { name: '다 했어요' }).click();
  await page.getByRole('button', { name: '주의점' }).click();
  const yt = page.getByRole('link', { name: /영상으로 더 보기/ });
  await expect(yt).toHaveAttribute('target', '_blank');
  await expect(yt).toHaveAttribute('rel', /noopener/);
  await page.getByRole('button', { name: '세트 완료' }).click();
  await page.getByRole('button', { name: '바로 시작' }).click();
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '여기서 끝내기' }).click();
  await page.getByRole('button', { name: '홈으로' }).click();
  await page.getByRole('button', { name: '모의 AFT' }).click();
  await page.getByRole('button', { name: '기록 입력' }).click();
  await page.getByLabel('핸드릴리즈 푸쉬업').fill('20');
  await page.getByRole('button', { name: '점수 보기' }).click();
  await page.getByRole('button', { name: '기록', exact: true }).click();
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByRole('button', { name: '백업 내보내기·불러오기' }).click();
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '백업 파일 저장' }).click()]);
  expect(d.suggestedFilename()).toMatch(/\.json$/);
  await page.waitForLoadState('networkidle');
  expect(outside).toEqual([]);
});
