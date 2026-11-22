const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

router.use(requireRole('farmer'));

// GET /api/farmer/profile
router.get('/profile', async (req, res) => {
  try {
    const { data: profile, error } = await supabase
      .from('farmer_profiles')
      .select('*')
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (error) {
      return res.json({ profile: null, status: 'unmigrated' });
    }
    return res.json({ profile: profile || null });
  } catch (err) {
    return res.json({ profile: null, status: 'unmigrated' });
  }
});

// PUT /api/farmer/profile
router.put('/profile', async (req, res) => {
  try {
    const { name, state, district, land_size_acres, primary_crops, soil_type, farm_photo_url } = req.body;
    const { data: profile, error } = await supabase
      .from('farmer_profiles')
      .upsert({
        user_id: req.user.id,
        name,
        state,
        district,
        land_size_acres,
        primary_crops,
        soil_type,
        farm_photo_url
      }, { onConflict: 'user_id' })
      .select()
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    return res.json({ profile });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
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
