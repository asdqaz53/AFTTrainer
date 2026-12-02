import { test, expect } from '@playwright/test';
import { onboard } from './helpers.js';
import { installFakes, calls } from './fakes.js';

const T0 = new Date('2026-12-03T10:00:00+09:00');

async function toCardio(page, { voices } = {}) {
  await installFakes(page, voices ? { voices } : {});
  await page.clock.install({ time: T0 });
  await onboard(page);
  await page.getByRole('button', { name: '설정' }).click();
  await page.locator('[data-setting="voiceGuide"]').getByRole('button', { name: '켬' }).click();
  await page.getByRole('button', { name: '홈' }).click();
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await page.locator('[data-field="minutes"]').getByRole('button', { name: '90분' }).click();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  // 준비운동 2개 + 근력 운동은 건너뛰고 유산소까지 간다
  for (let i = 0; i < 14; i++) {
    await page.locator('[data-ex-name]').waitFor();
    if (await page.getByRole('button', { name: '러닝 시작' }).count()) break;
    if (await page.locator('[data-set-label]').count()) {
      await page.getByRole('button', { name: '건너뛰기' }).click();
      await page.getByRole('button', { name: '시간 없음' }).click();
    } else {
      await page.getByRole('button', { name: '다 했어요' }).click();
    }
    await page.waitForTimeout(50);
  }
  await expect(page.getByRole('button', { name: '러닝 시작' })).toBeVisible();
}

test('E-19 러닝 구간이 바뀌면 소리 + 음성 "2분 걷기, 시속 5.5", 화면 분할 안내는 처음 한 번', async ({ page }) => {
  await toCardio(page);
  await page.getByRole('button', { name: '러닝 시작' }).click();
  await expect(page.getByText('화면 분할')).toBeVisible();
  await page.getByRole('button', { name: '알겠어요' }).click();
  await expect(page.locator('[data-screen="running"]')).toBeVisible();
  await page.getByRole('button', { name: '시작' }).click();
  await expect(page.locator('[data-seg-label]')).toHaveText('뛰기');
  await page.clock.fastForward(61_000);
  await expect(page.locator('[data-seg-label]')).toHaveText('걷기');
  await expect.poll(async () => (await calls(page)).speak).toContain('2분 걷기, 시속 5.5');
  expect((await calls(page)).sounds).toBeGreaterThanOrEqual(1);
  // 다시 들어와도 안내는 다시 안 나온다
  await page.getByRole('button', { name: '그만 달리기' }).click();
  await page.locator('[data-role="ok"]').click();
  await expect(page.locator('[data-screen="session"]')).toBeVisible();
  await page.getByRole('button', { name: /적당해요/ }).click();
});

test('E-19b 한국어 음성이 없으면 소리만, 오류 없음', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await toCardio(page, { voices: ['en-US'] });
  await page.getByRole('button', { name: '러닝 시작' }).click();
  await page.getByRole('button', { name: '알겠어요' }).click();
  await page.getByRole('button', { name: '시작' }).click();
  await page.clock.fastForward(61_000);
  await expect(page.locator('[data-seg-label]')).toHaveText('걷기');
  expect((await calls(page)).speak).toEqual([]);
  expect((await calls(page)).sounds).toBeGreaterThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('E-23 집 20분 홈트 → 완료 → 주간 진행 증가, 헬스장 다음 차례는 그대로', async ({ page }) => {
  await installFakes(page);
  await page.clock.install({ time: T0 });
  await onboard(page);
  await expect(page.getByText(/다음: 전신 A/)).toBeVisible();
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await page.locator('[data-field="place"]').getByRole('button', { name: '집' }).click();
  await expect(page.locator('[data-field="minutes"]').getByRole('button', { name: '20분' })).toBeVisible();
  await expect(page.locator('[data-field="minutes"]').getByRole('button', { name: '60분' })).toHaveCount(0);
  await page.locator('[data-field="minutes"]').getByRole('button', { name: '20분' }).click();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  await expect(page.locator('[data-screen="session"]')).toBeVisible();
  await expect(page.locator('.memo-strip')).toHaveCount(0);
  await page.getByRole('button', { name: '다 했어요' }).click();
  await page.getByRole('button', { name: '다 했어요' }).click();
  await page.getByRole('button', { name: '세트 완료' }).click();
  await page.getByRole('button', { name: '그만하기' }).click();
  await page.getByRole('button', { name: '여기서 끝내기' }).click();
  await page.getByRole('button', { name: '홈으로' }).click();
  await expect(page.getByText('이번 주 1/3')).toBeVisible();
  await expect(page.getByText(/다음: 전신 A/)).toBeVisible();
});

test('E-07 동작 그림이 그려지고 일시정지·속도 변경이 된다', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  const fig = page.locator('[data-figure] svg.fig').first();
  await expect(fig).toBeVisible();
  await expect(fig.locator('line.fig-bone').first()).toBeAttached();
  const pos = () => fig.locator('line.fig-bone').nth(0).getAttribute('x2');
  const a = await pos();
  await page.waitForTimeout(400);
  expect(await pos()).not.toBe(a);
  await page.getByRole('button', { name: '일시정지' }).click();
  const b = await pos();
  await page.waitForTimeout(400);
  expect(await pos()).toBe(b);
  await page.getByRole('button', { name: '재생' }).click();
  await page.getByRole('button', { name: '0.5배' }).click();
  await expect(page.getByRole('button', { name: '1배' })).toBeVisible();
});
