/**
 * Secure messaging routes.
 * Real-time delivery via Supabase Realtime (client subscribes directly).
 * This REST API handles creation and history retrieval.
 */
const express = require('express');
const router = express.Router();

// GET /api/messages/:conversationPartnerId — message history with a user
router.get('/:partnerId', async (req, res) => {
  // TODO: fetch messages where (sender=me AND receiver=partner) OR (sender=partner AND receiver=me)
  // TODO: mark messages as read
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/messages — send a message
router.post('/', async (req, res) => {
  // TODO: validate receiver exists and messaging is allowed (connection accepted)
  // TODO: insert message — Supabase Realtime delivers to client automatically
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/messages — list all conversations (inbox preview)
router.get('/', async (req, res) => {
  // TODO: return latest message per conversation partner
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
