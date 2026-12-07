/**
 * Consultant routes — profile, discovery, application, reviews.
 */
const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const { createClient } = require('@supabase/supabase-js');
const { normalizeDistrictQuery } = require('../services/weather.service');

let defaultSupabase = null;
function getSupabaseClient(req) {
  if (req?.app?.locals?.supabase) {
    return req.app.locals.supabase;
  }
  if (!defaultSupabase && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    defaultSupabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );
  }
  return defaultSupabase;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function enrichConsultantWithMeta(profile, userMetaMap) {
  const meta = userMetaMap.get(profile.user_id) || {};
  return {
    ...profile,
    qualification: meta.qualification || null,
    state: meta.state || null,
    district: meta.district || null,
    crop_expertise: Array.isArray(meta.crop_expertise) ? meta.crop_expertise : [],
  };
}

// Public (authenticated) — list verified consultants with optional filters
// GET /api/consultant/list?state=&district=&specialization=&crop=&language=&q=
router.get('/list', async (req, res) => {
  try {
    const supabase = getSupabaseClient(req);
    const { data: consultants, error } = await supabase
      .from('consultant_profiles')
      .select(
        'user_id, name, bio, specializations, languages, experience_years, profile_photo_url, verification_status, rating, review_count, verified_at'
      )
      .eq('verification_status', 'verified')
      .is('deleted_at', null);

    if (error) {
      console.error('[CONSULTANT LIST ERROR]', error.message);
      return res.status(500).json({ error: 'Failed to retrieve verified consultants.' });
    }

    // Enrich with consultant location/qualification metadata from auth.users
    const userMetaMap = new Map();
    if (Array.isArray(consultants) && consultants.length > 0 && supabase.auth?.admin?.listUsers) {
      try {
        const { data: usersData } = await supabase.auth.admin.listUsers();
        for (const u of usersData?.users || []) {
          if (u.user_metadata) {
            userMetaMap.set(u.id, u.user_metadata);
          }
        }
      } catch (_metaErr) {
        // Non-fatal: continue with base consultant_profiles fields
      }
    }

    let results = (consultants || []).map((c) => enrichConsultantWithMeta(c, userMetaMap));

    const stateFilter = typeof req.query.state === 'string' ? req.query.state.trim().toLowerCase() : '';
    const districtFilter = typeof req.query.district === 'string' ? normalizeDistrictQuery(req.query.district) : '';
    const specFilter = typeof req.query.specialization === 'string' ? req.query.specialization.trim().toLowerCase() : '';
    const cropFilter = typeof req.query.crop === 'string' ? req.query.crop.trim().toLowerCase() : '';
    const langFilter = typeof req.query.language === 'string' ? req.query.language.trim().toLowerCase() : '';
    const nameFilter = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    if (stateFilter) {
      results = results.filter((c) => (c.state || '').toLowerCase() === stateFilter);
    }
    if (districtFilter) {
      results = results.filter(
        (c) => normalizeDistrictQuery(c.district || '') === districtFilter
      );
    }
    if (specFilter) {
      results = results.filter(
        (c) =>
          Array.isArray(c.specializations) &&
          c.specializations.some((s) => String(s).toLowerCase().includes(specFilter))
      );
    }
    if (cropFilter) {
      results = results.filter(
        (c) =>
          (Array.isArray(c.crop_expertise) &&
            c.crop_expertise.some((cr) => String(cr).toLowerCase().includes(cropFilter))) ||
          (c.bio && c.bio.toLowerCase().includes(cropFilter))
      );
    }
    if (langFilter) {
      results = results.filter(
        (c) =>
          Array.isArray(c.languages) &&
          c.languages.some((l) => String(l).toLowerCase() === langFilter)
      );
    }
    if (nameFilter) {
      results = results.filter((c) => (c.name || '').toLowerCase().includes(nameFilter));
    }

    return res.json({ consultants: results });
  } catch (err) {
    console.error('[CONSULTANT LIST EXCEPTION]', err.message);
    return res.status(500).json({ error: 'Failed to retrieve verified consultants.' });
  }
});

