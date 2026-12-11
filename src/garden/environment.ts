import { site, type Place } from '../site.config';

export type Phase = 'dawn' | 'day' | 'dusk' | 'night';
export type Weather = 'clear' | 'cloud' | 'rain' | 'snow' | 'fog' | 'storm';
export type ParticleKind = 'none' | 'rain' | 'snow' | 'fireflies' | 'leaves';

export type Environment = Readonly<{
  place: Readonly<{ label: string; timeZone: string }>;
  source: 'live' | 'stale' | 'fallback' | 'debug';
  clock: string; // HH:MM at the owner's place
  phase: Phase;
  weather: Weather;
  light: Readonly<{
    darkness: number; // 0 noon .. 1 deep night
    ambient: string; // tint to multiply over the scene
    warmth: number; // 0..1, golden-hour bias
    cloud: number; // 0..1
  }>;
  wet: boolean;
  particles: Readonly<{ kind: ParticleKind; intensity: number; wind: number }>;
  lightning: boolean;
}>;

// One reading at the owner's place, already decoded from Open-Meteo's wire shape.
export type Observation = Readonly<{
  fetchedAt: number; // epoch ms
  code: number; // WMO weather code
  cloud: number; // 0..1
  precipitation: number; // mm
  windKmh: number;
  temperature: number; // °C
  sunrise: number; // minutes after local midnight
  sunset: number;
}>;

// ?time=dawn|day|dusk|night|HH:MM  &weather=clear|cloud|rain|snow|fog|storm
export type Override = Readonly<{ time?: Phase | number; weather?: Weather }>;

const FRESH_MS = 15 * 60_000;
const STALE_MS = 6 * 3_600_000;
const TIMEOUT_MS = 3_000;
const TICK_MS = 60_000;
const RETRY_MS = 5 * 60_000;
const TWILIGHT_MIN = 45;
const CACHE_KEY = 'garden:env:v1';

// Used when nothing better is known: a mild, clear day with a 07:00 sunrise and 19:00 sunset.
const NEUTRAL_SUN = { sunrise: 7 * 60, sunset: 19 * 60 };

const PHASE_LOOK: Record<Phase, { darkness: number; ambient: string; warmth: number }> = {
  dawn: { darkness: 0.35, ambient: '#ffd7b8', warmth: 0.7 },
  day: { darkness: 0, ambient: '#ffffff', warmth: 0.15 },
  dusk: { darkness: 0.45, ambient: '#ffb38a', warmth: 0.85 },
  night: { darkness: 0.85, ambient: '#5b6aa8', warmth: 0 },
};

// WMO 4677 codes as Open-Meteo reports them.
export function wmo(code: number): { weather: Weather; intensity: number } {
  if (code <= 1) return { weather: 'clear', intensity: 0 };
  if (code <= 3) return { weather: 'cloud', intensity: code === 2 ? 0.4 : 0.8 };
  if (code === 45 || code === 48) return { weather: 'fog', intensity: code === 48 ? 0.9 : 0.6 };
  if (code >= 51 && code <= 57) return { weather: 'rain', intensity: [0.2, 0.3, 0.4][Math.floor((code - 51) / 2)] ?? 0.3 };
  if (code >= 61 && code <= 67) return { weather: 'rain', intensity: { 61: 0.4, 63: 0.7, 65: 1, 66: 0.5, 67: 0.9 }[code] ?? 0.6 };
  if (code >= 71 && code <= 77) return { weather: 'snow', intensity: { 71: 0.3, 73: 0.6, 75: 1, 77: 0.2 }[code] ?? 0.5 };
  if (code >= 80 && code <= 82) return { weather: 'rain', intensity: { 80: 0.4, 81: 0.7, 82: 1 }[code] ?? 0.6 };
  if (code === 85 || code === 86) return { weather: 'snow', intensity: code === 86 ? 1 : 0.5 };
  if (code >= 95) return { weather: 'storm', intensity: code === 95 ? 0.8 : 1 };
  return { weather: 'cloud', intensity: 0.5 };
}

