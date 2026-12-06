/**
 * Government Schemes Service.
 *
 * Queries `government_schemes` from Supabase and attaches official government
 * portal attribution. Never guarantees eligibility or approval.
 */
const { createClient } = require('@supabase/supabase-js');

const OFFICIAL_PORTAL_REFERENCES = [
  {
    id: 'ref-pm-kisan',
    title: 'PM-KISAN (Pradhan Mantri Kisan Samman Nidhi)',
    description: 'Central income support scheme for eligible landholding farmer families. Verify beneficiary status and e-KYC directly on the official portal.',
    eligibility: 'Subject to Ministry of Agriculture & Farmers Welfare landholding and exclusion criteria.',
    benefit_amount: 'Verify current installment details on official portal',
    scheme_url: 'https://pmkisan.gov.in',
    source: 'Ministry of Agriculture & Farmers Welfare',
    is_reference_directory: true,
  },
  {
    id: 'ref-pmfby',
    title: 'PMFBY (Pradhan Mantri Fasal Bima Yojana)',
    description: 'Crop insurance scheme protecting against natural calamities, pests, and diseases from sowing to post-harvest.',
    eligibility: 'Open to loanee and non-loanee farmers growing notified crops in notified areas.',
    benefit_amount: 'Crop- and district-specific sum insured',
    scheme_url: 'https://pmfby.gov.in',
    source: 'Department of Agriculture & Farmers Welfare',
    is_reference_directory: true,
  },
  {
    id: 'ref-soil-health-card',
    title: 'Soil Health Card Scheme',
    description: 'Provides farmers with soil nutrient status and crop-wise fertilizer recommendations through state soil testing labs.',
    eligibility: 'All farmers across India via district agriculture offices / KVKs.',
    benefit_amount: 'Subsidized/free soil testing per state norms',
    scheme_url: 'https://soilhealth.dac.gov.in',
    source: 'DAC&FW Soil Health Portal',
    is_reference_directory: true,
  },
  {
    id: 'ref-enam',
    title: 'e-NAM (National Agriculture Market)',
    description: 'Pan-India electronic trading portal networking existing APMC mandis for transparent price discovery.',
    eligibility: 'Registered farmers selling produce in e-NAM integrated mandis.',
    benefit_amount: 'Online mandi price discovery & direct settlement',
    scheme_url: 'https://enam.gov.in',
    source: 'Small Farmers Agribusiness Consortium (SFAC)',
    is_reference_directory: true,
  },
];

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

async function getAllSchemes(language = 'en', state = null, crop = null, customSupabase = null) {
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
        dbSchemes = data || [];
      }
    } catch (err) {
      dbStatus = 'error';
      dbError = err.message;
    }
  }

  let filtered = dbSchemes;
  if (state) {
    const lowerState = state.toLowerCase().trim();
    filtered = filtered.filter(
      (s) =>
        !Array.isArray(s.applicable_states) ||
        s.applicable_states.length === 0 ||
        s.applicable_states.some((st) => String(st).toLowerCase().includes(lowerState))
    );
  }
  if (crop) {
    const lowerCrop = crop.toLowerCase().trim();
    filtered = filtered.filter(
      (s) =>
        !Array.isArray(s.applicable_crops) ||
        s.applicable_crops.length === 0 ||
        s.applicable_crops.some((c) => String(c).toLowerCase().includes(lowerCrop))
    );
  }

  return {
    schemes: filtered,
    officialPortals: OFFICIAL_PORTAL_REFERENCES,
    dbStatus,
    dbError,
    language,
    disclaimer:
      'Eligibility, benefit amounts, and application deadlines are governed solely by official central/state government notifications. FarmSphere does not guarantee eligibility or approval.',
  };
}

async function getRecommendedSchemes(farmerProfile, customSupabase = null) {
  const state = farmerProfile?.state || null;
  const primaryCrops = Array.isArray(farmerProfile?.primary_crops)
    ? farmerProfile.primary_crops
    : [];
  const firstCrop = primaryCrops[0] || null;
  const language = farmerProfile?.language || 'en';

  return getAllSchemes(language, state, firstCrop, customSupabase);
}

module.exports = {
  getAllSchemes,
  getRecommendedSchemes,
  OFFICIAL_PORTAL_REFERENCES,
};
