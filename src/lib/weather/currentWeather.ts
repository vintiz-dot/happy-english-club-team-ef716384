/**
 * Live Hanoi weather reader and classifier (Open-Meteo, free, no API key).
 * Maps standard WMO weather codes + day/night into atmospheric simulation profiles
 * shared across the sign-in page, AI assistant composer, student home, class boards, and arcade games.
 */

export type WeatherKind =
  | "snow"
  | "storm"
  | "rain"
  | "fog"
  | "cloudy"
  | "clear-day"
  | "clear-night";

export type WeatherOverride = "auto" | WeatherKind | "off";

export interface WeatherSnapshot {
  kind: WeatherKind;
  wmoCode: number;
  tempC: number | null;
  windKmh: number | null;
  isDay: boolean;
  labelEn: string;
  labelVi: string;
  fetchedAt: number;
  source: "live" | "fallback" | "override";
}

export const HANOI_LAT = 21.0285;
export const HANOI_LON = 105.8542;
export const WEATHER_CACHE_KEY = "hec-weather-v1";
export const WEATHER_OVERRIDE_KEY = "hec-weather-override-v1";
export const WEATHER_TTL_MS = 15 * 60 * 1000;

export const OPEN_METEO_URL =
  `https://api.open-meteo.com/v1/forecast?latitude=${HANOI_LAT}&longitude=${HANOI_LON}` +
  `&current=weather_code,temperature_2m,wind_speed_10m,is_day&timezone=Asia%2FHo_Chi_Minh`;

const VALID_KINDS = new Set<string>([
  "snow",
  "storm",
  "rain",
  "fog",
  "cloudy",
  "clear-day",
  "clear-night",
]);

/** Map WMO weather code (0-99) and day/night into one of the seven visual atmosphere kinds. */
export function classifyWmoWeather(code: number, isDay: boolean): WeatherKind {
  const c = Number.isFinite(code) ? Math.round(code) : 0;
  if ([71, 73, 75, 77, 85, 86].includes(c)) return "snow";
  if ([95, 96, 99].includes(c)) return "storm";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(c)) return "rain";
  if ([45, 48].includes(c)) return "fog";
  if ([2, 3].includes(c)) return "cloudy";
  return isDay ? "clear-day" : "clear-night";
}

/** Plain bilingual weather labels (zero emoji). */
export function weatherLabels(kind: WeatherKind, wmoCode?: number): { en: string; vi: string } {
  if (kind === "rain" && (wmoCode === 51 || wmoCode === 53 || wmoCode === 55 || wmoCode === 56 || wmoCode === 57)) {
    return { en: "Light drizzle", vi: "Mưa phùn nhẹ" };
  }
  switch (kind) {
    case "snow": return { en: "Snowfall", vi: "Tuyết rơi" };
    case "storm": return { en: "Thunderstorm", vi: "Mưa dông" };
    case "rain": return { en: "Rain", vi: "Trời mưa" };
    case "fog": return { en: "Misty", vi: "Sương mù" };
    case "cloudy": return { en: "Cloudy", vi: "Nhiều mây" };
    case "clear-day": return { en: "Sunny", vi: "Nắng đẹp" };
    case "clear-night": return { en: "Clear night", vi: "Đêm quang" };
  }
}

export function isHanoiDaytime(nowMs = Date.now()): boolean {
  const hanoiHour = new Date(nowMs + 7 * 3600 * 1000).getUTCHours();
  return hanoiHour >= 6 && hanoiHour < 18;
}

export function fallbackWeather(nowMs = Date.now()): WeatherSnapshot {
  const isDay = isHanoiDaytime(nowMs);
  const kind: WeatherKind = isDay ? "clear-day" : "clear-night";
  const labels = weatherLabels(kind);
  return {
    kind,
    wmoCode: 0,
    tempC: null,
    windKmh: null,
    isDay,
    labelEn: labels.en,
    labelVi: labels.vi,
    fetchedAt: nowMs,
    source: "fallback",
  };
}

/** Parse optional `?weather=snow|rain|storm|fog|cloudy|clear-day|clear-night|off|auto` from search string. */
export function weatherQueryOverride(search?: string): WeatherOverride | null {
  const s = search ?? (typeof window !== "undefined" ? window.location.search : "");
  if (!s) return null;
  const m = /[?&]weather=([a-z-]+)/i.exec(s);
  if (!m) return null;
  const val = m[1].toLowerCase();
  if (val === "auto" || val === "off") return val;
  if (val === "sun" || val === "sunny") return "clear-day";
  if (val === "night" || val === "clear") return "clear-night";
  if (VALID_KINDS.has(val)) return val as WeatherKind;
  return null;
}

export function readWeatherOverride(): WeatherOverride {
  const fromQuery = weatherQueryOverride();
  if (fromQuery) return fromQuery;
  try {
    const stored = typeof localStorage !== "undefined" ? localStorage.getItem(WEATHER_OVERRIDE_KEY) : null;
    if (stored === "auto" || stored === "off") return stored;
    if (stored && VALID_KINDS.has(stored)) return stored as WeatherKind;
  } catch {
    // ignore storage restrictions
  }
  return "auto";
}

export function writeWeatherOverride(mode: WeatherOverride): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (mode === "auto") localStorage.removeItem(WEATHER_OVERRIDE_KEY);
    else localStorage.setItem(WEATHER_OVERRIDE_KEY, mode);
  } catch {
    // ignore storage restrictions
  }
}

export function readCachedWeather(nowMs = Date.now()): WeatherSnapshot | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherSnapshot;
    if (!parsed || !VALID_KINDS.has(parsed.kind) || typeof parsed.fetchedAt !== "number") return null;
    if (nowMs - parsed.fetchedAt > WEATHER_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function resolveEffectiveKind(snapshot: WeatherSnapshot, override: WeatherOverride): WeatherKind | "off" {
  if (override === "off") return "off";
  if (override === "auto") return snapshot.kind;
  return override;
}

export async function fetchHanoiWeather(signal?: AbortSignal): Promise<WeatherSnapshot> {
  const nowMs = Date.now();
  const res = await fetch(OPEN_METEO_URL, { signal });
  if (!res.ok) throw new Error(`Weather request failed (${res.status})`);
  const json = (await res.json()) as {
    current?: {
      weather_code?: number;
      temperature_2m?: number;
      wind_speed_10m?: number;
      is_day?: number;
    };
  };
  const cur = json.current;
  if (!cur) throw new Error("Missing current weather payload");
  const wmoCode = typeof cur.weather_code === "number" ? cur.weather_code : 0;
  const isDay = typeof cur.is_day === "number" ? cur.is_day === 1 : isHanoiDaytime(nowMs);
  const kind = classifyWmoWeather(wmoCode, isDay);
  const labels = weatherLabels(kind, wmoCode);
  const snapshot: WeatherSnapshot = {
    kind,
    wmoCode,
    tempC: typeof cur.temperature_2m === "number" ? Math.round(cur.temperature_2m) : null,
    windKmh: typeof cur.wind_speed_10m === "number" ? Math.round(cur.wind_speed_10m) : null,
    isDay,
    labelEn: labels.en,
    labelVi: labels.vi,
    fetchedAt: nowMs,
    source: "live",
  };
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // ignore quota errors
  }
  return snapshot;
}
