/**
 * Weather code mapping and formatting helpers (no DOM access, no network).
 * Exposed as window.WeatherUtils so the app also runs straight from the file system.
 */
(() => {
  "use strict";

  // WMO weather codes used by Open-Meteo: [label, icon name, has day/night variant]
  const WEATHER_CODES = {
    0: ["Clear sky", "clear", true],
    1: ["Mainly clear", "mainly-clear", true],
    2: ["Partly cloudy", "partly-cloudy", true],
    3: ["Overcast", "overcast"],
    45: ["Fog", "fog"],
    48: ["Rime fog", "fog"],
    51: ["Light drizzle", "drizzle"],
    53: ["Drizzle", "drizzle"],
    55: ["Dense drizzle", "drizzle"],
    56: ["Light freezing drizzle", "freezing-rain"],
    57: ["Freezing drizzle", "freezing-rain"],
    61: ["Light rain", "rain"],
    63: ["Rain", "rain"],
    65: ["Heavy rain", "rain"],
    66: ["Light freezing rain", "freezing-rain"],
    67: ["Freezing rain", "freezing-rain"],
    71: ["Light snowfall", "snow"],
    73: ["Snowfall", "snow"],
    75: ["Heavy snowfall", "snow"],
    77: ["Snow grains", "snow"],
    80: ["Light rain showers", "rain-showers"],
    81: ["Rain showers", "rain-showers"],
    82: ["Violent rain showers", "rain-showers"],
    85: ["Snow showers", "snow-showers"],
    86: ["Heavy snow showers", "snow-showers"],
    95: ["Thunderstorm", "thunderstorm"],
    96: ["Thunderstorm with hail", "thunderstorm"],
    99: ["Severe thunderstorm with hail", "thunderstorm"]
  };

  const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

  const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

  function getWeatherInfo(code, isDay = true) {
    const [label, icon, hasVariants] = WEATHER_CODES[code] || ["Unknown conditions", "unknown"];
    const suffix = hasVariants ? (isDay ? "-day" : "-night") : "";
    return { label, icon: `assets/icons/${icon}${suffix}.svg` };
  }

  /** Rounded Celsius temperature, or a dash when the API has no value. */
  function formatTemperature(value) {
    if (!isNumber(value)) return "—";
    // "|| 0" turns -0 into 0
    return `${Math.round(value) || 0}°C`;
  }

  /** Returns "12 km/h" style text, or null when the value is missing. */
  function formatMeasure(value, unit, digits = 0) {
    if (!isNumber(value)) return null;
    const number = value.toLocaleString("en-GB", { maximumFractionDigits: digits });
    return unit === "%" ? `${number}%` : `${number} ${unit}`;
  }

  function degreesToCompass(degrees) {
    if (!isNumber(degrees)) return null;
    return COMPASS[Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16];
  }

  function describeUv(value) {
    if (!isNumber(value)) return "";
    if (value < 3) return "Low";
    if (value < 6) return "Moderate";
    if (value < 8) return "High";
    if (value < 11) return "Very high";
    return "Extreme";
  }

  /*
   * With timezone=auto, Open-Meteo returns local times without an offset
   * (e.g. "2026-03-04T06:52"). Reading and printing them both as UTC keeps
   * the city's wall-clock time, whatever the visitor's own timezone is.
   */
  function formatLocal(isoString, options) {
    if (typeof isoString !== "string") return "—";
    const date = new Date(isoString.includes("T") ? `${isoString}Z` : `${isoString}T00:00Z`);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(date);
  }

  const formatTime = (iso) => formatLocal(iso, { hour: "2-digit", minute: "2-digit" });
  const formatDayName = (iso) => formatLocal(iso, { weekday: "short" });
  const formatShortDate = (iso) => formatLocal(iso, { day: "numeric", month: "short" });

  /** Current date and time in the selected city. */
  function formatCityNow(timezone, utcOffsetSeconds) {
    const options = { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" };
    try {
      return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: timezone }).format(new Date());
    } catch {
      // The browser does not know this timezone name: apply the API's offset instead.
      const shifted = new Date(Date.now() + utcOffsetSeconds * 1000);
      return new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(shifted);
    }
  }

  window.WeatherUtils = Object.freeze({
    isNumber,
    getWeatherInfo,
    formatTemperature,
    formatMeasure,
    degreesToCompass,
    describeUv,
    formatTime,
    formatDayName,
    formatShortDate,
    formatCityNow
  });
})();
