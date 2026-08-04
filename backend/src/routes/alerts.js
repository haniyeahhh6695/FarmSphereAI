/**
 * Emergency district alert routes.
 */
const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');

// GET /api/alerts — active alerts for farmer's district (farmer + public)
router.get('/', async (req, res) => {
  // TODO: if authenticated, filter by req.user's district
  // TODO: if not authenticated, return all active alerts
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/alerts — create new alert (admin only)
router.post('/', requireRole('admin'), async (req, res) => {
  // TODO: validate alert data (type, districts/states, message, expiry)
  // TODO: insert district_alerts
  // TODO: create notifications for all farmers in target districts
  // TODO: write audit_log entry
  res.status(501).json({ message: 'Not implemented yet' });
});

// PATCH /api/alerts/:id/deactivate — deactivate alert (admin only)
router.patch('/:id/deactivate', requireRole('admin'), async (req, res) => {
  // TODO: set is_active = false
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
