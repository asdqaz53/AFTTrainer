import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/AFTTrainer/',
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    colorScheme: 'dark',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node tools/serve.mjs',
    url: 'http://localhost:4173/AFTTrainer/index.html',
    reuseExistingServer: true,
  },
  projects: [
    {
      name: 'note8',
      use: { browserName: 'chromium', viewport: { width: 412, height: 846 }, deviceScaleFactor: 3.5, isMobile: true, hasTouch: true },
    },
    {
      name: 's26ultra',
      use: { browserName: 'chromium', viewport: { width: 412, height: 915 }, deviceScaleFactor: 3.5, isMobile: true, hasTouch: true },
    },
  ],
});
