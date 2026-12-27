import { expect, test, type Request, type Route } from '@playwright/test';
import { REAL_TIME } from '../playwright.config.ts';
import { scene, type Placement } from '../src/garden';
import { above, BY_THE_FEET, BY_THE_HEAD, docked, drawOrder, ground, manImg, objectAt, spots } from './garden.ts';
import { gardenUrl, seed, stopClock, store } from './page.ts';

const ARRIVES_WITHIN_MS = 5000;
const REDRESSED_WITHIN_MS = 500;

const poses: { where: string; time: string; placement: Placement; want: string; press?: number }[] = [
  { where: 'standing', time: 'day', placement: ground(spots.open), want: 'man-idleSweater.', press: BY_THE_FEET },
  { where: 'on the left bench', time: 'day', placement: docked('benchLeft'), want: 'man-sitSweater.', press: BY_THE_HEAD },
  { where: 'on the right bench', time: 'day', placement: docked('benchRight'), want: 'man-sitSweater.', press: BY_THE_HEAD },
  { where: 'in the tent', time: 'night', placement: docked('tent'), want: 'man-sleep.' },
];
for (const { where, time, placement, want, press } of poses) {
  test(`in rain the man ${where} shows ${want}`, async ({ page }) => {
    await seed(page, { time, weather: 'rain' }, { about: placement });
    expect(await manImg(page), `in rain the man ${where} shows ${want}`).toContain(want);
    if (press !== undefined) expect(await objectAt(page, await above(page, 'about', press)), `a pointer ${press} px above his foot lands on him in ${want}`).toBe('about');
    if (placement.kind === 'docked' && scene.features[placement.feature].axis) {
      const order = await drawOrder(page, placement.feature);
      expect(order.covered.length > 0 && order.covered.every((s) => s.z < order.man), `in ${want} he draws over every slice of the ${placement.feature} he covers (${JSON.stringify(order)})`).toBe(true);
    }
  });
}

test('rain reaches the open page within 5 s, and his sweater is on 500 ms of page time later', { tag: REAL_TIME }, async ({ page }) => {
  const held = new Map<Request, Route>();
  await stopClock(page);
  await page.route('**/api.open-meteo.com/**', (route) => void held.set(route.request(), route));
  await page.goto(gardenUrl({ time: 'day' }));
  await store(page, 'about', ground(spots.open));
  const asked = page.waitForRequest((r) => r.url().includes('api.open-meteo.com'));
  await page.goto(gardenUrl({ time: 'day' }));
  const forecast = held.get(await asked)!;
  const weather = () => page.locator('[data-garden]').getAttribute('data-weather');
  const before = { img: await manImg(page), weather: await weather() };
  expect(before, 'he stands in his t-shirt while the forecast is held').toEqual({ img: expect.stringContaining('man-idle.'), weather: 'clear' });
  const rain = { current: { weather_code: 63, cloud_cover: 90, precipitation: 2, wind_speed_10m: 10, temperature_2m: 8 }, daily: { sunrise: ['2026-12-09T07:00'], sunset: ['2026-12-09T17:00'] } };
  await forecast.fulfill({ json: rain, headers: { 'access-control-allow-origin': '*' } });
  await expect(page.locator('[data-garden]'), 'the rain forecast reaches the page within 5 s').toHaveAttribute('data-weather', 'rain', { timeout: ARRIVES_WITHIN_MS });
  await page.clock.runFor(REDRESSED_WITHIN_MS);
  expect(await manImg(page), 'rain arriving while the page is open puts his sweater on within 500 ms of page time').toContain('man-idleSweater.');
});
