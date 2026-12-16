// Task 7 - external API integration: Open-Meteo (free, no API key).
const { fetchJson } = require('./http');
const cache = require('./cache');
const AppError = require('../utils/AppError');

const CODES = {
  0: 'Clear sky', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Rime fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Rain showers', 81: 'Rain showers', 82: 'Violent rain showers',
  95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail',
};
const describe = (code) => CODES[code] || 'Unknown';

async function getWeather(city) {
  const key = `weather:${city.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit) return { ...hit, cached: true };

  const geo = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
  if (!geo.results || !geo.results.length) throw new AppError(404, `No city found matching "${city}".`);
  const { latitude, longitude, name, country, admin1 } = geo.results[0];

  const w = await fetchJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}` +
      '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code' +
      '&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=auto&forecast_days=3'
  );

  const result = {
    location: [name, admin1, country].filter(Boolean).join(', '),
    current: {
      temperatureC: w.current.temperature_2m,
      humidity: w.current.relative_humidity_2m,
      windKmh: w.current.wind_speed_10m,
      summary: describe(w.current.weather_code),
    },
    forecast: w.daily.time.map((date, i) => ({
      date,
      minC: w.daily.temperature_2m_min[i],
      maxC: w.daily.temperature_2m_max[i],
      summary: describe(w.daily.weather_code[i]),
    })),
    source: 'Open-Meteo',
  };
  cache.set(key, result, 10 * 60_000);
  return { ...result, cached: false };
}

module.exports = { getWeather };
