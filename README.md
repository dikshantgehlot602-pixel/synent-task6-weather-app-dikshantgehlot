# WeatherNow – Weather Forecast Application

**Your sky, right now.** WeatherNow is a responsive web app that shows current weather and a 7-day forecast for cities worldwide, using the **Open-Meteo public API**. No API key, framework or build step is needed.

## Internship

**Synent Technologies – Web Development Internship**
**Task 6: API Integration Project**

## Objective

Fetch and display data from a public API with the JavaScript Fetch API, including dynamic rendering, a loading state and error handling.

## Technology stack

- HTML5 (semantic markup)
- CSS3 (Grid, Flexbox, media queries)
- Vanilla JavaScript (ES6+, `async`/`await`, Fetch API)
- Open-Meteo Geocoding API and Weather Forecast API

## API provider

This project uses the [Open-Meteo](https://open-meteo.com/) public API.

- [Weather Forecast API documentation](https://open-meteo.com/en/docs)
- [Geocoding API documentation](https://open-meteo.com/en/docs/geocoding-api)
- [Terms of use](https://open-meteo.com/en/terms): the free API is for non-commercial use and has rate limits. Weather data is licensed under CC BY 4.0.

## Main features

- City search with a picker when several places match
- Current temperature, feels-like, today's high and low, and the city's local date and time
- Humidity, wind speed and direction, pressure, visibility, cloud cover, UV index and precipitation probability
- Sunrise and sunset in the city's timezone
- 7-day forecast with today highlighted
- Day and night weather icons driven by WMO weather codes
- Optional current-location lookup
- Spinner and skeleton loading states, with duplicate and outdated requests prevented
- Friendly error messages with retry
- Responsive layout for desktop, tablet and mobile

## Project structure

```
weather-now/
├── index.html             Application structure
├── css/
│   └── style.css          Styling and responsive layouts
├── js/
│   ├── weather-utils.js   Weather code mapping and formatting helpers
│   ├── api.js             Geocoding and forecast requests, validation
│   └── script.js          Events, loading and error states, DOM updates
├── assets/
│   └── icons/             Logo and weather icons (SVG)
├── README.md
└── .gitignore
```

## Installation and running locally

There is nothing to install. An internet connection is required.

1. Clone the repository:
   ```bash
   git clone https://github.com/<your-username>/synent-task6-weather-app-dikshantgehlot.git
   cd synent-task6-weather-app-dikshantgehlot
   ```
2. Start a local server (recommended, because geolocation works reliably on `localhost`):
   ```bash
   python -m http.server 8000
   ```
3. Open <http://localhost:8000>.

You can also open `index.html` directly in a browser.

## API integration

1. **Geocoding:** `GET https://geocoding-api.open-meteo.com/v1/search` with `name`, `count=5`, `language=en` and `format=json`. When nothing matches, the response has no `results` field.
2. **Forecast:** `GET https://api.open-meteo.com/v1/forecast` with the chosen `latitude` and `longitude`, the `current` and `daily` variables, `timezone=auto`, `forecast_days=7`, `temperature_unit=celsius` and `wind_speed_unit=kmh`.

Every request has a 10-second timeout, checks `response.ok` and validates the response before anything is displayed. Missing optional values show as "Unavailable". No weather data is hardcoded.

### Current location

Open-Meteo has no reverse geocoding, so a detected position is labelled "Your location" with its coordinates instead of a city and country name.

## Testing

### API checks

The endpoints were requested directly during development:

| Request | Result |
| --- | --- |
| Geocoding: Jaipur | 5 matches, first is Rajasthan, India |
| Geocoding: Delhi | 5 matches (India and United States) |
| Geocoding: Mumbai | 1 match |
| Geocoding: London | 5 matches |
| Geocoding: nonexistent name | No `results` field |
| Forecast: Jaipur coordinates | Current values and 7 daily entries |

These check the API responses only, not the app running in a browser.

### Browser test checklist

Tick each item after testing it yourself.

- [ ] Search Jaipur, Delhi and Mumbai
- [ ] Search an international city such as London or Tokyo
- [ ] Choose between multiple matching results
- [ ] Search `Qzxvbnmplk` and see "City not found"
- [ ] Submit an empty input and see the validation message
- [ ] See the spinner and skeleton (DevTools → Network → Slow 4G)
- [ ] API failure: block `api.open-meteo.com` in DevTools request blocking, then retry after unblocking
- [ ] No internet: DevTools → Network → Offline
- [ ] Timeout: custom throttling profile with latency above 10000 ms
- [ ] Current location: allow, then deny
- [ ] All 7 forecast cards render, with "Today" first
- [ ] Compare the displayed values with the API response in the Network tab
- [ ] Desktop layout
- [ ] Mobile layout at 320px and 390px, with no horizontal scrolling

## Screenshots

Screenshots are not included yet. Capture the desktop dashboard, mobile dashboard and an error state, save them in a `screenshots/` folder and link them here.

## Publishing to GitHub

Create an empty **public** repository named `synent-task6-weather-app-dikshantgehlot`, then run these from the project folder:

```bash
git init
git add .gitignore
git commit -m "Initial WeatherNow project structure"
git add index.html css assets
git commit -m "Create responsive HTML layout"
git add js/weather-utils.js js/api.js
git commit -m "Implement weather API integration"
git add js/script.js
git commit -m "Add loading states and error handling"
git add README.md
git commit -m "Complete forecast features and documentation"
git branch -M main
git remote add origin https://github.com/<your-username>/synent-task6-weather-app-dikshantgehlot.git
git push -u origin main
```
