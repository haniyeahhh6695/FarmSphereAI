/**
 * Market Price Routes — Powered by Open Government Data Platform India (data.gov.in / AGMARKNET).
 *
 * Endpoints:
 * - GET /api/market/status — check if DATA_GOV_IN_API_KEY is configured
 * - GET /api/market — fetch live daily mandi prices with filters (state, district, commodity, market)
 * - GET /api/market/commodities — list of standard commodities and states for filters
 */

const express = require('express');
const router = express.Router();
const mandiService = require('../services/mandi.service');

// GET /api/market/status — API configuration status
router.get('/status', (_req, res) => {
  try {
    const status = mandiService.getStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: 'Failed to inspect market API status', details: err.message });
  }
});

// GET /api/market/commodities — list standard agricultural commodities, states, and state-district mapping
router.get('/commodities', (_req, res) => {
  try {
    res.json({
      commodities: mandiService.STANDARD_COMMODITIES,
      states: mandiService.INDIAN_STATES,
      stateDistricts: mandiService.STATE_DISTRICTS
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve commodity list', details: err.message });
  }
});

// GET /api/market/districts — list districts for a specific state (or all states)
router.get('/districts', (req, res) => {
  try {
    const { state } = req.query;
    if (state && typeof state === 'string') {
      const districts = mandiService.getDistrictsForState(state);
      return res.json({
        state,
        districts,
        count: districts.length
      });
    }

    res.json({
      states: mandiService.INDIAN_STATES,
      stateDistricts: mandiService.STATE_DISTRICTS
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve districts', details: err.message });
  }
});

// GET /api/market — fetch live mandi prices
router.get('/', async (req, res) => {
  try {
    const { state, district, market, commodity, arrival_date, limit, offset } = req.query;

    const data = await mandiService.getMandiPrices({
      state,
      district,
      market,
      commodity,
      arrival_date,
      limit,
      offset
    });

    res.json(data);
  } catch (err) {
    if (err.code === 'API_KEY_MISSING' || err.statusCode === 503) {
      return res.status(503).json({
        configured: false,
        error: err.message,
        resource_id: mandiService.DATA_GOV_IN_RESOURCE_ID,
        portal_url: 'https://data.gov.in',
        hint: 'Set DATA_GOV_IN_API_KEY in backend/.env with your key from https://data.gov.in'
      });
    }

    console.error('[MARKET_API_ERROR]', err.message);
    const statusCode = err.statusCode || 502;
    res.status(statusCode).json({
      error: 'Unable to fetch live mandi prices from data.gov.in',
      details: err.message,
      resource_id: mandiService.DATA_GOV_IN_RESOURCE_ID
    });
  }
});

module.exports = router;
