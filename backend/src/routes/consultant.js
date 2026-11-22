/**
 * Consultant routes — profile, discovery, reviews.
 */
const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Public — list verified consultants (farmer can browse)
// GET /api/consultant/list
router.get('/list', async (req, res) => {
  try {
    const { data: consultants, error } = await supabase
      .from('consultant_profiles')
      .select('*')
      .eq('verification_status', 'verified');

    if (error) {
      return res.json({ consultants: [], status: 'no_consultants' });
    }

    return res.json({ consultants: consultants || [] });
  } catch (_err) {
    return res.json({ consultants: [], status: 'no_consultants' });
  }
});

// Public — get single consultant public profile
// GET /api/consultant/:id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { data: consultant, error } = await supabase
      .from('consultant_profiles')
      .select('*')
      .eq('user_id', id)
      .maybeSingle();

    if (error || !consultant) {
      return res.status(404).json({ error: 'Consultant not found.' });
    }

    if (consultant.verification_status !== 'verified') {
      return res.status(403).json({ error: 'Consultant profile is not verified.' });
    }

    return res.json({ consultant });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to fetch consultant profile.' });
  }
});

// Protected — consultant updates their own profile
// PUT /api/consultant/profile
router.put('/profile', requireRole('consultant'), async (req, res) => {
  try {
    const { name, bio, specializations, languages, experience_years, profile_photo_url } = req.body;

    const profileData = {
      user_id: req.user.id,
      name,
      bio,
      specializations: Array.isArray(specializations) ? specializations : [],
      languages: Array.isArray(languages) ? languages : [],
      experience_years: experience_years !== undefined ? Number(experience_years) : 0,
      profile_photo_url,
    };

    const { data: updated, error } = await supabase
      .from('consultant_profiles')
      .upsert(profileData, { onConflict: 'user_id' })
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    return res.json({ profile: updated });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to update consultant profile.' });
  }
});

// Protected — farmer submits review after completed appointment
// POST /api/consultant/reviews
router.post('/reviews', requireRole('farmer'), async (req, res) => {
  try {
    const { appointment_id, consultant_id, rating, review_text } = req.body;

    if (!appointment_id || !consultant_id || !rating) {
      return res.status(400).json({ error: 'appointment_id, consultant_id, and rating are required.' });
    }

    const ratingVal = Number(rating);
    if (isNaN(ratingVal) || ratingVal < 1 || ratingVal > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }

    // Validate appointment completed & matching farmer_id and consultant_id
    const { data: appointment, error: apptErr } = await supabase
      .from('appointments')
      .select('*')
      .eq('id', appointment_id)
      .eq('farmer_id', req.user.id)
      .eq('consultant_id', consultant_id)
      .maybeSingle();

    if (apptErr || !appointment) {
      return res.status(400).json({
        error: 'Valid completed appointment record not found for this farmer and consultant.',
      });
    }

    if (appointment.status !== 'completed') {
      return res.status(400).json({
        error: 'Appointment status must be completed before leaving a review.',
      });
    }

    // Insert review into consultant_reviews
    const newReview = {
      appointment_id,
      farmer_id: req.user.id,
      consultant_id,
      rating: ratingVal,
      review_text: review_text || '',
    };

    const { data: review, error: reviewErr } = await supabase
      .from('consultant_reviews')
      .insert(newReview)
      .select('*')
      .single();

    if (reviewErr) {
      return res.status(400).json({ error: reviewErr.message });
    }

    return res.status(201).json({ review });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to submit consultant review.' });
  }
});

module.exports = router;
