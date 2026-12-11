import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeForecast, deriveEnvironment, parseOverride, watchEnvironment, wmo, type Environment, type Observation } from './environment';

const athens = { label: 'Athens, Greece', lat: 37.98, lon: 23.73, timeZone: 'Europe/Athens' };
// 2026-10-31 is EET (UTC+2) in Athens. Sunrise 06:49, sunset 17:27 local.
const at = (hhmm: string) => Date.parse(`2026-10-31T${hhmm}:00+02:00`);
const obs = (o: Partial<Observation> = {}): Observation => ({
  fetchedAt: at('12:00'),
  code: 0,
  cloud: 0,
  precipitation: 0,
  windKmh: 5,
  temperature: 18,
  sunrise: 6 * 60 + 49,
  sunset: 17 * 60 + 27,
  ...o,
});

describe('wmo', () => {
  it.each([
    [0, 'clear'],
    [1, 'clear'],
    [2, 'cloud'],
    [3, 'cloud'],
    [45, 'fog'],
    [48, 'fog'],
    [51, 'rain'],
    [57, 'rain'],
    [61, 'rain'],
    [65, 'rain'],
    [67, 'rain'],
    [71, 'snow'],
    [77, 'snow'],
    [80, 'rain'],
    [82, 'rain'],
    [85, 'snow'],
    [86, 'snow'],
    [95, 'storm'],
    [99, 'storm'],
  ])('code %i is %s', (code, weather) => {
    expect(wmo(code).weather).toBe(weather);
  });

  it('heavier codes are more intense within a family', () => {
    expect(wmo(65).intensity).toBeGreaterThan(wmo(61).intensity);
    expect(wmo(75).intensity).toBeGreaterThan(wmo(71).intensity);
    expect(wmo(82).intensity).toBeGreaterThan(wmo(80).intensity);
  });
});

describe('deriveEnvironment', () => {
  it.each([
    ['03:00', 'night'],
    ['06:30', 'dawn'],
    ['07:20', 'dawn'],
    ['12:00', 'day'],
    ['17:00', 'dusk'],
    ['17:55', 'dusk'],
    ['20:00', 'night'],
  ])('at %s Athens time it is %s', (hhmm, phase) => {
    const e = deriveEnvironment(obs({ fetchedAt: at(hhmm) }), athens, at(hhmm));
    expect(e.phase).toBe(phase);
    expect(e.clock).toBe(hhmm);
  });

  it('reads the clock in the owner timezone, not the visitor one', () => {
    const noonInAthens = at('12:00');
    expect(deriveEnvironment(obs(), athens, noonInAthens).clock).toBe('12:00');
    expect(deriveEnvironment(obs(), { ...athens, timeZone: 'America/Toronto' }, noonInAthens).clock).toBe('06:00');
  });

  it('darkens smoothly through dusk', () => {
    const d = (hhmm: string) => deriveEnvironment(obs(), athens, at(hhmm)).light.darkness;
    expect(d('12:00')).toBe(0);
    expect(d('17:00')).toBeGreaterThan(0);
    expect(d('17:50')).toBeGreaterThan(d('17:00'));
    expect(d('22:00')).toBeGreaterThan(d('17:50'));
  });

  it('labels the source by observation age', () => {
    const now = at('12:00');
    expect(deriveEnvironment(obs({ fetchedAt: now - 5 * 60_000 }), athens, now).source).toBe('live');
    expect(deriveEnvironment(obs({ fetchedAt: now - 2 * 3_600_000 }), athens, now).source).toBe('stale');
    expect(deriveEnvironment(obs({ fetchedAt: now - 8 * 3_600_000 }), athens, now).source).toBe('fallback');
    expect(deriveEnvironment(undefined, athens, now).source).toBe('fallback');
  });

  it('drops weather from an observation older than 6 h but keeps its sun times', () => {
    const now = at('17:10');
    const old = obs({ fetchedAt: now - 8 * 3_600_000, code: 65 });
    const e = deriveEnvironment(old, athens, now);
    expect(e.weather).toBe('clear');
    expect(e.phase).toBe('dusk');
  });

  it('turns rain into wet ground and rain particles; storms add lightning', () => {
    const rainy = deriveEnvironment(obs({ code: 63 }), athens, at('12:00'));
    expect(rainy).toMatchObject({ weather: 'rain', wet: true, lightning: false, particles: { kind: 'rain' } });
    expect(deriveEnvironment(obs({ code: 95 }), athens, at('12:00'))).toMatchObject({ weather: 'storm', lightning: true, particles: { kind: 'rain' } });
    expect(deriveEnvironment(obs({ code: 73 }), athens, at('12:00')).particles.kind).toBe('snow');
  });

  it('a clear dry day is dry with no particles', () => {
    expect(deriveEnvironment(obs(), athens, at('12:00'))).toMatchObject({ wet: false, weather: 'clear', particles: { kind: 'none' } });
  });

  it('recent precipitation keeps the ground wet after the rain stops', () => {
    expect(deriveEnvironment(obs({ code: 3, precipitation: 0.6 }), athens, at('12:00')).wet).toBe(true);
  });

  it('warm clear nights have fireflies; windy days have leaves', () => {
    expect(deriveEnvironment(obs(), athens, at('23:00')).particles.kind).toBe('fireflies');
    expect(deriveEnvironment(obs({ windKmh: 40 }), athens, at('12:00')).particles.kind).toBe('leaves');
  });

  it('works with no observation at all', () => {
    const e: Environment = deriveEnvironment(undefined, athens, at('12:00'));
    expect(e).toMatchObject({ phase: 'day', weather: 'clear', wet: false, source: 'fallback' });
  });

  it('applies a debug override over the real reading', () => {
    const e = deriveEnvironment(obs({ code: 0 }), athens, at('12:00'), { time: 'night', weather: 'storm' });
    expect(e).toMatchObject({ phase: 'night', weather: 'storm', lightning: true, wet: true, source: 'debug' });
    expect(deriveEnvironment(obs(), athens, at('12:00'), { time: 6 * 60 + 49 }).phase).toBe('dawn');
    expect(deriveEnvironment(obs(), athens, at('12:00'), { time: 21 * 60 + 5 }).clock).toBe('21:05');
  });
});

