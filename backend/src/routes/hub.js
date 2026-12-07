/**
 * Farmer Information Hub routes.
 *
 * Mounted at /api/hub behind `verifyAuth` in `src/app.js`.
 * Provides guided topic metadata, structured report generation,
 * one-shot topic search, and per-farmer report history.
 */
const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');
const {
  HUB_TOPICS,
  SUPPORTED_LANGUAGES,
  routeQueryToTopic,
  generateReport,
  getReportHistory,
} = require('../services/hub/report-generator.service');
const farmerContextService = require('../services/farmer-context.service');
const { aiService: defaultAiService } = require('../services/ai/ai.service');
const lgdMaster = require('../services/location/lgd-master.service');
const coverageMatrix = require('../services/hub/coverage-matrix.service');

let defaultSupabase = null;
function getSupabaseClient(req) {
  if (req?.app?.locals?.supabase) {
    return req.app.locals.supabase;
  }
  if (!defaultSupabase && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    defaultSupabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );
  }
  return defaultSupabase;
}

// GET /api/hub/topics — list all 9 agricultural topics, field schemas, and farmer defaults
router.get('/topics', async (req, res) => {
  try {
    const userId = req.user?.id;
    let defaults = {
      district: '',
      state: '',
      primaryCrop: '',
      soilType: '',
      language: req.user?.language || 'en',
    };

    if (userId) {
      try {
        const profile = await farmerContextService.getFarmerProfile(userId);
        if (profile) {
          defaults = {
            district: profile.district || '',
            state: profile.state || '',
            primaryCrop: Array.isArray(profile.primaryCrops) && profile.primaryCrops[0] ? profile.primaryCrops[0] : '',
            soilType: profile.soilType || '',
            language: req.user?.language || 'en',
          };
        }
      } catch (_err) {
        // Non-fatal: return empty defaults
      }
    }

    return res.json({
      topics: HUB_TOPICS,
      languages: SUPPORTED_LANGUAGES,
      defaults,
    });
  } catch (err) {
    console.error('[HUB TOPICS ERROR]', err.message);
    return res.status(500).json({ error: 'Failed to load agricultural topics.' });
  }
});

// POST /api/hub/report — generate a structured, source-backed report for a selected topic
router.post('/report', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { topic, inputs = {}, query = '', language } = req.body || {};
    if (!topic || typeof topic !== 'string' || !topic.trim()) {
      return res.status(400).json({ error: 'A valid topic is required.' });
    }

    const report = await generateReport({
      topicId: topic.trim(),
      inputs: inputs && typeof inputs === 'object' ? inputs : {},
      query: typeof query === 'string' ? query : '',
      userId,
      language: language || req.user?.language || 'en',
      aiService: req.app?.locals?.aiService || defaultAiService,
      supabaseClient: getSupabaseClient(req),
    });

    return res.json({ report });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'Failed to generate agricultural report.',
      ...(err.missingFields && { missingFields: err.missingFields }),
    });
  }
});

// POST /api/hub/search — one-shot query routing across supported agricultural topics
router.post('/search', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { query, language, inputs = {} } = req.body || {};
    if (!query || typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({ error: 'Search query text is required.' });
    }

    const matchedTopic = routeQueryToTopic(query.trim());
    const report = await generateReport({
      topicId: matchedTopic,
      inputs: inputs && typeof inputs === 'object' ? inputs : {},
      query: query.trim(),
      userId,
      language: language || req.user?.language || 'en',
      aiService: req.app?.locals?.aiService || defaultAiService,
      supabaseClient: getSupabaseClient(req),
    });

    return res.json({
      matchedTopic,
      report,
    });
  } catch (err) {
    const status = err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'Failed to process information search.',
      ...(err.missingFields && { missingFields: err.missingFields }),
    });
  }
});

// GET /api/hub/reports — retrieve farmer's previous hub reports
router.get('/reports', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const reports = await getReportHistory(userId, getSupabaseClient(req));
    return res.json({ reports });
  } catch (err) {
    console.error('[HUB REPORTS HISTORY ERROR]', err.message);
    return res.status(500).json({ error: 'Failed to load previous reports.' });
  }
});

// GET /api/hub/locations — LGD states & union territories master list
router.get('/locations', (_req, res) => {
  return res.json({
    states: lgdMaster.getAllStates(),
    total: lgdMaster.LGD_STATES_AND_UTS.length,
  });
});

// GET /api/hub/locations/districts?state=Karnataka — canonical districts for state
router.get('/locations/districts', (req, res) => {
  const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
  if (!state) {
    return res.status(400).json({ error: 'state query parameter is required.' });
  }
  return res.json({
    state,
    districts: lgdMaster.getDistrictsByState(state),
  });
});

// GET /api/hub/coverage — honest state-wise data coverage matrix
router.get('/coverage', (req, res) => {
  const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
  if (state) {
    return res.json(coverageMatrix.getStateCoverage(state));
  }
  return res.json(coverageMatrix.getNationwideCoverageMatrix());
});

module.exports = router;
