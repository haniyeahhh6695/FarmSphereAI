/**
 * AI routes — Provider-independent AI advisory, conversation history, and data-grounded insights.
 * All routes require authentication + AI rate limiter (mounted in app.js).
 */
const express = require('express');
const router = express.Router();
const { sanitizeAIInput } = require('../middleware/sanitize');
const { buildContextDocument, updateTopicMemory } = require('../services/farmer-context.service');
const { aiService: defaultAiService } = require('../services/ai/ai.service');
const { analyzeAndFetchContext } = require('../services/ai/query-classifier.service');
const { TOOL_DEFINITIONS } = require('../services/ai/ai-tools.service');
const { createClient } = require('@supabase/supabase-js');

function getAiService(req) {
  return req?.app?.locals?.aiService || defaultAiService;
}

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// GET /api/ai/status — check active AI provider and operational readiness
router.get('/status', (req, res) => {
  return res.json(getAiService(req).getStatus());
});

// GET /api/ai/tools — list available provider-independent AI tools and schemas
router.get('/tools', (_req, res) => {
  return res.json({
    count: TOOL_DEFINITIONS.length,
    tools: TOOL_DEFINITIONS,
  });
});

// GET /api/ai/history — fetch user's stored AI conversation history
router.get('/history', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { data: conv, error } = await supabase
      .from('ai_conversations')
      .select('id, messages, language, updated_at')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[AI HISTORY FETCH ERROR]', error.message);
      return res.json({ messages: [], conversationId: null });
    }

    return res.json({
      messages: conv?.messages || [],
      conversationId: conv?.id || null,
      updatedAt: conv?.updated_at || null,
    });
  } catch (err) {
    console.error('[AI HISTORY ERROR]', err.message);
    return res.status(500).json({ error: 'Failed to fetch conversation history.' });
  }
});

// DELETE /api/ai/history — clear user's AI conversation history
router.delete('/history', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    await supabase
      .from('ai_conversations')
      .delete()
      .eq('user_id', userId);

    return res.json({ success: true, message: 'Conversation history cleared.' });
  } catch (err) {
    console.error('[AI HISTORY CLEAR ERROR]', err.message);
    return res.status(500).json({ error: 'Failed to clear conversation history.' });
  }
});

