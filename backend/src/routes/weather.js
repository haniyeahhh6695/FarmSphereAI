/**
 * Weather Routes — Powered by Open-Meteo via WeatherService.
 *
 * Endpoints:
 * - GET /api/weather?district=Pune&state=Maharashtra
 * - GET /api/weather?lat=18.5204&lon=73.8567
 * - GET /api/weather/forecast?district=Pune
 * - GET /api/weather/locations
 */

const express = require('express');
const router = express.Router();
const weatherService = require('../services/weather.service');

// GET /api/weather/locations — list supported pre-indexed districts
router.get('/locations', (_req, res) => {
  try {
    const districts = weatherService.getSupportedDistricts();
    res.json({ districts });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve supported locations', details: err.message });
  }
});

// GET /api/weather/forecast — 7-day daily & 24-hour forecast
router.get('/forecast', async (req, res) => {
  try {
    const { district, state, lat, lon } = req.query;

    if (lat !== undefined && lon !== undefined) {
      const parsedLat = Number(lat);
      const parsedLon = Number(lon);
      if (isNaN(parsedLat) || isNaN(parsedLon) || parsedLat < -90 || parsedLat > 90 || parsedLon < -180 || parsedLon > 180) {
        return res.status(400).json({ error: 'Invalid coordinates', message: 'Latitude must be between -90 and 90, longitude between -180 and 180' });
      }
    }

    const data = await weatherService.getForecast({ district, state, lat, lon });
    res.json(data);
  } catch (err) {
    if (err.code === 'LOCATION_REQUIRED') {
      return res.status(400).json({ error: 'Location required', code: 'LOCATION_REQUIRED', message: err.message });
    }
    if (err.code === 'LOCATION_NOT_FOUND') {
      return res.status(404).json({ error: 'Location not found', code: 'LOCATION_NOT_FOUND', message: err.message });
    }

    console.error('[WEATHER_FORECAST_ERROR]', err.message);
    res.status(err.statusCode || 502).json({
      error: 'Unable to fetch live weather forecast from Open-Meteo',
      message: err.message
    });
  }
});

// GET /api/weather — current live micro-climate weather
router.get('/', async (req, res) => {
  try {
    const { district, state, lat, lon } = req.query;

    if (lat !== undefined && lon !== undefined) {
      const parsedLat = Number(lat);
      const parsedLon = Number(lon);
      if (isNaN(parsedLat) || isNaN(parsedLon) || parsedLat < -90 || parsedLat > 90 || parsedLon < -180 || parsedLon > 180) {
        return res.status(400).json({ error: 'Invalid coordinates', message: 'Latitude must be between -90 and 90, longitude between -180 and 180' });
      }
    }

    const data = await weatherService.getWeather({ district, state, lat, lon });
    res.json(data);
  } catch (err) {
    if (err.code === 'LOCATION_REQUIRED') {
      return res.status(400).json({ error: 'Location required', code: 'LOCATION_REQUIRED', message: err.message });
    }
    if (err.code === 'LOCATION_NOT_FOUND') {
      return res.status(404).json({ error: 'Location not found', code: 'LOCATION_NOT_FOUND', message: err.message });
    }

    console.error('[WEATHER_CURRENT_ERROR]', err.message);
    res.status(err.statusCode || 502).json({
      error: 'Unable to fetch current live weather from Open-Meteo',
      message: err.message
    });
  }
});

module.exports = router;
