import { defineConfig, devices } from '@playwright/test';

const port = 4319;
/** The production build, served under the same sub-path as GitHub Pages. */
export const BASE = `http://localhost:${port}/imessageinator/`;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results/run',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  workers: process.env.CI ? 2 : 4,
  timeout: 120_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: BASE, trace: 'retain-on-failure' },
  webServer: { command: `npm run build && npx vite preview --port ${port} --strictPort`, url: BASE, reuseExistingServer: false, timeout: 60_000 },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /smoke/ },
    { name: 'smoke-chromium', use: { ...devices['Desktop Chrome'] }, testMatch: /smoke/ },
    { name: 'smoke-firefox', use: { ...devices['Desktop Firefox'] }, testMatch: /smoke/ },
    { name: 'smoke-webkit', use: { ...devices['Desktop Safari'] }, testMatch: /smoke/ },
    { name: 'smoke-iphone', use: { ...devices['iPhone 15'] }, testMatch: /smoke/ },
    { name: 'smoke-android', use: { ...devices['Pixel 7'] }, testMatch: /smoke/ },
  ],
});