const WEATHER_SAMPLE: Record<Weather, number> = { clear: 0, cloud: 3, rain: 63, snow: 73, fog: 45, storm: 95 };

export function deriveEnvironment(obs: Observation | undefined, place: Place, now: number, override: Override = {}): Environment {
  const age = obs ? now - obs.fetchedAt : Infinity;
  const fresh = age <= STALE_MS ? obs : undefined;
  const sun = obs ?? NEUTRAL_SUN;
  const minutes = typeof override.time === 'number' ? override.time : phaseMinutes(override.time, sun) ?? localMinutes(now, place.timeZone);
  const { phase, darkness } = phaseAt(minutes, sun);
  const look = PHASE_LOOK[phase];

  const code = override.weather ? WEATHER_SAMPLE[override.weather] : (fresh?.code ?? 0);
  const { weather, intensity } = wmo(code);
  const cloudCover = override.weather ? (weather === 'clear' ? 0 : 0.9) : (fresh?.cloud ?? 0);
  const cloud = Math.max(cloudCover, weather === 'clear' ? 0 : intensity);
  const wind = override.weather === 'storm' ? 0.8 : Math.min(1, (fresh?.windKmh ?? 0) / 50);
  const precipitating = weather === 'rain' || weather === 'storm' || weather === 'snow';
  const wet = precipitating || (!override.weather && (fresh?.precipitation ?? 0) > 0.1);

  let particles: Environment['particles'] = { kind: 'none', intensity: 0, wind };
  if (weather === 'rain' || weather === 'storm') particles = { kind: 'rain', intensity, wind };
  else if (weather === 'snow') particles = { kind: 'snow', intensity, wind };
  else if (phase === 'night' && weather === 'clear' && (fresh?.temperature ?? 15) > 10) particles = { kind: 'fireflies', intensity: 0.5, wind };
  else if (phase !== 'night' && wind > 0.4) particles = { kind: 'leaves', intensity: wind, wind };

  const debug = override.time !== undefined || override.weather !== undefined;
  return {
    place: { label: place.label, timeZone: place.timeZone },
    source: debug ? 'debug' : age <= FRESH_MS ? 'live' : age <= STALE_MS ? 'stale' : 'fallback',
    clock: `${pad(Math.floor(minutes / 60))}:${pad(Math.floor(minutes % 60))}`,
    phase,
    weather,
    light: { darkness: Math.min(1, darkness + cloud * 0.15), ambient: look.ambient, warmth: look.warmth * (1 - cloud * 0.6), cloud },
    wet,
    particles,
    lightning: weather === 'storm',
  };
}

function phaseAt(min: number, sun: { sunrise: number; sunset: number }): { phase: Phase; darkness: number } {
  const night = PHASE_LOOK.night.darkness;
  const sinceRise = min - sun.sunrise;
  const toSet = sun.sunset - min;
  if (Math.abs(sinceRise) < TWILIGHT_MIN) return { phase: 'dawn', darkness: lerp(night, 0, (sinceRise + TWILIGHT_MIN) / (2 * TWILIGHT_MIN)) };
  if (Math.abs(toSet) < TWILIGHT_MIN) return { phase: 'dusk', darkness: lerp(night, 0, (toSet + TWILIGHT_MIN) / (2 * TWILIGHT_MIN)) };
  if (sinceRise > 0 && toSet > 0) return { phase: 'day', darkness: 0 };
  return { phase: 'night', darkness: night };
}

// A named phase forces a representative minute of the owner's day.
function phaseMinutes(phase: Phase | undefined, sun: { sunrise: number; sunset: number }): number | undefined {
  if (phase === 'dawn') return sun.sunrise;
  if (phase === 'dusk') return sun.sunset;
  if (phase === 'day') return Math.round((sun.sunrise + sun.sunset) / 2);
  if (phase === 'night') return (sun.sunset + 3 * 60) % (24 * 60);
  return undefined;
}

