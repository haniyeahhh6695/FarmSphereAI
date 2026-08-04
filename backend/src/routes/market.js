/**
 * Market price routes — powered by Agmarknet (or admin fallback) via MarketService (pluggable).
 */
const express = require('express');
const router = express.Router();

// GET /api/market?commodity=Tomato&state=Maharashtra
router.get('/', async (req, res) => {
  // TODO: call marketService.getPrices(commodity, state)
  // TODO: return cached data (TTL 4 hours)
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/market/commodities — list available commodities for India
router.get('/commodities', async (req, res) => {
  // TODO: return static list of Indian mandi commodities
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
