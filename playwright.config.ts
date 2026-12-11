import { defineConfig, type LaunchOptions } from '@playwright/test';

export const browser: LaunchOptions = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };

export default defineConfig({
  testDir: 'verify',
  globalSetup: './verify/serve.ts',
  fullyParallel: true,
  reporter: 'list',
  use: { launchOptions: browser, viewport: { width: 1920, height: 1080 } },
});
