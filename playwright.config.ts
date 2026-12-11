import { defineConfig, type LaunchOptions } from '@playwright/test';

// The installed Chrome, or the browser binary CHROME names.
export const browser: LaunchOptions = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };

export default defineConfig({
  testDir: 'verify',
  globalSetup: './verify/serve.ts',
  fullyParallel: true,
  reporter: 'list',
  use: { launchOptions: browser, viewport: { width: 1920, height: 1080 } },
});
