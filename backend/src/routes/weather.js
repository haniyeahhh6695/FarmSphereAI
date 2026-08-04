/**
 * Weather routes — powered by OpenWeatherMap via WeatherService (pluggable).
 */
const express = require('express');
const router = express.Router();
const weatherService = require('../services/weather.service');

// GET /api/weather?district=Pune&state=Maharashtra
router.get('/', async (req, res) => {
  try {
    const { district, state } = req.query;
    if (!district) return res.status(400).json({ error: 'district is required' });
    const data = await weatherService.getWeather(district, state);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/weather/forecast?district=Pune
router.get('/forecast', async (req, res) => {
  try {
    const { district, state } = req.query;
    if (!district) return res.status(400).json({ error: 'district is required' });
    const data = await weatherService.getForecast(district, state);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