describe('parseOverride', () => {
  it('reads phases, clock times and weather from the query string', () => {
    expect(parseOverride('?time=dusk&weather=fog')).toEqual({ time: 'dusk', weather: 'fog' });
    expect(parseOverride('?time=07:30')).toEqual({ time: 450, weather: undefined });
    expect(parseOverride('?time=9:05')).toEqual({ time: 545, weather: undefined });
  });

  it('ignores values outside the vocabulary', () => {
    expect(parseOverride('?time=25:00&weather=hail')).toEqual({ time: undefined, weather: undefined });
    expect(parseOverride('')).toEqual({ time: undefined, weather: undefined });
  });
});

// A real response from api.open-meteo.com, 2026-10-31.
const sample = {
  latitude: 37.960266,
  longitude: 23.727842,
  utc_offset_seconds: 7200,
  timezone: 'Europe/Athens',
  current: { time: '2026-10-31T16:45', interval: 900, weather_code: 3, cloud_cover: 100, precipitation: 0.0, wind_speed_10m: 6.5, temperature_2m: 18.0 },
  daily: { time: ['2026-10-31'], sunrise: ['2026-10-31T06:49'], sunset: ['2026-10-31T17:27'] },
};

describe('decodeForecast', () => {
  it('decodes an Open-Meteo response', () => {
    expect(decodeForecast(sample, 1)).toEqual({
      fetchedAt: 1,
      code: 3,
      cloud: 1,
      precipitation: 0,
      windKmh: 6.5,
      temperature: 18,
      sunrise: 409,
      sunset: 1047,
    });
  });

  it.each([null, 'oops', {}, { current: {} }, { ...sample, daily: {} }, { ...sample, current: { weather_code: 'x' } }])('rejects malformed body %#', (body) => {
    expect(decodeForecast(body, 1)).toBeUndefined();
  });
});

describe('watchEnvironment', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function stubBrowser(search: string, cached?: Observation) {
    const data = new Map<string, string>(cached ? [['garden:env:v1', JSON.stringify({ obs: cached })]] : []);
    vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
    vi.stubGlobal('location', { search });
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
    return data;
  }

  it('emits the cached reading synchronously, then the live one, and caches it', async () => {
    vi.useFakeTimers({ now: at('16:50') });
    const data = stubBrowser('', obs({ fetchedAt: at('13:00'), code: 61 }));
    const fetch = vi.fn(async (_url: string) => ({ ok: true, json: async () => sample }));
    vi.stubGlobal('fetch', fetch);
    const seen: Environment[] = [];
    const stop = watchEnvironment((e) => seen.push(e), athens);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ source: 'stale', weather: 'rain' });
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[1]).toMatchObject({ source: 'live', weather: 'cloud' });
    expect(JSON.parse(data.get('garden:env:v1')!).obs.code).toBe(3);
    expect(fetch.mock.calls[0]![0]).toContain('timezone=Europe%2FAthens');
    stop();
  });

  it('gives up on a slow forecast after 3 s and keeps the fallback', async () => {
    vi.useFakeTimers({ now: at('12:00') });
    stubBrowser('');
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted')))));
    const seen: Environment[] = [];
    const stop = watchEnvironment((e) => seen.push(e), athens);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.source).toBe('fallback');
    stop();
  });

  it('honours the debug override from the URL', () => {
    vi.useFakeTimers({ now: at('12:00') });
    stubBrowser('?time=night&weather=snow', obs({ fetchedAt: at('11:55') }));
    vi.stubGlobal('fetch', vi.fn());
    const seen: Environment[] = [];
    watchEnvironment((e) => seen.push(e), athens)();
    expect(seen[0]).toMatchObject({ phase: 'night', weather: 'snow', source: 'debug' });
  });
});
