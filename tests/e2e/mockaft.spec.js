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

test('F-2 말이 안 되는 시간은 이유와 함께 거부, 2마일에 19만 쓰면 19:00', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '모의 AFT' }).click();
  await page.getByRole('button', { name: '기록 입력' }).click();
  await page.getByLabel('2마일 달리기').fill('5');
  await page.getByLabel('플랭크').fill('9:00');
  await page.getByRole('button', { name: '점수 보기' }).click();
  await expect(page.getByText('2마일은 10:00~40:00 사이로 적어 주세요')).toBeVisible();
  await expect(page.getByText('플랭크는 0:10~5:00 사이로 적어 주세요')).toBeVisible();
  await expect(page.locator('[data-mock-result]')).toHaveCount(0);
  await page.getByLabel('2마일 달리기').fill('19');
  await page.getByLabel('플랭크').fill('');
  await page.getByRole('button', { name: '점수 보기' }).click();
  await expect(page.locator('[data-mock-result] [data-ev="2MR"]')).toContainText('19:00');
});

test('F-3 계획된 모의 AFT에서 데드리프트가 잠겨 있으면 횟수만 재고 점수·불통과를 만들지 않는다', async ({ page }) => {
  await onboard(page);
  // P2(기초 12주 뒤)이고 시작 후 28일이 지난 상태로 프로필을 바꾼다
  await page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
    const p = await new Promise((r) => { const q = db.transaction('profile').objectStore('profile').get('me'); q.onsuccess = () => r(q.result); });
    const d = new Date(); d.setDate(d.getDate() - 100);
    p.startDate = d.toISOString().slice(0, 10);
    const done = { schemaVersion: 1, id: 'x1', date: new Date(Date.now() - 86400000).toISOString().slice(0, 10), phase: 'P2', place: 'g1', mode: 'gym', slotId: 'P2-UA', items: [], startedAt: 1, completedAt: 2 };
    await new Promise((r) => { const t = db.transaction(['profile', 'sessions'], 'readwrite'); t.objectStore('profile').put(p); t.objectStore('sessions').put(done); t.oncomplete = r; });
  });
  await page.reload();
  await page.getByRole('button', { name: '오늘 운동 시작' }).click();
  await page.locator('[data-field="minutes"]').getByRole('button', { name: '90분' }).click();
  await page.getByRole('button', { name: '오늘 루틴 만들기' }).click();
  await page.getByRole('button', { name: '모의 AFT 하기' }).click();
  await expect(page.locator('[data-screen="mock"]')).toBeVisible();
  await expect(page.getByLabel(EVENT_LIGHT)).toBeVisible();
  await page.getByLabel(EVENT_LIGHT).fill('8');
  await page.getByLabel('핸드릴리즈 푸쉬업').fill('30');
  await page.getByLabel('스프린트·드래그·캐리').fill('2:10');
  await page.getByLabel('플랭크').fill('2:00');
  await page.getByLabel('2마일 달리기').fill('18:20');
  await page.getByRole('button', { name: '점수 보기' }).click();
  const res = page.locator('[data-mock-result]');
  await expect(res.locator('[data-ev="MDL"]')).toContainText('측정 안 함');
  await expect(res).not.toContainText('통과 못함');
});
const EVENT_LIGHT = '백익스텐션 가벼운 측정 (회)'; // 기본 기구에 백익스텐션이 있다 (결정 56)
