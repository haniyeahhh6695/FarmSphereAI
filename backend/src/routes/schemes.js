/**
 * Government scheme routes.
 */
const express = require('express');
const router = express.Router();
const { verifyAuth } = require('../middleware/auth');

// GET /api/schemes — list all active schemes (public)
router.get('/', async (req, res) => {
  // TODO: filter by ?state=&crop=&language=
  // TODO: translate to requested language via Gemini if not 'en'
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/schemes/recommended — AI-matched schemes for farmer (auth required)
router.get('/recommended', verifyAuth, async (req, res) => {
  // TODO: call schemesService.getRecommendedSchemes(farmer_profile)
  // TODO: use Gemini to match farmer's crops, state, land size against scheme eligibility
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
