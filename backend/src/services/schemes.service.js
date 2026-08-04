/**
 * Government Schemes Service.
 */
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function getAllSchemes(language = 'en', state = null, crop = null) {
  // TODO: query government_schemes with filters
  // TODO: translate descriptions if language != 'en'
  throw new Error('Not implemented yet');
}

async function getRecommendedSchemes(farmerProfile) {
  // TODO: use Gemini to match farmer profile against scheme eligibility
  throw new Error('Not implemented yet');
}

module.exports = { getAllSchemes, getRecommendedSchemes };
