import { describe, expect, test } from "bun:test";
import {
  classifyWmoWeather,
  fallbackWeather,
  resolveEffectiveKind,
  weatherLabels,
  weatherQueryOverride,
  type WeatherKind,
} from "../src/lib/weather/currentWeather";

const EMOJI_RE = /\p{Extended_Pictographic}/u;

describe("currentWeather", () => {
  test("classifies every standard WMO weather code bucket accurately", () => {
    expect(classifyWmoWeather(0, true)).toBe("clear-day");
    expect(classifyWmoWeather(1, false)).toBe("clear-night");
    expect(classifyWmoWeather(3, true)).toBe("cloudy");
    expect(classifyWmoWeather(45, true)).toBe("fog");
    expect(classifyWmoWeather(53, true)).toBe("rain");
    expect(classifyWmoWeather(61, false)).toBe("rain");
    expect(classifyWmoWeather(73, false)).toBe("snow");
    expect(classifyWmoWeather(85, true)).toBe("snow");
    expect(classifyWmoWeather(95, true)).toBe("storm");
  });

  test("provides clean bilingual labels with zero emoji for every weather kind", () => {
    const kinds: WeatherKind[] = ["snow", "storm", "rain", "fog", "cloudy", "clear-day", "clear-night"];
    for (const k of kinds) {
      const lab = weatherLabels(k);
      expect(lab.en.length).toBeGreaterThan(2);
      expect(lab.vi.length).toBeGreaterThan(2);
      expect(EMOJI_RE.test(lab.en)).toBe(false);
      expect(EMOJI_RE.test(lab.vi)).toBe(false);
    }
    expect(weatherLabels("rain", 51).en).toBe("Light drizzle");
  });

  test("resolves overrides and query parameters cleanly", () => {
    const snap = fallbackWeather(Date.UTC(2026, 11, 13, 3, 0)); // 10:00 Hanoi -> clear-day
    expect(snap.kind).toBe("clear-day");
    expect(resolveEffectiveKind(snap, "auto")).toBe("clear-day");
    expect(resolveEffectiveKind(snap, "snow")).toBe("snow");
    expect(resolveEffectiveKind(snap, "off")).toBe("off");

    expect(weatherQueryOverride("?weather=snow")).toBe("snow");
    expect(weatherQueryOverride("?foo=1&weather=sunny")).toBe("clear-day");
    expect(weatherQueryOverride("?weather=night")).toBe("clear-night");
    expect(weatherQueryOverride("?weather=off")).toBe("off");
    expect(weatherQueryOverride("?weather=invalid")).toBe(null);
  });
});
