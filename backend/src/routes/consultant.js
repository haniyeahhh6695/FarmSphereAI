/**
 * Consultant routes — profile, discovery, application, reviews.
 */
const express = require('express');
const router = express.Router();
const { requireRole } = require('../middleware/auth');
const { createClient } = require('@supabase/supabase-js');
const { normalizeDistrictQuery, INDIAN_DISTRICT_COORDINATES } = require('../services/weather.service');
const farmerContextService = require('../services/farmer-context.service');
const { getOfficialExtensionSupport } = require('../services/hub/official-extension.directory');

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

const CONCERN_TO_SPECIALIZATIONS = {
  'crop disease': ['crop protection', 'ipm', 'plant pathology', 'disease'],
  'pest management': ['crop protection', 'ipm', 'pest', 'entomology'],
  'soil health': ['soil health', 'nutrient', 'soil science'],
  'fertilizer and nutrients': ['soil health', 'nutrient', 'fertilizer'],
  'irrigation': ['irrigation', 'water management', 'micro-irrigation'],
  'crop cultivation': ['seed', 'crop planning', 'agronomy', 'cultivation'],
  'horticulture': ['horticulture', 'plantation', 'fruit', 'vegetable'],
  'agricultural planning': ['seed', 'crop planning', 'agronomy', 'post-harvest'],
  'organic farming': ['organic'],
  'harvest & storage': ['post-harvest', 'storage'],
};

