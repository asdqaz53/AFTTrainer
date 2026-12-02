// 개발용: 주요 화면 스크린샷 (Note8 크기). npm run serve 후 node tools/screenshot-screens.mjs [screen...]
// 첫 설정을 자동으로 마친 뒤 각 화면으로 가서 docs/screens/<name>.png 로 저장한다.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../docs/screens/', import.meta.url));
mkdirSync(out, { recursive: true });
const want = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 846 }, deviceScaleFactor: 2, locale: 'ko-KR' });
const base = 'http://localhost:4173/AFTTrainer/';
await page.goto(base);
await page.getByRole('button', { name: '시작하기' }).click();
for (let i = 0; i < 5; i++) await page.locator('[data-q]').nth(i).getByRole('button', { name: '아니오' }).click();
await page.getByRole('button', { name: '다음' }).click();
await page.getByLabel('키').fill('175');
await page.getByLabel('출생연도').fill('2007');
await page.getByRole('button', { name: '남성' }).click();
await page.getByLabel('체중').fill('78.4');
await page.getByRole('button', { name: '다음' }).click();
await page.getByRole('button', { name: '2028년' }).click();
await page.getByRole('button', { name: '3월' }).click();
await page.getByRole('button', { name: '다음' }).click();
await page.getByRole('button', { name: '다음' }).click();
await page.getByRole('button', { name: '나중에' }).click();
await page.getByRole('button', { name: '나중에' }).click();
await page.getByRole('button', { name: '동의하고 시작' }).click();
await page.waitForSelector('[data-screen="home"]');
const shots = want.length ? want : ['home', 'settings', 'checkin', 'records', 'mock'];
for (const s of shots) {
  await page.goto(`${base}#/${s}`);
  await page.waitForSelector(`[data-screen="${s}"]`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}${s}.png`, fullPage: false });
}
await browser.close();
console.log('ok');
