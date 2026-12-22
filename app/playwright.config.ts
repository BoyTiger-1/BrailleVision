import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e', workers: 1, timeout: 90_000, reporter: 'list',
  use: { baseURL: 'http://localhost:5110/', viewport: { width: 1280, height: 800 }, launchOptions: { executablePath: process.env.CHROMIUM, args: ['--enable-webgl', '--ignore-gpu-blocklist'] } },
  webServer: { command: 'npm run preview', url: 'http://localhost:5110/', reuseExistingServer: true },
});
