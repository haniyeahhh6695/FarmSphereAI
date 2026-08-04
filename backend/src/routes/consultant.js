/**
 * Consultant routes — profile, discovery, reviews.
 */
const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');

// Public — list verified consultants (farmer can browse)
// GET /api/consultant/list
router.get('/list', async (req, res) => {
  // TODO: query consultant_profiles where verification_status = 'verified'
  // Support: ?specialty=&language=&district=&sort=rating
  res.status(501).json({ message: 'Not implemented yet' });
});

// Public — get single consultant public profile
// GET /api/consultant/:id
router.get('/:id', async (req, res) => {
  // TODO: fetch verified consultant profile + latest reviews
  res.status(501).json({ message: 'Not implemented yet' });
});

// Protected — consultant updates their own profile
router.put('/profile', requireRole('consultant'), async (req, res) => {
  // TODO: upsert consultant_profiles for req.user.id
  res.status(501).json({ message: 'Not implemented yet' });
});

// Protected — farmer submits review after completed appointment
router.post('/reviews', requireRole('farmer'), async (req, res) => {
  // TODO: validate appointment is completed + farmer was participant
  // TODO: insert consultant_reviews
  // TODO: recalculate and update consultant_profiles.rating + review_count
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