function distanceKmBetweenDistricts(distA, distB) {
  const keyA = normalizeDistrictQuery(distA);
  const keyB = normalizeDistrictQuery(distB);
  const coordA = INDIAN_DISTRICT_COORDINATES[keyA];
  const coordB = INDIAN_DISTRICT_COORDINATES[keyB];
  if (!coordA || !coordB) return null;

  const dLat = (coordB.lat - coordA.lat) * (Math.PI / 180);
  const dLon = (coordB.lon - coordA.lon) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(coordA.lat * (Math.PI / 180)) *
      Math.cos(coordB.lat * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(6371 * c);
}

// Protected — automatic consultant recommendations based on farmer profile & concern
// GET /api/consultant/recommended?concern=&crop=&state=&district=&language=&q=
router.get('/recommended', async (req, res) => {
  try {
    const supabase = getSupabaseClient(req);
    const userId = req.user?.id;

    // 1. Load farmer profile defaults if authenticated
    let profile = null;
    if (userId) {
      try {
        profile = await farmerContextService.getFarmerProfile(userId);
      } catch (_err) {
        profile = null;
      }
    }

    const farmerState =
      (typeof req.query.state === 'string' && req.query.state.trim()) ||
      profile?.state ||
      '';
    const rawDistrict =
      (typeof req.query.district === 'string' && req.query.district.trim()) ||
      profile?.district ||
      '';
    const farmerDistrict = normalizeDistrictQuery(rawDistrict);
    const farmerCrop =
      (typeof req.query.crop === 'string' && req.query.crop.trim()) ||
      (Array.isArray(profile?.primaryCrops) && profile.primaryCrops[0]) ||
      '';
    const farmerConcern =
      typeof req.query.concern === 'string' ? req.query.concern.trim() : '';
    const farmerLang =
      (typeof req.query.language === 'string' && req.query.language.trim()) ||
      req.user?.language ||
      'en';
    const optionalName =
      typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const rawScope =
      typeof req.query.scope === 'string' ? req.query.scope.trim().toLowerCase() : '';
    const scope = ['district', 'nearby', 'state', 'all'].includes(rawScope)
      ? rawScope
      : farmerState
      ? 'state'
      : 'all';

    // 2. Fetch ONLY administrator-verified, non-deleted consultants
    const { data: consultants, error } = await supabase
      .from('consultant_profiles')
      .select(
        'user_id, name, bio, specializations, languages, experience_years, profile_photo_url, verification_status, rating, review_count, verified_at'
      )
      .eq('verification_status', 'verified')
      .is('deleted_at', null);

    if (error) {
      console.error('[CONSULTANT RECOMMENDED ERROR]', error.message);
      return res.status(500).json({ error: 'Failed to retrieve recommended consultants.' });
    }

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
        // Non-fatal
      }
    }

    let candidates = (consultants || []).map((c) => enrichConsultantWithMeta(c, userMetaMap));

    if (optionalName) {
      candidates = candidates.filter((c) =>
        (c.name || '').toLowerCase().includes(optionalName)
      );
    }

    const concernKey = farmerConcern.toLowerCase();
    const concernKeywords = CONCERN_TO_SPECIALIZATIONS[concernKey] || (concernKey ? [concernKey] : []);
    const cleanCropLower = farmerCrop.toLowerCase().split('(')[0].trim();

    const scored = candidates.map((c) => {
      let score = 0;
      const reasons = [];
      let matchScope = 'national';

      // 1. Concern / Specialization match (+40)
      if (concernKeywords.length > 0 && Array.isArray(c.specializations)) {
        const matchedSpec = c.specializations.find((s) =>
          concernKeywords.some((kw) => String(s).toLowerCase().includes(kw))
        );
        if (matchedSpec) {
          score += 40;
          reasons.push(`Matches your concern (${matchedSpec})`);
        }
      }

      // 2. Crop expertise match (+30)
      if (cleanCropLower) {
        const hasCrop =
          (Array.isArray(c.crop_expertise) &&
            c.crop_expertise.some((cr) => String(cr).toLowerCase().includes(cleanCropLower))) ||
          (c.bio && c.bio.toLowerCase().includes(cleanCropLower));
        if (hasCrop) {
          score += 30;
          reasons.push(`Experience with ${farmerCrop}`);
        }
      }

      // 3. Location matching (exact district > nearby district <=150km > same state)
      const cDistrictNorm = normalizeDistrictQuery(c.district || '');
      const cStateLower = (c.state || '').toLowerCase();
      const fStateLower = farmerState.toLowerCase();

      if (farmerDistrict && cDistrictNorm && cDistrictNorm === farmerDistrict) {
        score += 25;
        matchScope = 'exact_district';
        reasons.push(`Based in your district (${c.district}, ${c.state || ''})`.replace(/, \)/, ')'));
      } else if (farmerDistrict && cDistrictNorm) {
        const distKm = distanceKmBetweenDistricts(farmerDistrict, cDistrictNorm);
        if (distKm !== null && distKm <= 220) {
          score += 15;
          matchScope = 'nearby_district';
          reasons.push(`Nearby district (~${distKm} km away in ${c.district}${c.state ? `, ${c.state}` : ''})`);
        } else if (fStateLower && cStateLower === fStateLower) {
          score += 10;
          matchScope = 'same_state';
          reasons.push(`Available in your state (${c.state})`);
        }
      } else if (fStateLower && cStateLower === fStateLower) {
        score += 10;
        matchScope = 'same_state';
        reasons.push(`Available in your state (${c.state})`);
      }

      // 4. Language compatibility (+10)
      if (
        farmerLang &&
        Array.isArray(c.languages) &&
        c.languages.some((l) => String(l).toLowerCase() === farmerLang.toLowerCase())
      ) {
        score += 10;
        reasons.push(`Speaks your preferred language (${farmerLang.toUpperCase()})`);
      }

      if (reasons.length === 0) {
        reasons.push('Administrator-verified agricultural expert');
      }

      return {
        ...c,
        recommendationScore: score,
        matchScope,
        recommendationReasons: reasons,
      };
    });

    scored.sort((a, b) => {
      if (b.recommendationScore !== a.recommendationScore) {
        return b.recommendationScore - a.recommendationScore;
      }
      return (b.experience_years || 0) - (a.experience_years || 0);
    });

    // Apply geographic scope filter (narrow or expand)
    let scoped = scored;
    if (scope === 'district' && farmerDistrict) {
      scoped = scored.filter((c) => c.matchScope === 'exact_district');
    } else if (scope === 'nearby' && farmerDistrict) {
      scoped = scored.filter(
        (c) => c.matchScope === 'exact_district' || c.matchScope === 'nearby_district'
      );
    } else if (scope === 'state' && farmerState) {
      const fStateLower = farmerState.toLowerCase();
      scoped = scored.filter(
        (c) =>
          c.matchScope === 'exact_district' ||
          c.matchScope === 'nearby_district' ||
          c.matchScope === 'same_state' ||
          (c.state || '').toLowerCase() === fStateLower
      );
    }

    const officialSupport = getOfficialExtensionSupport({
      state: farmerState,
      district: rawDistrict,
    });

    return res.json({
      recommendations: scoped,
      totalVerifiedCount: scored.length,
      scope,
      farmerContext: {
        state: farmerState || null,
        district: rawDistrict || null,
        primaryCrop: farmerCrop || null,
        concern: farmerConcern || null,
        language: farmerLang || 'en',
      },
      officialSupport,
      officialReferrals: officialSupport.nationalSupport,
    });
  } catch (err) {
    console.error('[CONSULTANT RECOMMENDED EXCEPTION]', err.message);
    return res.status(500).json({ error: 'Failed to load consultant recommendations.' });
  }
});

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