function localMinutes(now: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

export function parseOverride(search: string): Override {
  const q = new URLSearchParams(search);
  const time = q.get('time');
  const weather = q.get('weather');
  const hhmm = time?.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  return {
    time: hhmm ? Number(hhmm[1]) * 60 + Number(hhmm[2]) : isPhase(time) ? time : undefined,
    weather: isWeather(weather) ? weather : undefined,
  };
}

const isPhase = (s: string | null): s is Phase => s !== null && s in PHASE_LOOK;
const isWeather = (s: string | null): s is Weather => s !== null && s in WEATHER_SAMPLE;

// Open-Meteo boundary: its wire shape stops here.
export function forecastUrl(place: Place): string {
  const q = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    current: 'weather_code,cloud_cover,precipitation,wind_speed_10m,temperature_2m',
    daily: 'sunrise,sunset',
    timezone: place.timeZone,
    forecast_days: '1',
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

export function decodeForecast(body: unknown, fetchedAt: number): Observation | undefined {
  const b = body as { current?: Record<string, unknown>; daily?: { sunrise?: unknown[]; sunset?: unknown[] } } | null;
  const c = b?.current;
  const sunrise = clockMinutes(b?.daily?.sunrise?.[0]);
  const sunset = clockMinutes(b?.daily?.sunset?.[0]);
  if (!c || sunrise === undefined || sunset === undefined) return undefined;
  const n = (k: string) => (typeof c[k] === 'number' && Number.isFinite(c[k]) ? (c[k] as number) : undefined);
  const code = n('weather_code');
  if (code === undefined) return undefined;
  return {
    fetchedAt,
    code,
    cloud: (n('cloud_cover') ?? 0) / 100,
    precipitation: n('precipitation') ?? 0,
    windKmh: n('wind_speed_10m') ?? 0,
    temperature: n('temperature_2m') ?? 15,
    sunrise,
    sunset,
  };
}

// "2026-10-31T06:49" in the owner's timezone → 409.
function clockMinutes(s: unknown): number | undefined {
  const m = typeof s === 'string' ? s.match(/T(\d\d):(\d\d)/) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
}

function readCache(): Observation | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as { obs?: unknown } | null;
    const keys: (keyof Observation)[] = ['fetchedAt', 'code', 'cloud', 'precipitation', 'windKmh', 'temperature', 'sunrise', 'sunset'];
    const obs = raw?.obs as Record<string, unknown> | undefined;
    return obs && keys.every((k) => typeof obs[k] === 'number' && Number.isFinite(obs[k])) ? (obs as Observation) : undefined;
  } catch {
    return undefined;
  }
}

function writeCache(obs: Observation): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ obs }));
  } catch {
    // Storage unavailable: the next visit fetches again.
  }
}

// Emits synchronously with the best value known now, again when Open-Meteo answers, and every minute.
export function watchEnvironment(cb: (e: Environment) => void, place: Place = site.place): () => void {
  const override = parseOverride(location.search);
  let obs = readCache();
  let lastAttempt = -Infinity;
  let inflight: AbortController | undefined;

  const emit = () => cb(deriveEnvironment(obs, place, Date.now(), override));

  const refresh = () => {
    const now = Date.now();
    if (inflight || (obs && now - obs.fetchedAt <= FRESH_MS) || now - lastAttempt < RETRY_MS) return;
    lastAttempt = now;
    const ctrl = new AbortController();
    inflight = ctrl;
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    fetch(forecastUrl(place), { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : undefined))
      .then((body) => {
        const next = decodeForecast(body, Date.now());
        if (!next || ctrl.signal.aborted) return;
        obs = next;
        writeCache(next);
        emit();
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer);
        if (inflight === ctrl) inflight = undefined;
      });
  };

  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    emit();
    refresh();
  };

  emit();
  refresh();
  const tick = setInterval(() => {
    emit();
    refresh();
  }, TICK_MS);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pageshow', onVisible);

  return () => {
    clearInterval(tick);
    inflight?.abort();
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pageshow', onVisible);
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));
const pad = (n: number) => String(n).padStart(2, '0');
