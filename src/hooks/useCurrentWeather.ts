import { useCallback, useEffect, useState } from "react";
import {
  WEATHER_TTL_MS,
  fallbackWeather,
  fetchHanoiWeather,
  readCachedWeather,
  readWeatherOverride,
  resolveEffectiveKind,
  weatherLabels,
  writeWeatherOverride,
  type WeatherKind,
  type WeatherOverride,
  type WeatherSnapshot,
} from "@/lib/weather/currentWeather";

type Listener = () => void;

let sharedSnapshot: WeatherSnapshot = readCachedWeather() ?? fallbackWeather();
let sharedOverride: WeatherOverride = readWeatherOverride();
let inflight: Promise<void> | null = null;
const listeners = new Set<Listener>();

function notify() {
  for (const fn of listeners) fn();
}

function ensureFresh(force = false) {
  const now = Date.now();
  if (!force && sharedSnapshot.source === "live" && now - sharedSnapshot.fetchedAt < WEATHER_TTL_MS) {
    return;
  }
  if (inflight) return;
  inflight = fetchHanoiWeather()
    .then((snap) => {
      sharedSnapshot = snap;
      notify();
    })
    .catch(() => {
      // Keep cached or time-of-day fallback quietly when offline
    })
    .finally(() => {
      inflight = null;
    });
}

export function setGlobalWeatherOverride(mode: WeatherOverride) {
  sharedOverride = mode;
  writeWeatherOverride(mode);
  notify();
}

export function useCurrentWeather(): {
  weather: WeatherSnapshot;
  effectiveKind: WeatherKind | "off";
  override: WeatherOverride;
  setOverride: (mode: WeatherOverride) => void;
} {
  const [, bump] = useState(0);

  useEffect(() => {
    const fn = () => bump((n) => n + 1);
    listeners.add(fn);
    ensureFresh(false);
    const id = setInterval(() => ensureFresh(false), WEATHER_TTL_MS);
    return () => {
      listeners.delete(fn);
      clearInterval(id);
    };
  }, []);

  const setOverride = useCallback((mode: WeatherOverride) => {
    setGlobalWeatherOverride(mode);
  }, []);

  const effectiveKind = resolveEffectiveKind(sharedSnapshot, sharedOverride);
  const displayWeather: WeatherSnapshot =
    sharedOverride !== "auto" && sharedOverride !== "off"
      ? {
          ...sharedSnapshot,
          kind: sharedOverride,
          labelEn: weatherLabels(sharedOverride).en,
          labelVi: weatherLabels(sharedOverride).vi,
          source: "override",
        }
      : sharedSnapshot;

  return { weather: displayWeather, effectiveKind, override: sharedOverride, setOverride };
}
