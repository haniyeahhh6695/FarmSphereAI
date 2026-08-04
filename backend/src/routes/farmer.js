/**
 * Farmer profile routes.
 * All routes require authentication + farmer role.
 */
const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');

router.use(requireRole('farmer'));

// GET /api/farmer/profile
router.get('/profile', async (req, res) => {
  // TODO: fetch farmer_profiles where user_id = req.user.id
  res.status(501).json({ message: 'Not implemented yet' });
});

// PUT /api/farmer/profile
router.put('/profile', async (req, res) => {
  // TODO: validate and upsert farmer_profiles
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/farmer/dashboard-summary — aggregated data for Today's Farm Summary card
router.get('/dashboard-summary', async (req, res) => {
  // TODO: compose weather (cached) + crop health score + active alert + upcoming scheme
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/farmer/crop-health
router.get('/crop-health', async (req, res) => {
  // TODO: return latest crop_health_scores entry for farmer
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/farmer/nearby — district-aggregated insights
router.get('/nearby', async (req, res) => {
  // TODO: query district_insights for farmer's district
  // Never expose individual farmer data
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/farmer/connections — Ask Nearby Farmer connections
router.get('/connections', async (req, res) => {
  // TODO: fetch farmer_connections where requester_id or receiver_id = user.id
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/farmer/connections — request connection with nearby farmer
router.post('/connections', async (req, res) => {
  // TODO: check same district + shared crop before allowing connection
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
