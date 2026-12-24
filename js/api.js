/**
 * Open-Meteo requests and response validation (no DOM access).
 * Docs: https://open-meteo.com/en/docs
 */
(() => {
  "use strict";

  const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
  const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
  const TIMEOUT_MS = 10000;
  const FORECAST_DAYS = 7;

  const CURRENT_VARIABLES = [
    "temperature_2m", "relative_humidity_2m", "apparent_temperature", "is_day", "precipitation",
    "weather_code", "cloud_cover", "pressure_msl", "wind_speed_10m", "wind_direction_10m",
    "visibility"
  ];

  const DAILY_VARIABLES = [
    "weather_code", "temperature_2m_max", "temperature_2m_min", "sunrise", "sunset",
    "precipitation_probability_max", "uv_index_max"
  ];

  const { isNumber } = window.WeatherUtils;

  class ApiError extends Error {
    /** @param {"offline"|"network"|"timeout"|"server"|"rate-limit"|"request"|"invalid"} type */
    constructor(type, message) {
      super(message);
      this.name = "ApiError";
      this.type = type;
    }
  }

  const invalidResponse = () => new ApiError("invalid", "The weather service sent an unexpected response.");

  /** Fetches JSON with a timeout. `signal` lets the caller cancel an outdated request. */
  async function requestJson(url, signal) {
    if (navigator.onLine === false) {
      throw new ApiError("offline", "You appear to be offline.");
    }

    const controller = new AbortController();
    const cancel = () => controller.abort();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, TIMEOUT_MS);

    if (signal?.aborted) cancel();
    signal?.addEventListener("abort", cancel, { once: true });

    try {
      const response = await fetch(url, { signal: controller.signal });

      if (!response.ok) {
        if (response.status === 429) {
          throw new ApiError("rate-limit", "Too many requests. Please wait a minute and try again.");
        }
        if (response.status >= 500) {
          throw new ApiError("server", `The weather service has a problem (HTTP ${response.status}).`);
        }
        throw new ApiError("request", `The request was rejected (HTTP ${response.status}).`);
      }

      const data = await response.json();
      if (!data || typeof data !== "object" || data.error) throw invalidResponse();
      return data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (timedOut) throw new ApiError("timeout", "The weather service took too long to respond.");
      if (error.name === "AbortError") throw error; // cancelled by the caller
      if (error instanceof SyntaxError) throw invalidResponse();
      throw new ApiError("network", "Could not reach the weather service. Check your connection.");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  }

  /** Returns up to five matching places; an empty array means nothing was found. */
  async function searchCities(name, signal) {
    const params = new URLSearchParams({ name, count: "5", language: "en", format: "json" });
    const data = await requestJson(`${GEOCODING_URL}?${params}`, signal);

    // Open-Meteo leaves out "results" completely when there is no match.
    if (data.results === undefined) return [];
    if (!Array.isArray(data.results)) throw invalidResponse();

    const cities = data.results
      .filter((item) => item && typeof item.name === "string" && isNumber(item.latitude) && isNumber(item.longitude))
      .map((item) => ({
        name: item.name,
        latitude: item.latitude,
        longitude: item.longitude,
        country: item.country || "",
        countryCode: item.country_code || "",
        region: item.admin1 || "",
        district: item.admin2 || ""
      }));

    if (data.results.length > 0 && cities.length === 0) throw invalidResponse();
    return cities;
  }

  function validateForecast(data) {
    const { current, daily } = data;

    const validCurrent = current
      && isNumber(current.temperature_2m)
      && isNumber(current.weather_code)
      && (current.is_day === 0 || current.is_day === 1)
      && typeof current.time === "string";

    const validDaily = daily
      && ["time", ...DAILY_VARIABLES].every((key) => Array.isArray(daily[key]) && daily[key].length === FORECAST_DAYS)
      && daily.time.every((day) => typeof day === "string");

    if (!validCurrent || !validDaily || typeof data.timezone !== "string" || !isNumber(data.utc_offset_seconds)) {
      throw invalidResponse();
    }
    return data;
  }

  async function getForecast(latitude, longitude, signal) {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: CURRENT_VARIABLES.join(","),
      daily: DAILY_VARIABLES.join(","),
      timezone: "auto",
      forecast_days: String(FORECAST_DAYS),
      temperature_unit: "celsius",
      wind_speed_unit: "kmh"
    });
    return validateForecast(await requestJson(`${FORECAST_URL}?${params}`, signal));
  }

  window.WeatherAPI = Object.freeze({ ApiError, searchCities, getForecast });
})();