// POST /api/ai/chat — send a message to the AI assistant
router.post('/chat', sanitizeAIInput, async (req, res) => {
  try {
    const { message, history = [], lat, lon } = req.body;
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    // Check if an eligible provider is active
    const activeAiService = getAiService(req);
    if (!activeAiService.isAvailable()) {
      const status = activeAiService.getStatus();
      return res.status(503).json({
        error: `Live AI service is currently unavailable. ${status.configurationIssue || 'No active AI provider configured.'}`,
        status: 'unavailable',
        selectedProvider: status.selectedProvider,
        available: false,
        isDemonstration: false,
        liveAiEnabled: false,
      });
    }

    const userId = req.user?.id;

    // 1. Build FarmerContextDocument from database
    const contextDoc = await buildContextDocument(userId);

    // 2. Retrieve farmer profile details if available
    let farmerProfile = null;
    if (userId) {
      const { data: prof } = await supabase
        .from('farmer_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      farmerProfile = prof;
    }

    // 3. Query Understanding & Selective Ground Truth Context Retrieval
    const queryContext = await analyzeAndFetchContext({
      message: message.trim(),
      userId,
      lat,
      lon,
    });

    // 4. Delegate to the active AI provider
    const aiResult = await activeAiService.chat({
      contextDocument: contextDoc,
      message: message.trim(),
      history,
      language: req.user?.language || 'en',
      farmerProfile,
      userId,
      groundingData: queryContext.groundingData,
      sources: queryContext.sources,
      followUps: queryContext.followUps,
      followUpNeeded: queryContext.followUpNeeded,
    });

    const responseText = aiResult.reply;
    const finalGroundingData = aiResult.groundingData || queryContext.groundingData || {};
    const finalSources = aiResult.sources || queryContext.sources || [];
    const finalFollowUps = aiResult.followUps || queryContext.followUps || [];

    // 5. Save/update conversation thread in database
    const nowIso = new Date().toISOString();
    const newUserMsg = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: message.trim(),
      timestamp: nowIso,
    };
    const newAiMsg = {
      id: `ai_${Date.now()}`,
      sender: 'ai',
      text: responseText,
      timestamp: nowIso,
      groundingData: finalGroundingData,
      sources: finalSources,
      followUps: finalFollowUps,
    };

    try {
      const { data: existingConv } = await supabase
        .from('ai_conversations')
        .select('id, messages')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      let updatedMessages = [];
      if (existingConv && Array.isArray(existingConv.messages)) {
        updatedMessages = [...existingConv.messages, newUserMsg, newAiMsg];
        await supabase
          .from('ai_conversations')
          .update({
            messages: updatedMessages,
            updated_at: nowIso,
          })
          .eq('id', existingConv.id);
      } else {
        updatedMessages = [newUserMsg, newAiMsg];
        await supabase
          .from('ai_conversations')
          .insert({
            user_id: userId,
            messages: updatedMessages,
            language: req.user?.language || 'en',
            updated_at: nowIso,
          });
      }

      // 6. Asynchronously update topic memory summary (non-blocking)
      updateTopicMemory(userId, message.slice(0, 100)).catch(() => {});

      return res.json({
        reply: responseText,
        messages: updatedMessages,
        groundingData: finalGroundingData,
        sources: finalSources,
        followUps: finalFollowUps,
        provider: aiResult.provider,
        isMock: aiResult.isMock,
        isDemonstration: aiResult.isDemonstration,
        mode: aiResult.mode || (aiResult.isMock ? 'demonstration' : 'live'),
      });
    } catch (dbErr) {
      console.warn('[AI CHAT DB SAVE WARNING]', dbErr.message);
      return res.json({
        reply: responseText,
        groundingData: finalGroundingData,
        sources: finalSources,
        followUps: finalFollowUps,
        provider: aiResult.provider,
        isMock: aiResult.isMock,
        isDemonstration: aiResult.isDemonstration,
        mode: aiResult.mode || (aiResult.isMock ? 'demonstration' : 'live'),
      });
    }
  } catch (err) {
    console.error('[AI CHAT ERROR]', err.message);
    const status = err.statusCode || (err.code === 'AI_UNAVAILABLE' ? 503 : 500);
    return res.status(status).json({ error: err.message || 'AI Assistant error' });
  }
});

// POST /api/ai/crop-disease — analyse crop disease
router.post('/crop-disease', async (req, res) => {
  try {
    const activeAiService = getAiService(req);
    if (!activeAiService.isAvailable()) {
      const status = activeAiService.getStatus();
      return res.status(503).json({
        error: `Crop disease analysis is currently unavailable. ${status.configurationIssue || 'No active AI provider configured.'}`,
        status: 'unavailable',
      });
    }

    const { cropType, language } = req.body;
    const result = await activeAiService.analyseCropDisease({
      cropType: cropType || 'Crop',
      language: language || req.user?.language || 'en',
    });

    return res.json(result);
  } catch (err) {
    console.error('[CROP DISEASE ERROR]', err.message);
    const status = err.statusCode || 500;
    return res.status(status).json({ error: err.message || 'Crop disease analysis error' });
  }
});

// GET /api/ai/proactive-insight — fetch dashboard proactive insight
router.get('/proactive-insight', async (req, res) => {
  try {
    const userId = req.user?.id;
    const contextDoc = await buildContextDocument(userId);
    const result = await getAiService(req).getProactiveInsight({
      contextDocument: contextDoc,
      language: req.user?.language || 'en',
    });
    return res.json(result);
  } catch (err) {
    console.error('[PROACTIVE INSIGHT ERROR]', err.message);
    return res.status(500).json({ error: 'Failed to generate proactive insight.' });
  }
});

module.exports = router;