// Protected — get current user's own consultant application/profile
// GET /api/consultant/me
router.get('/me', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const supabase = getSupabaseClient(req);
    const { data: profile, error } = await supabase
      .from('consultant_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch your consultant application.' });
    }

    return res.json({ application: profile || null });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to fetch your consultant application.' });
  }
});

// Protected — apply as an agricultural consultant (always created as 'pending')
// POST /api/consultant/apply
router.post('/apply', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ error: 'Unauthorized' });

    const {
      name,
      qualification,
      state,
      district,
      specializations,
      crop_expertise,
      languages,
      experience_years,
      bio,
    } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanQual = typeof qualification === 'string' ? qualification.trim() : '';
    const cleanState = typeof state === 'string' ? state.trim() : '';
    const cleanDistrict = typeof district === 'string' ? district.trim() : '';

    if (!cleanName || !cleanQual || !cleanState || !cleanDistrict) {
      return res.status(400).json({
        error: 'Full name, qualification, state, and district are required.',
      });
    }

    const specList = Array.isArray(specializations)
      ? specializations.map((s) => String(s).trim()).filter(Boolean)
      : [];
    if (specList.length === 0) {
      return res.status(400).json({
        error: 'At least one area of specialization is required.',
      });
    }

    const cropList = Array.isArray(crop_expertise)
      ? crop_expertise.map((c) => String(c).trim()).filter(Boolean)
      : [];
    const langList = Array.isArray(languages) && languages.length > 0
      ? languages.map((l) => String(l).trim()).filter(Boolean)
      : ['en'];
    const expYears = Math.max(0, Math.min(70, Number(experience_years) || 0));

    const supabase = getSupabaseClient(req);

    // Security: Never allow frontend to set verification_status to 'verified'.
    // All applications strictly start as 'pending' and require admin approval.
    const { data: application, error } = await supabase
      .from('consultant_profiles')
      .upsert(
        {
          user_id: userId,
          name: cleanName,
          bio: typeof bio === 'string' ? bio.trim() : '',
          specializations: specList,
          languages: langList,
          experience_years: expYears,
          verification_status: 'pending',
          verified_at: null,
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    if (supabase.auth?.admin?.updateUserById) {
      try {
        await supabase.auth.admin.updateUserById(userId, {
          user_metadata: {
            qualification: cleanQual,
            state: cleanState,
            district: cleanDistrict,
            crop_expertise: cropList,
          },
        });
      } catch (_metaErr) {
        // Non-fatal if metadata update fails in mock/restricted environments
      }
    }

    return res.status(201).json({
      message: 'Application submitted. It will appear in the directory once verified by an administrator.',
      application: {
        ...application,
        qualification: cleanQual,
        state: cleanState,
        district: cleanDistrict,
        crop_expertise: cropList,
      },
    });
  } catch (err) {
    console.error('[CONSULTANT APPLY ERROR]', err.message);
    return res.status(500).json({ error: 'Failed to submit consultant application.' });
  }
});

// Public — get single verified consultant public profile
// GET /api/consultant/:id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: 'Invalid consultant ID.' });
    }

    const supabase = getSupabaseClient(req);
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

// Protected — consultant updates their own profile (cannot self-verify)
// PUT /api/consultant/profile
router.put('/profile', requireRole('consultant'), async (req, res) => {
  try {
    const { name, bio, specializations, languages, experience_years, profile_photo_url } = req.body || {};

    const profileData = {
      user_id: req.user.id,
      name,
      bio,
      specializations: Array.isArray(specializations) ? specializations : [],
      languages: Array.isArray(languages) ? languages : [],
      experience_years: experience_years !== undefined ? Number(experience_years) : 0,
      profile_photo_url,
    };

    const supabase = getSupabaseClient(req);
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
    const { appointment_id, consultant_id, rating, review_text } = req.body || {};

    if (!appointment_id || !consultant_id || !rating) {
      return res.status(400).json({ error: 'appointment_id, consultant_id, and rating are required.' });
    }

    const ratingVal = Number(rating);
    if (isNaN(ratingVal) || ratingVal < 1 || ratingVal > 5) {
      return res.status(400).json({ error: 'Rating must be an integer between 1 and 5.' });
    }

    const supabase = getSupabaseClient(req);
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
