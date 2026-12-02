// 디자인 견본 스크린샷 (Note8 크기, 다크·밝은). 실행: npm run serve 를 띄운 뒤 node tools/screenshot-theme.mjs
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

mkdirSync(new URL('../docs/screens/', import.meta.url), { recursive: true });
const browser = await chromium.launch();
for (const theme of ['dark', 'light']) {
  const page = await browser.newPage({ viewport: { width: 412, height: 846 }, deviceScaleFactor: 2 });
  await page.goto(`http://localhost:4173/AFTTrainer/tools/theme-preview.html?theme=${theme}`);
  await page.waitForSelector('body[data-ready="1"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: new URL(`../docs/screens/theme-${theme}.png`, import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), fullPage: false });
  await page.close();
}
await browser.close();
console.log('screenshots written');
