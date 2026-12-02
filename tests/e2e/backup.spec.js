import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { onboard } from './helpers.js';

const dbDump = (page) => page.evaluate(async () => {
  const db = await new Promise((r) => { const q = indexedDB.open('aft-trainer'); q.onsuccess = () => r(q.result); });
  const all = async (s) => new Promise((r) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result); });
  return { profile: await all('profile'), bodyLogs: await all('bodyLogs'), exerciseStates: await all('exerciseStates') };
});

test('E-05 백업 내보내기 → 새 폰(새 브라우저)에서 첫 설정의 불러오기 → 기록 일치 (.txt로 바뀐 파일도)', async ({ page, browser }, info) => {
  await onboard(page);
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByRole('button', { name: '백업 내보내기·불러오기' }).click();
  await expect(page.getByText(/나에게만 보내세요/)).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '백업 파일 저장' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^aft-trainer-backup-\d{8}\.json$/);
  const path = info.outputPath('backup(1).txt');
  await download.saveAs(path);
  await expect(page.getByText(/마지막 백업: /)).toBeVisible();
  const before = await dbDump(page);

  const phone2 = await browser.newContext({ ...info.project.use, baseURL: 'http://localhost:4173/AFTTrainer/' });
  const p2 = await phone2.newPage();
  await p2.goto('./');
  await p2.getByRole('button', { name: '백업에서 불러오기' }).click();
  await p2.locator('input[type=file]').setInputFiles(path);
  await expect(p2.locator('[data-preview]')).toContainText('세션 0개');
  await p2.getByRole('button', { name: '이 파일로 바꾸기' }).click();
  await p2.locator('[data-role="ok"]').click();
  await expect(p2.locator('[data-screen="home"]')).toBeVisible();
  await expect(p2.getByText(/입대까지 D-\d+/)).toBeVisible();
  const after = await dbDump(p2);
  expect(after).toEqual(before);
  await phone2.close();
});

test('E-06 손상된 백업 → 이유 문구, 데이터 그대로', async ({ page }, info) => {
  await onboard(page);
  const before = await dbDump(page);
  const bad = info.outputPath('broken.json');
  writeFileSync(bad, '{"app":"aft-trainer","schemaVersion":1,"data":{');
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByRole('button', { name: '백업 내보내기·불러오기' }).click();
  await page.locator('input[type=file]').setInputFiles(bad);
  await expect(page.getByText(/손상됐거나 다른 파일/)).toBeVisible();
  await expect(page.getByRole('button', { name: '이 파일로 바꾸기' })).toHaveCount(0);
  const other = info.outputPath('other.json');
  writeFileSync(other, JSON.stringify({ app: 'someone-else', data: {} }));
  await page.locator('input[type=file]').setInputFiles(other);
  await expect(page.getByText('이 앱의 백업 파일이 아니에요')).toBeVisible();
  expect(await dbDump(page)).toEqual(before);
  expect(readFileSync(bad, 'utf8').length).toBeGreaterThan(0);
});

test('도움말: 폰 바꿀 때 4단계', async ({ page }) => {
  await onboard(page);
  await page.getByRole('button', { name: '설정' }).click();
  await page.getByRole('button', { name: '폰 바꿀 때 (도움말)' }).click();
  await expect(page.locator('[data-screen="help"] ol li')).toHaveCount(4);
});
