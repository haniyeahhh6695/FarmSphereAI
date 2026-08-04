/**
 * Notification routes.
 */
const express = require('express');
const router = express.Router();

// GET /api/notifications — get my notifications
router.get('/', async (req, res) => {
  // TODO: fetch notifications for req.user.id, ordered by created_at DESC
  // TODO: support ?unread_only=true
  res.status(501).json({ message: 'Not implemented yet' });
});

// PATCH /api/notifications/:id/read — mark as read
router.patch('/:id/read', async (req, res) => {
  // TODO: update notifications.is_read = true
  res.status(501).json({ message: 'Not implemented yet' });
});

// PATCH /api/notifications/read-all
router.patch('/read-all', async (req, res) => {
  // TODO: mark all user's notifications as read
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
