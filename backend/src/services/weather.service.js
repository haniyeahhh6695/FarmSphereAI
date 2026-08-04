/**
 * WeatherService — abstracted behind an interface for provider swapping.
 *
 * MVP Provider: OpenWeatherMap
 * Future: Replace provider by swapping PROVIDER below — no frontend changes needed.
 *
 * Caching: responses cached in api_cache table (TTL 30 minutes per district).
 */

const cacheService = require('./cache.service');

const OPENWEATHER_API_URL = 'https://api.openweathermap.org/data/2.5';
const CACHE_TTL_MINUTES = 30;

/**
 * Get current weather for a district.
 *
 * @param {string} district
 * @param {string} state
 * @returns {Promise<object>} normalised weather data
 */
async function getWeather(district, state) {
  const cacheKey = `weather:current:${district.toLowerCase().replace(/ /g, '_')}`;

  // Check cache first
  const cached = await cacheService.get(cacheKey);
  if (cached) return cached;

  // TODO: call OpenWeatherMap geo API to resolve district to lat/lon
  // TODO: call /weather endpoint with lat/lon
  // TODO: normalise response to standard format
  // TODO: cache result for 30 minutes

  const placeholder = {
    district,
    state,
    temperature: null,
    condition: 'Data not yet available',
    humidity: null,
    wind_speed: null,
    cached_at: new Date().toISOString(),
  };

  await cacheService.set(cacheKey, placeholder, CACHE_TTL_MINUTES);
  return placeholder;
}

/**
 * Get 5-day weather forecast for a district.
 */
async function getForecast(district, state) {
  const cacheKey = `weather:forecast:${district.toLowerCase().replace(/ /g, '_')}`;
  const cached = await cacheService.get(cacheKey);
  if (cached) return cached;

  // TODO: call OpenWeatherMap /forecast endpoint
  throw new Error('Not implemented yet');
}

module.exports = { getWeather, getForecast };
