/**
 * AI routes — Gemini chat proxy with FarmerContextDocument injection.
 * All routes require authentication + AI rate limiter (set in app.js).
 */
const express = require('express');
const router = express.Router();
const { sanitizeAIInput } = require('../middleware/sanitize');

// POST /api/ai/chat — send a message to the AI assistant
router.post('/chat', sanitizeAIInput, async (req, res) => {
  // TODO: build FarmerContextDocument via FarmerContextService
  // TODO: call gemini.service.js with context + message
  // TODO: store message in ai_conversations (session only)
  // TODO: update farmer_ai_context with new topic summary
  // TODO: return AI response in farmer's language
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/ai/crop-disease — analyse crop disease from image
router.post('/crop-disease', async (req, res) => {
  // TODO: accept uploaded image (multer)
  // TODO: call Gemini Vision API with farming prompt
  // TODO: return diagnosis + confidence + recommendations
  // TODO: if high severity → suggest creating district_insights entry
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/ai/proactive-insight — get today's AI tip for dashboard
router.get('/proactive-insight', async (req, res) => {
  // TODO: check for cached insight in notifications
  // TODO: if not cached, build FarmerContextDocument + call Gemini
  // TODO: cache result as today's summary
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/ai/context — return the farmer's current context document (debug)
router.get('/context', async (req, res) => {
  // TODO: build and return FarmerContextDocument for the authenticated farmer
  // Only available in development mode
  if (process.env.NODE_ENV !== 'development') {
    return res.status(403).json({ error: 'Debug endpoint disabled in production' });
  }
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
