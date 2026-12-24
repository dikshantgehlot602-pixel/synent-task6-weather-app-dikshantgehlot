/**
 * App initialisation, events, loading and error states, and DOM updates.
 * API text is only ever written with textContent, never parsed as HTML.
 */
(() => {
  "use strict";

  const { ApiError, searchCities, getForecast } = window.WeatherAPI;
  const utils = window.WeatherUtils;
  const $ = (id) => document.getElementById(id);

  const ui = {
    form: $("search-form"),
    input: $("city-input"),
    inputError: $("input-error"),
    searchButton: $("search-button"),
    locationButton: $("location-button"),
    offlineBanner: $("offline-banner"),
    welcome: $("welcome"),
    suggestions: $("suggestions"),
    suggestionsList: $("suggestions-list"),
    loading: $("loading"),
    loadingMessage: $("loading-message"),
    error: $("error"),
    errorTitle: $("error-title"),
    errorMessage: $("error-message"),
    retryButton: $("retry-button"),
    dashboard: $("dashboard")
  };

  const ERROR_TITLES = {
    offline: "No internet connection",
    network: "Connection problem",
    timeout: "Request timed out",
    server: "Server error",
    "rate-limit": "Too many requests",
    request: "Request failed",
    invalid: "Unexpected response"
  };

  const state = {
    requestId: 0,
    controller: null,
    retry: null,
    weather: null, // { location, data } of the last successful load
    clockTimer: null
  };

  /* ---------- View helpers ---------- */

  /** Shows one main view: "welcome", "suggestions", "error", "dashboard" or none. */
  function showView(name) {
    for (const view of ["welcome", "suggestions", "error", "dashboard"]) {
      ui[view].hidden = view !== name;
    }
  }

  const showPreviousView = () => showView(state.weather ? "dashboard" : "welcome");

  function setLoading(message) {
    ui.loading.hidden = !message;
    ui.loadingMessage.textContent = message || "";
  }

  function setButtonsBusy({ search = false, location = false } = {}) {
    ui.searchButton.disabled = search;
    ui.locationButton.disabled = location;
    ui.searchButton.textContent = search ? "Loading…" : "Search";
  }

  function showInputError(message) {
    ui.inputError.textContent = message;
    ui.inputError.hidden = !message;
    ui.input.setAttribute("aria-invalid", String(Boolean(message)));
  }

  function showError(title, message, canRetry = true) {
    ui.errorTitle.textContent = title;
    ui.errorMessage.textContent = message;
    ui.retryButton.hidden = !canRetry;
    showView("error");
  }

  /* ---------- Request lifecycle ---------- */

  /**
   * Runs one user request at a time. Starting a new one cancels the previous one,
   * and results from an outdated request are ignored.
   * `task` receives (signal, setMessage) and resolves to a function that renders the result.
   */
  async function runRequest({ message, context, busy, task }) {
    state.controller?.abort();
    state.controller = new AbortController();
    const { signal } = state.controller;
    const id = ++state.requestId;
    const isOutdated = () => id !== state.requestId;
    state.retry = () => runRequest({ message, context, busy, task });

    showView(null);
    setLoading(message);
    setButtonsBusy(busy);

    try {
      const render = await task(signal, (text) => { if (!isOutdated()) setLoading(text); });
      if (!isOutdated()) render();
    } catch (error) {
      if (isOutdated()) return;
      if (error instanceof ApiError) {
        showError(ERROR_TITLES[error.type] || "Something went wrong", `${context} ${error.message}`);
      } else if (error.name === "LocationError") {
        showError("Location unavailable", error.message);
      } else {
        console.error(error);
        showError("Unexpected error", `${context} Please try again.`);
      }
    } finally {
      if (!isOutdated()) {
        setLoading(null);
        setButtonsBusy();
      }
    }
  }

  /* ---------- Search and location ---------- */

  function validateQuery(query) {
    if (!query) return "Please enter a city name.";
    if (query.length < 2) return "Please enter at least 2 characters.";
    if (!/\p{L}/u.test(query)) return "Please enter a city name using letters.";
    return "";
  }

  function searchCity(rawQuery) {
    if (ui.searchButton.disabled) return;

    const query = rawQuery.trim();
    const problem = validateQuery(query);
    showInputError(problem);
    if (problem) {
      ui.input.focus();
      return;
    }

    runRequest({
      message: `Searching for “${query}”…`,
      context: "City search failed.",
      busy: { search: true, location: true },
      task: async (signal, setMessage) => {
        const cities = await searchCities(query, signal);

        if (cities.length === 0) {
          return () => {
            showError("City not found", `No city matches “${query}”. Check the spelling, or enter the city name without state or country.`, false);
            ui.input.select();
          };
        }
        if (cities.length > 1) return () => renderSuggestions(cities);

        setMessage(`Loading weather for ${cities[0].name}…`);
        const data = await getForecast(cities[0].latitude, cities[0].longitude, signal);
        return () => renderWeather(cities[0], data);
      }
    });
  }

  function loadWeather(location) {
    runRequest({
      message: `Loading weather for ${location.name}…`,
      context: "Weather data could not be loaded.",
      busy: { search: true, location: true },
      task: async (signal) => {
        const data = await getForecast(location.latitude, location.longitude, signal);
        return () => renderWeather(location, data);
      }
    });
  }

  function locationError(message) {
    const error = new Error(message);
    error.name = "LocationError";
    return error;
  }

  function getPosition() {
    const messages = {
      1: "Location permission was denied. Allow it in your browser settings, or search for a city instead.",
      2: "Your position could not be determined. Try again, or search for a city instead.",
      3: "Finding your location took too long. Try again, or search for a city instead."
    };

    return new Promise((resolve, reject) => {
      // The geolocation timeout does not cover an unanswered permission prompt.
      const guard = setTimeout(() => reject(locationError(messages[3])), 30000);
      navigator.geolocation.getCurrentPosition(
        (position) => { clearTimeout(guard); resolve(position.coords); },
        (error) => { clearTimeout(guard); reject(locationError(messages[error.code] || messages[2])); },
        { timeout: 10000, maximumAge: 300000 }
      );
    });
  }

  function useCurrentLocation() {
    showInputError("");
    runRequest({
      message: "Waiting for your location…",
      context: "Weather data could not be loaded.",
      busy: { location: true }, // searching stays possible and cancels this request
      task: async (signal, setMessage) => {
        const { latitude, longitude } = await getPosition();
        if (signal.aborted) return () => {};

        setMessage("Loading weather for your location…");
        const location = {
          name: "Your location",
          latitude,
          longitude,
          coordinates: `Latitude ${latitude.toFixed(2)}, longitude ${longitude.toFixed(2)}`
        };
        const data = await getForecast(latitude, longitude, signal);
        return () => renderWeather(location, data);
      }
    });
  }

  /* ---------- Rendering ---------- */

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  const setText = (id, text) => { $(id).textContent = text; };

  /** Fills a detail card, showing "Unavailable" when the API gave no value. */
  function setDetail(id, value) {
    const element = $(id);
    element.textContent = value ?? "Unavailable";
    element.classList.toggle("unavailable", value === null);
  }

  function renderSuggestions(cities) {
    const items = cities.map((city) => {
      const button = createElement("button", "suggestion");
      button.type = "button";
      const area = [...new Set([city.district, city.region, city.country].filter(Boolean))].join(", ");
      button.append(
        createElement("strong", "", city.countryCode ? `${city.name} (${city.countryCode})` : city.name),
        createElement("span", "", area || `${city.latitude.toFixed(2)}, ${city.longitude.toFixed(2)}`)
      );
      button.addEventListener("click", () => loadWeather(city));

      const item = document.createElement("li");
      item.append(button);
      return item;
    });

    ui.suggestionsList.replaceChildren(...items);
    showView("suggestions");
    ui.suggestionsList.querySelector("button").focus();
  }

  function renderCurrent(location, data) {
    const { current, daily } = data;
    const isDay = current.is_day === 1;
    const info = utils.getWeatherInfo(current.weather_code, isDay);
    const region = [...new Set([location.region, location.country].filter(Boolean))].join(", ");

    $("current").classList.toggle("night", !isDay);
    setText("city-name", location.name);
    setText("city-region", location.coordinates || region);
    $("current-icon").src = info.icon;
    $("current-icon").alt = `${info.label}, ${isDay ? "day" : "night"}`;
    setText("current-temp", utils.formatTemperature(current.temperature_2m));
    setText("current-condition", info.label);
    setText("feels-like", utils.formatTemperature(current.apparent_temperature));
    setText("today-high", utils.formatTemperature(daily.temperature_2m_max[0]));
    setText("today-low", utils.formatTemperature(daily.temperature_2m_min[0]));
    setText("updated-at", `Conditions as of ${utils.formatTime(current.time)} local time`);
  }

  function renderDetails({ current, daily }) {
    const compass = utils.degreesToCompass(current.wind_direction_10m);
    const uv = daily.uv_index_max[0];
    const rainNow = utils.formatMeasure(current.precipitation, "mm", 1);
    const visibilityKm = utils.isNumber(current.visibility) ? current.visibility / 1000 : null;

    setDetail("humidity", utils.formatMeasure(current.relative_humidity_2m, "%"));
    setDetail("wind-speed", utils.formatMeasure(current.wind_speed_10m, "km/h", 1));
    setDetail("wind-direction", compass);
    setText("wind-note", compass ? `Blowing from ${Math.round(current.wind_direction_10m)}°` : "");
    // The arrow points where the wind is heading.
    $("wind-arrow").style.transform = compass ? `rotate(${current.wind_direction_10m + 180}deg)` : "";
    setDetail("pressure", utils.formatMeasure(current.pressure_msl, "hPa"));
    setDetail("visibility", utils.formatMeasure(visibilityKm, "km", 1));
    setDetail("cloud-cover", utils.formatMeasure(current.cloud_cover, "%"));
    setDetail("uv-index", utils.isNumber(uv) ? uv.toFixed(1) : null);
    setText("uv-note", ["Today's maximum", utils.describeUv(uv)].filter(Boolean).join(" · "));
    setDetail("rain-chance", utils.formatMeasure(daily.precipitation_probability_max[0], "%"));
    setText("rain-note", rainNow ? `Today's maximum · now ${rainNow}` : "Today's maximum");
  }

  function renderForecast(daily) {
    const cards = daily.time.map((date, index) => {
      const info = utils.getWeatherInfo(daily.weather_code[index]);
      const card = createElement("li", "card forecast-card");
      if (index === 0) {
        card.classList.add("today");
        card.setAttribute("aria-current", "date");
      }

      const icon = document.createElement("img");
      icon.src = info.icon;
      icon.alt = "";
      icon.width = 48;
      icon.height = 48;

      const temps = createElement("p", "forecast-temps");
      const high = createElement("strong", "", utils.formatTemperature(daily.temperature_2m_max[index]));
      const low = createElement("span", "", utils.formatTemperature(daily.temperature_2m_min[index]));
      high.title = "Maximum";
      low.title = "Minimum";
      temps.append(high, low);

      const chance = utils.formatMeasure(daily.precipitation_probability_max[index], "%");

      card.append(
        createElement("h3", "forecast-day", index === 0 ? "Today" : utils.formatDayName(date)),
        createElement("p", "forecast-date", utils.formatShortDate(date)),
        icon,
        createElement("p", "forecast-condition", info.label),
        temps,
        createElement("p", "forecast-rain", chance ? `Precip. ${chance}` : "Precip. n/a")
      );
      return card;
    });

    $("forecast-list").replaceChildren(...cards);
  }

  function updateClock() {
    if (!state.weather) return;
    const { timezone, utc_offset_seconds: offset } = state.weather.data;
    setText("local-time", utils.formatCityNow(timezone, offset));
  }

  function renderWeather(location, data) {
    renderCurrent(location, data);
    renderDetails(data);
    renderForecast(data.daily);

    setText("sunrise", utils.formatTime(data.daily.sunrise[0]));
    setText("sunset", utils.formatTime(data.daily.sunset[0]));
    setText("timezone", `Local time in ${data.timezone}`);

    state.weather = { location, data };
    updateClock();
    clearInterval(state.clockTimer);
    state.clockTimer = setInterval(updateClock, 10000);

    document.title = `${location.name} weather | WeatherNow`;
    showView("dashboard");
    $("city-name").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------- Initialisation ---------- */

  function handleUnexpectedError() {
    state.controller?.abort();
    state.requestId += 1;
    setLoading(null);
    setButtonsBusy();
    showError("Unexpected error", "Something went wrong in the app. Please try again.", Boolean(state.retry));
  }

  function init() {
    ui.form.addEventListener("submit", (event) => {
      event.preventDefault();
      searchCity(ui.input.value);
    });
    ui.input.addEventListener("input", () => showInputError(""));

    document.querySelectorAll("[data-city]").forEach((button) => {
      button.addEventListener("click", () => {
        ui.input.value = button.dataset.city;
        searchCity(button.dataset.city);
      });
    });

    $("suggestions-close").addEventListener("click", showPreviousView);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !ui.suggestions.hidden) showPreviousView();
    });

    ui.retryButton.addEventListener("click", () => state.retry?.());

    if ("geolocation" in navigator) {
      ui.locationButton.hidden = false;
      ui.locationButton.addEventListener("click", useCurrentLocation);
    }

    const updateConnection = () => { ui.offlineBanner.hidden = navigator.onLine !== false; };
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    updateConnection();

    window.addEventListener("error", handleUnexpectedError);
    window.addEventListener("unhandledrejection", handleUnexpectedError);
  }

  init();
})();
