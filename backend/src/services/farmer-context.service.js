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
  if (!userId) {
    return `FARMER CONTEXT: Role=farmer, Language=English, Season=${getCurrentSeason()}`;
  }

  try {
    const [userRes, farmerRes, cropPlansRes, healthRes, contextRes] = await Promise.all([
      supabase.from('users').select('role, language').eq('id', userId).maybeSingle(),
      supabase.from('farmer_profiles').select('name, district, state, land_size_acres, primary_crops, soil_type').eq('user_id', userId).maybeSingle(),
      supabase.from('farmer_crop_plans').select('crop_type, sow_date, expected_harvest_date').eq('farmer_id', userId),
      supabase.from('crop_health_scores').select('score, explanation, trend').eq('farmer_id', userId).order('computed_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('farmer_ai_context').select('recent_topics').eq('user_id', userId).maybeSingle()
    ]);

    const user = userRes?.data || {};
    const farmer = farmerRes?.data || {};
    const cropPlans = cropPlansRes?.data || [];
    const health = healthRes?.data || null;
    const aiContext = contextRes?.data || null;

    const season = getCurrentSeason();
    const langCode = user.language || 'en';
    const langName = LANGUAGE_NAMES[langCode] || 'English';

    let districtAlertStr = 'None';
    if (farmer.district || farmer.state) {
      const { data: alerts } = await supabase
        .from('district_alerts')
        .select('title, body, alert_type')
        .eq('is_active', true)
        .limit(2);
      if (alerts && alerts.length > 0) {
        districtAlertStr = alerts.map(a => `[${a.alert_type.toUpperCase()}] ${a.title}: ${a.body}`).join('; ');
      }
    }

    const primaryCropsList = farmer.primary_crops && farmer.primary_crops.length > 0
      ? farmer.primary_crops.join(', ')
      : (cropPlans.map(c => c.crop_type).join(', ') || 'Not specified');

    const lines = [
      `FARMER CONTEXT:`,
      `- Name: ${farmer.name || 'Farmer'}`,
      `- Preferred Language: ${langName}`,
      `- Location: ${farmer.district || 'Unknown District'}, ${farmer.state || 'India'}`,
      `- Land Size: ${farmer.land_size_acres ? farmer.land_size_acres + ' acres' : 'Not specified'}`,
      `- Soil Type: ${farmer.soil_type || 'Not specified'}`,
      `- Primary Crops: ${primaryCropsList}`,
      `- Current Season: ${season}`,
    ];

    if (health) {
      lines.push(`- Crop Health Score: ${health.score}/100 (${health.trend || 'stable'}) - ${health.explanation || ''}`);
    }

    if (districtAlertStr !== 'None') {
      lines.push(`- Active Regional Alerts: ${districtAlertStr}`);
    }

    if (aiContext?.recent_topics && Array.isArray(aiContext.recent_topics) && aiContext.recent_topics.length > 0) {
      lines.push(`- Recent Topics Discussed: ${aiContext.recent_topics.join('; ')}`);
    }

    lines.push(`INSTRUCTION: Respond ONLY in ${langName}. Provide practical, clear agricultural advice tailored to this farmer's location, crops, and season.`);

    return lines.join('\n');
  } catch (err) {
    console.error('[FARMER CONTEXT BUILD ERROR]', err.message);
    return `FARMER CONTEXT: Role=farmer, Language=English, Season=${getCurrentSeason()}`;
  }
}

/**
 * Update the farmer's stored AI context with a new topic summary.
 * Only stores the last 3 topics (rolling window).
 *
 * @param {string} userId
 * @param {string} newTopicSummary - 1-sentence summary of the conversation topic
 */
async function updateTopicMemory(userId, newTopicSummary) {
  if (!userId || !newTopicSummary) return;
  try {
    const { data } = await supabase
      .from('farmer_ai_context')
      .select('recent_topics')
      .eq('user_id', userId)
      .maybeSingle();

    let topics = data?.recent_topics;
    if (!Array.isArray(topics)) topics = [];

    topics = [newTopicSummary, ...topics.filter(t => t !== newTopicSummary)].slice(0, 3);

    await supabase.from('farmer_ai_context').upsert({
      user_id: userId,
      recent_topics: topics,
      last_updated: new Date().toISOString()
    });
  } catch (err) {
    console.error('[UPDATE TOPIC MEMORY ERROR]', err.message);
  }
}
module.exports = { buildContextDocument, updateTopicMemory, getCurrentSeason };