import { expect, test, type Request, type Route } from '@playwright/test';
import type { Placement } from '../src/garden';
import { docked, ground, manImg, spots } from './garden.ts';
import { gardenUrl, seed, settled, store } from './page.ts';

// He dresses for the weather: a sweater picture of each pose when it turns, but the tent shows only his boots.
const poses: [string, string, Placement | null, string][] = [
  ['standing', 'day', ground(spots.open), 'idle'],
  ['on the left bench', 'day', docked('benchLeft'), 'sit'],
  ['on the right bench', 'day', docked('benchRight'), 'sit'],
  ['in the hammock', 'day', docked('hammock'), 'nap'],
  ['at the fire', 'night', docked('bonfire'), 'warm'],
  ['in the tent', 'night', null, 'sleep'],
];
for (const weather of ['clear', 'rain']) {
  for (const [where, time, placement, clip] of poses) {
    const want = `man-${clip}${weather === 'rain' && clip !== 'sleep' ? 'Sweater' : ''}.png`;
    test(`in ${weather} weather the man ${where} shows ${want}`, async ({ page }) => {
      await seed(page, { time, weather }, { about: placement });
      expect(await manImg(page), `in ${weather} weather the man ${where} shows ${want}`).toContain(want);
    });
  }
}

// Only ?weather= forces the weather, and the page reads it once on load, so the change comes the live way: Open-Meteo's
// answer, held back and then sent as rain.
test('rain arriving while the page is open puts his sweater on', async ({ page }) => {
  const held = new Map<Request, Route>();
  await page.route('**/api.open-meteo.com/**', (route) => void held.set(route.request(), route));
  await page.goto(gardenUrl({ time: 'day' }));
  await store(page, 'about', ground(spots.open));
  const asked = page.waitForRequest((r) => r.url().includes('api.open-meteo.com'));
  await page.goto(gardenUrl({ time: 'day' }));
  await settled(page);
  const forecast = held.get(await asked)!;
  const weather = () => page.locator('[data-garden]').getAttribute('data-weather');
  const before = { img: await manImg(page), weather: await weather() };
  expect(before, 'he stands in his t-shirt while the forecast is held').toEqual({ img: expect.stringContaining('man-idle.png'), weather: 'clear' });
  const rain = { current: { weather_code: 63, cloud_cover: 90, precipitation: 2, wind_speed_10m: 10, temperature_2m: 8 }, daily: { sunrise: ['2026-12-09T07:00'], sunset: ['2026-12-09T17:00'] } };
  await forecast.fulfill({ json: rain, headers: { 'access-control-allow-origin': '*' } });
  await expect.poll(async () => ({ img: await manImg(page), weather: await weather() }), { message: 'rain arriving while the page is open puts his sweater on' }).toEqual({
    img: expect.stringContaining('man-idleSweater.png'),
    weather: 'rain',
  });
});
