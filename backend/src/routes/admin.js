/**
 * Admin-only routes.
 */
const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');

router.use(requireRole('admin'));

// GET /api/admin/users
router.get('/users', async (req, res) => {
  // TODO: paginated list of all users with filters (role, status, district)
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/admin/consultants/pending
router.get('/consultants/pending', async (req, res) => {
  // TODO: list consultants where verification_status = 'pending'
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/admin/consultants/:id/verify
router.post('/consultants/:id/verify', async (req, res) => {
  // TODO: update verification_status to 'verified'
  // TODO: write audit_log entry
  // TODO: send notification to consultant
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/admin/consultants/:id/suspend
router.post('/consultants/:id/suspend', async (req, res) => {
  // TODO: update verification_status to 'suspended'
  // TODO: write audit_log entry
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/admin/analytics
router.get('/analytics', async (req, res) => {
  // TODO: aggregate platform stats: active users, appointments, scheme enrollments
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
