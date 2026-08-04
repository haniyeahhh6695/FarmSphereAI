/**
 * FarmerContextService
 *
 * Assembles the FarmerContextDocument injected into every Gemini API call.
 * This is what makes the AI feel like a companion that knows the farmer.
 *
 * Context includes (long-term, relevant only):
 *   - Farmer profile (name, district, crops, soil)
 *   - Current season (derived from date)
 *   - Next calendar task (next 7 days)
 *   - Active district alert
 *   - Today's weather summary
 *   - Latest crop health score
 *   - Last 3 AI topic summaries
 *   - Upcoming appointment (within 7 days)
 *   - Active matched government scheme
 */

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const LANGUAGE_NAMES = {
  en: 'English',
  hi: 'Hindi',
  kn: 'Kannada',
  mr: 'Marathi',
  te: 'Telugu',
};

/**
 * Determine the Indian agricultural season based on current month.
 * Kharif: June–October | Rabi: November–March | Zaid: April–May
 */
function getCurrentSeason() {
  const month = new Date().getMonth() + 1; // 1-12
  if (month >= 6 && month <= 10) return 'Kharif (Monsoon)';
  if (month >= 11 || month <= 3) return 'Rabi (Winter)';
  return 'Zaid (Summer)';
}

/**
 * Assemble the FarmerContextDocument for a given user.
 *
 * @param {string} userId
 * @returns {Promise<string>} context document string
 */
async function buildContextDocument(userId) {
  // TODO: fetch all context sources in parallel
  // TODO: compose final document string

  // Placeholder — returns minimal context until fully implemented
  return `[SYSTEM CONTEXT — not shown to user]
FarmerContextDocument is not yet fully implemented.
Language: Respond in English.
[END CONTEXT]`;
}

/**
 * Update the farmer's stored AI context with a new topic summary.
 * Only stores the last 3 topics (rolling window).
 *
 * @param {string} userId
 * @param {string} newTopicSummary - 1-sentence summary of the conversation topic
 */
async function updateTopicMemory(userId, newTopicSummary) {
  // TODO: fetch existing recent_topics from farmer_ai_context
  // TODO: prepend new topic, keep only last 3
  // TODO: upsert into farmer_ai_context
}

module.exports = { buildContextDocument, updateTopicMemory, getCurrentSeason };
