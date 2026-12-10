import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:8772/a-sa-place/', trace: 'retain-on-failure' },
  webServer: {
    // The browser tests always use the public sample content, built into .e2e/ (never the deploy folder).
    command: 'CONTENT=sample node scripts/build.js --out .e2e/a-sa-place && mkdir -p .e2e/icons && (cp ../extracredit/public/icons/badge.png .e2e/icons/ || true) && python3 -m http.server 8772 --bind 127.0.0.1 --directory .e2e',
    url: 'http://127.0.0.1:8772/a-sa-place/',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'mobile-safari', use: { ...devices['iPhone 14'] } },
  ],
});
