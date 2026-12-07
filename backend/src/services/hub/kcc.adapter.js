/**
 * Kisan Call Centre (KCC) Knowledge Integration Adapter
 *
 * Integrates with data.gov.in KCC Questions & Answers dataset when configured.
 * Rules:
 * - Preserves original historical answer and record date.
 * - Marks absent state, district, or crop as 'unknown' rather than inferring.
 * - Historical answers are explicitly labeled as historical context, not current prescriptions.
 */

const KCC_CATEGORIES = [
  'pest_management',
  'plant_diseases',
  'soil_testing',
  'fertilizer',
  'nutrient_management',
  'irrigation',
  'crop_cultivation',
  'weather',
  'government_schemes',
  'market_information',
  'other',
];

function classifyKccQuestion(text) {
  const lower = String(text || '').toLowerCase();
  if (/\b(pest|insect|borer|worm|whitefly|aphid|thrips|mite)\b/i.test(lower)) return 'pest_management';
  if (/\b(disease|blight|rot|rust|wilt|curl|mosaic|fungus)\b/i.test(lower)) return 'plant_diseases';
  if (/\b(soil test|ph|soil sample|soil health)\b/i.test(lower)) return 'soil_testing';
  if (/\b(fertilizer|urea|dap|mop|npk)\b/i.test(lower)) return 'fertilizer';
  if (/\b(nutrient|zinc|boron|micronutrient|organic carbon)\b/i.test(lower)) return 'nutrient_management';
  if (/\b(irrigat|drip|sprinkler|water)\b/i.test(lower)) return 'irrigation';
  if (/\b(rain|weather|forecast|temperature|frost)\b/i.test(lower)) return 'weather';
  if (/\b(scheme|subsidy|insurance|pm-kisan|pmfby|loan)\b/i.test(lower)) return 'government_schemes';
  if (/\b(price|mandi|market|rate)\b/i.test(lower)) return 'market_information';
  if (/\b(sow|variety|seed|spacing|weed|harvest)\b/i.test(lower)) return 'crop_cultivation';
  return 'other';
}

function normalizeKccRecord(raw = {}) {
  const question = String(raw.QueryText || raw.question || '').trim();
  const originalAnswer = String(raw.KccAns || raw.original_answer || '').trim();
  const stateName = raw.StateName && String(raw.StateName).trim() ? String(raw.StateName).trim() : 'unknown';
  const districtName = raw.DistrictName && String(raw.DistrictName).trim() ? String(raw.DistrictName).trim() : 'unknown';
  const cropName = raw.Crop && String(raw.Crop).trim() ? String(raw.Crop).trim() : 'unknown';

  return {
    state: stateName,
    district: districtName,
    crop: cropName,
    category: raw.category || classifyKccQuestion(question),
    question,
    originalAnswer,
    language: raw.language || 'en',
    recordDate: raw.CreatedOn || raw.record_date || null,
    isHistorical: true,
    historicalNotice:
      'Historical Kisan Call Centre Q&A record preserved for reference; verify current recommendations with local KVK.',
    source: 'Kisan Call Centre (KCC) — data.gov.in',
    sourceUrl: 'https://data.gov.in',
  };
}

async function searchKccRecords({ state, crop, category, customSupabase = null }) {
  // 1. Check local Supabase kcc_qa_records if available
  if (customSupabase) {
    try {
      let query = customSupabase.from('kcc_qa_records').select('*').limit(10);
      if (state) query = query.eq('state_name', state);
      if (crop) query = query.eq('crop_name', crop);
      if (category) query = query.eq('category', category);
      const { data, error } = await query;
      if (!error && Array.isArray(data) && data.length > 0) {
        return {
          available: true,
          status: 'official_reference_available',
          records: data.map(normalizeKccRecord),
        };
      }
    } catch (_e) {
      // Fall through to status check
    }
  }

  return {
    available: false,
    status: process.env.DATA_GOV_IN_API_KEY ? 'awaiting_verification' : 'not_available',
    records: [],
    message:
      'No imported Kisan Call Centre records matched this selection yet. Live KCC dataset sync requires imported archive or configured data.gov.in resource.',
  };
}

module.exports = {
  KCC_CATEGORIES,
  classifyKccQuestion,
  normalizeKccRecord,
  searchKccRecords,
};
