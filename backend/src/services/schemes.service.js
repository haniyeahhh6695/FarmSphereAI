/**
 * Government Schemes Service.
 *
 * Queries `government_schemes` from Supabase and combines with the curated
 * source-grounded Central & Karnataka schemes dataset.
 * Never fabricates scheme records or guarantees eligibility/approval.
 */
const { createClient } = require('@supabase/supabase-js');
const { VERIFIED_SCHEMES_DATASET } = require('./hub/schemes.dataset');
const { normalizeDistrictQuery } = require('./weather.service');

let defaultSupabase = null;
function getSupabaseClient(customClient) {
  if (customClient) return customClient;
  if (!defaultSupabase) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (url && key) {
      defaultSupabase = createClient(url, key);
    }
  }
  return defaultSupabase;
}

function matchesState(scheme, stateFilter) {
  if (!stateFilter) return true;
  const states = scheme.applicable_states;
  if (!Array.isArray(states) || states.length === 0) return true;
  const lower = stateFilter.toLowerCase().trim();
  return states.some(
    (s) =>
      String(s).toLowerCase() === 'all india' ||
      String(s).toLowerCase() === lower
  );
}

function matchesDistrict(scheme, districtFilter) {
  if (!districtFilter) return true;
  const districts = scheme.applicable_districts;
  if (!Array.isArray(districts) || districts.length === 0) return true;
  const norm = normalizeDistrictQuery(districtFilter);
  return districts.some((d) => normalizeDistrictQuery(d) === norm);
}

function matchesCrop(scheme, cropFilter) {
  if (!cropFilter) return true;
  const crops = scheme.applicable_crops;
  if (!Array.isArray(crops) || crops.length === 0) return true;
  const lower = cropFilter.toLowerCase().trim().split('(')[0].trim();
  return crops.some((c) => {
    const lc = String(c).toLowerCase();
    return lc === 'all crops' || lc.includes(lower) || lower.includes(lc.split('(')[0].trim());
  });
}

function matchesCategory(scheme, categoryFilter) {
  if (!categoryFilter) return true;
  const lower = categoryFilter.toLowerCase().trim();
  const focusList = Array.isArray(scheme.focus_categories) ? scheme.focus_categories : [];
  if (
    focusList.some(
      (f) => String(f).toLowerCase().includes(lower) || lower.includes(String(f).toLowerCase())
    )
  ) {
    return true;
  }
  const haystack = `${scheme.title || ''} ${scheme.description || ''}`.toLowerCase();
  return haystack.includes(lower);
}

async function getAllSchemes(
  language = 'en',
  state = null,
  crop = null,
  customSupabase = null,
  options = {}
) {
  const district = options?.district || null;
  const category = options?.category || null;
  const includeCurated = options?.includeCurated !== false;

  const supabase = getSupabaseClient(customSupabase);
  let dbSchemes = [];
  let dbStatus = 'ok';
  let dbError = null;

  if (!supabase) {
    dbStatus = 'unavailable';
    dbError = 'Supabase client is not configured.';
  } else {
    try {
      const { data, error } = await supabase
        .from('government_schemes')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error) {
        dbStatus = 'error';
        dbError = error.message;
      } else {
        dbSchemes = (data || []).map((s) => ({
          ...s,
          source_name: s.source_name || 'FarmSphere Government Schemes Database',
          source_url: s.scheme_url || null,
          last_verified_date: s.created_at ? String(s.created_at).slice(0, 10) : null,
          record_origin: 'database',
        }));
      }
    } catch (err) {
      dbStatus = 'error';
      dbError = err.message;
    }
  }

  const combined = [...dbSchemes];
  if (includeCurated) {
    const existingTitles = new Set(combined.map((s) => String(s.title || '').toLowerCase()));
    for (const curated of VERIFIED_SCHEMES_DATASET) {
      if (!existingTitles.has(curated.title.toLowerCase())) {
        combined.push({ ...curated, record_origin: 'verified_dataset' });
      }
    }
  }

  const filtered = combined.filter(
    (s) =>
      matchesState(s, state) &&
      matchesDistrict(s, district) &&
      matchesCrop(s, crop) &&
      matchesCategory(s, category)
  );

  // Rank state-specific and district-specific schemes ahead of All-India schemes
  filtered.sort((a, b) => {
    const aSpec =
      (Array.isArray(a.applicable_districts) && a.applicable_districts.length > 0 ? 2 : 0) +
      (Array.isArray(a.applicable_states) && !a.applicable_states.includes('All India') ? 1 : 0);
    const bSpec =
      (Array.isArray(b.applicable_districts) && b.applicable_districts.length > 0 ? 2 : 0) +
      (Array.isArray(b.applicable_states) && !b.applicable_states.includes('All India') ? 1 : 0);
    return bSpec - aSpec;
  });

  const stateExclusiveCount = filtered.filter(
    (s) =>
      s.jurisdiction_type === 'state' ||
      (Array.isArray(s.applicable_states) &&
        s.applicable_states.length > 0 &&
        !s.applicable_states.includes('All India'))
  ).length;

  const stateSpecificAvailable = !state || stateExclusiveCount > 0;
  const stateCoverageNotice =
    state && stateExclusiveCount === 0
      ? 'State-specific verified scheme information is not currently available for this location.'
      : null;

  return {
    schemes: filtered,
    dbStatus,
    dbError,
    language,
    stateSpecificAvailable,
    stateCoverageNotice,
    filtersApplied: { state, district, crop, category },
    disclaimer:
      'Eligibility, benefit amounts, and application deadlines are governed solely by official central/state government notifications. FarmSphere does not guarantee eligibility or approval.',
  };
}

async function getRecommendedSchemes(farmerProfile, customSupabase = null) {
  const state = farmerProfile?.state || null;
  const district = farmerProfile?.district || null;
  const primaryCrops = Array.isArray(farmerProfile?.primary_crops)
    ? farmerProfile.primary_crops
    : [];
  const firstCrop = primaryCrops[0] || null;
  const language = farmerProfile?.language || 'en';

  return getAllSchemes(language, state, firstCrop, customSupabase, { district });
}

module.exports = {
  getAllSchemes,
  getRecommendedSchemes,
  VERIFIED_SCHEMES_DATASET,
};
