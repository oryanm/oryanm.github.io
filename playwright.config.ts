import { defineConfig, type LaunchOptions } from '@playwright/test';

export const browser: LaunchOptions = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };

export const REAL_TIME = '@real-time';
// Tests that hold the page to a budget of real time run one at a time, and on CI after the rest, so no other test slows
// them. Playwright runs a dependency in full whatever the filter, so the dependency is set on CI alone. Without it one
// spec file can run by itself, and the timed tests run beside the rest.
const realTime = new RegExp(REAL_TIME);

export default defineConfig({
  testDir: 'verify',
  globalSetup: './verify/serve.ts',
  fullyParallel: true,
  forbidOnly: true,
  workers: process.env.CI ? 2 : '25%',
  timeout: 30_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: { launchOptions: browser, viewport: { width: 1920, height: 1080 } },
  projects: [
    { name: 'parallel', grepInvert: realTime },
    { name: 'timed', grep: realTime, dependencies: process.env.CI ? ['parallel'] : [], workers: 1 },
  ],
});
