import { defineConfig, type LaunchOptions } from '@playwright/test';

export const browser: LaunchOptions = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };

export const REAL_TIME = '@real-time';
// Tests that hold the page to a budget of real time run one at a time, and on CI after the rest, so no other test slows
// them. A dependency runs in full under any filter, so locally they run beside the rest and one spec file runs alone.
const realTime = [new RegExp(REAL_TIME), /clicking the radio without moving it opens its link within 4 s/, /rain reaches the open page within 5 s/];

export default defineConfig({
  testDir: 'verify',
  globalSetup: './verify/serve.ts',
  fullyParallel: true,
  forbidOnly: true,
  workers: '25%',
  timeout: 30_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: { launchOptions: browser, viewport: { width: 1920, height: 1080 } },
  projects: [
    { name: 'parallel', grepInvert: realTime },
    { name: 'timed', grep: realTime, dependencies: process.env.CI ? ['parallel'] : [], workers: 1 },
  ],
});
