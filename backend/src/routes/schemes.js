/**
 * Government scheme routes.
 */
const express = require('express');
const router = express.Router();
const { verifyAuth } = require('../middleware/auth');
const schemesService = require('../services/schemes.service');
const farmerContextService = require('../services/farmer-context.service');

// GET /api/schemes — list all active schemes (public)
router.get('/', async (req, res) => {
  try {
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : null;
    const district = typeof req.query.district === 'string' ? req.query.district.trim() : null;
    const crop = typeof req.query.crop === 'string' ? req.query.crop.trim() : null;
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : null;
    const language = typeof req.query.language === 'string' ? req.query.language.trim() : 'en';

    const result = await schemesService.getAllSchemes(
      language,
      state,
      crop,
      req.app?.locals?.supabase || null,
      { district, category }
    );
    return res.json(result);
  } catch (err) {
    console.error('[SCHEMES LIST ERROR]', err.message);
    return res.status(500).json({ error: 'Failed to retrieve government schemes.' });
  }
});

// GET /api/schemes/recommended — matched schemes for authenticated farmer
router.get('/recommended', verifyAuth, async (req, res) => {
  try {
    const userId = req.user?.id;
    const profile = await farmerContextService.getFarmerProfile(userId);
    const result = await schemesService.getRecommendedSchemes(
      {
        state: profile?.state || null,
        primary_crops: profile?.primaryCrops || [],
        language: req.user?.language || 'en',
      },
      req.app?.locals?.supabase || null
    );
    return res.json(result);
  } catch (err) {
    console.error('[SCHEMES RECOMMENDED ERROR]', err.message);
    return res.status(500).json({ error: 'Failed to retrieve recommended schemes.' });
  }
});

module.exports = router;
