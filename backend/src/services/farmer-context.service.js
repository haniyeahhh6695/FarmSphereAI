/**
 * FarmerContextService
 *
 * Grounded farmer context engine for FarmSphereAI.
 * Retrieves authenticated farmer profile details, farm attributes, crop plans,
 * health scores, and regional alerts from Supabase.
 *
 * Rules:
 * - Resolve users strictly through authenticated user IDs.
 * - Never cross-expose another farmer's data.
 * - Handle missing profile fields gracefully (null/empty array).
 * - Never invent farm information or substitute demo farmer values.
 * - Provide clean, structured, reusable context.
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
 * Determine the Indian agricultural season based on current calendar month.
 * Kharif: June–October | Rabi: November–March | Zaid: April–May
 */
function getCurrentSeason(date = new Date()) {
  const month = date.getMonth() + 1; // 1-12
  if (month >= 6 && month <= 10) return 'Kharif (Monsoon)';
  if (month >= 11 || month <= 3) return 'Rabi (Winter)';
  return 'Zaid (Summer)';
}

/**
 * Retrieve authenticated farmer's actual profile information from Supabase.
 *
 * @param {string} userId - Authenticated user UUID
 * @returns {Promise<object>} Structured farmer profile or empty schema
 */
async function getFarmerProfile(userId) {
  if (!userId || typeof userId !== 'string') {
    return {
      userId: null,
      name: null,
      district: null,
      state: null,
      country: 'India',
      coordinates: null,
      landSize: null,
      landUnit: 'acres',
      soilType: null,
      primaryCrops: [],
      irrigationMethod: null,
      language: 'en',
      farmingPreferences: null,
      hasLocation: false,
      hasCompletedProfile: false,
    };
  }

  try {
    const [profileRes, userRes] = await Promise.all([
      supabase
        .from('farmer_profiles')
        .select('name, country, state, district, land_size_acres, primary_crops, soil_type, farm_photo_url, onboarding_done')
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('users')
        .select('language, phone, email, role')
        .eq('id', userId)
        .maybeSingle(),
    ]);

    const profile = profileRes?.data || null;
    const user = userRes?.data || null;

    const district = profile?.district?.trim() || null;
    const state = profile?.state?.trim() || null;
    const landSize = profile?.land_size_acres !== null && profile?.land_size_acres !== undefined
      ? Number(profile.land_size_acres)
      : null;

    let primaryCrops = [];
    if (Array.isArray(profile?.primary_crops)) {
      primaryCrops = profile.primary_crops.filter(c => typeof c === 'string' && c.trim()).map(c => c.trim());
    } else if (typeof profile?.primary_crops === 'string' && profile.primary_crops.trim()) {
      primaryCrops = [profile.primary_crops.trim()];
    }

    const hasLocation = !!(district || state);
    const hasCompletedProfile = !!(profile?.name && district && primaryCrops.length > 0);

    return {
      userId,
      name: profile?.name?.trim() || null,
      district,
      state,
      country: profile?.country || 'India',
      coordinates: null, // Populated if coordinates table or location provider is available
      landSize: isNaN(landSize) ? null : landSize,
      landUnit: 'acres',
      soilType: profile?.soil_type?.trim() || null,
      primaryCrops,
      irrigationMethod: null, // Null unless explicitly configured
      farmPhotoUrl: profile?.farm_photo_url || null,
      onboardingDone: !!profile?.onboarding_done,
      language: user?.language || 'en',
      role: user?.role || 'farmer',
      hasLocation,
      hasCompletedProfile,
    };
  } catch (err) {
    console.error('[FARMER_PROFILE_FETCH_ERROR]', err.message);
    return {
      userId,
      name: null,
      district: null,
      state: null,
      country: 'India',
      coordinates: null,
      landSize: null,
      landUnit: 'acres',
      soilType: null,
      primaryCrops: [],
      irrigationMethod: null,
      language: 'en',
      hasLocation: false,
      hasCompletedProfile: false,
      error: err.message,
    };
  }
}

/**
 * Assemble comprehensive farm context (profile, crop plans, health scores, alerts, topics).
 *
 * @param {string} userId - Authenticated user UUID
 * @returns {Promise<object>} Structured farm context object
 */
async function getFarmContext(userId) {
  if (!userId) {
    return {
      profile: await getFarmerProfile(null),
      season: getCurrentSeason(),
      cropPlans: [],
      healthScore: null,
      alerts: [],
      recentTopics: [],
      timestamp: new Date().toISOString(),
    };
  }

  try {
    const [profile, cropPlansRes, healthRes, contextRes] = await Promise.all([
      getFarmerProfile(userId),
      supabase
        .from('farmer_crop_plans')
        .select('id, crop_type, sow_date, expected_harvest_date, tasks')
        .eq('farmer_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('crop_health_scores')
        .select('score, explanation, trend, computed_at')
        .eq('farmer_id', userId)
        .order('computed_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('farmer_ai_context')
        .select('recent_topics')
        .eq('user_id', userId)
        .maybeSingle(),
    ]);

    const cropPlans = Array.isArray(cropPlansRes?.data) ? cropPlansRes.data : [];
    const healthScore = healthRes?.data || null;
    const recentTopics = Array.isArray(contextRes?.data?.recent_topics)
      ? contextRes.data.recent_topics
      : [];

    let alerts = [];
    if (profile.district || profile.state) {
      const { data: alertRows } = await supabase
        .from('district_alerts')
        .select('id, title, body, alert_type')
        .eq('is_active', true)
        .limit(3);
      if (Array.isArray(alertRows)) {
        alerts = alertRows;
      }
    }

    return {
      profile,
      season: getCurrentSeason(),
      cropPlans,
      healthScore,
      alerts,
      recentTopics,
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    console.error('[FARM_CONTEXT_FETCH_ERROR]', err.message);
    return {
      profile: await getFarmerProfile(userId),
      season: getCurrentSeason(),
      cropPlans: [],
      healthScore: null,
      alerts: [],
      recentTopics: [],
      timestamp: new Date().toISOString(),
      error: err.message,
    };
  }
}

/**
 * Assemble the text FarmerContextDocument for prompt grounding.
 *
 * @param {string} userId
 * @returns {Promise<string>} Clean text context document
 */
async function buildContextDocument(userId) {
  if (!userId) {
    return `FARMER CONTEXT: Role=farmer, Language=English, Season=${getCurrentSeason()}`;
  }

  try {
    const context = await getFarmContext(userId);
    const { profile, season, cropPlans, healthScore, alerts, recentTopics } = context;

    const langName = LANGUAGE_NAMES[profile.language] || 'English';

    const locationStr = profile.district && profile.state
      ? `${profile.district}, ${profile.state}`
      : profile.district || profile.state || 'Location not configured';

    const landStr = profile.landSize !== null
      ? `${profile.landSize} ${profile.landUnit}`
      : 'Not configured';

    const primaryCropsStr = profile.primaryCrops.length > 0
      ? profile.primaryCrops.join(', ')
      : cropPlans.length > 0
      ? cropPlans.map(c => c.crop_type).join(', ')
      : 'None recorded';

    const lines = [
      `FARMER CONTEXT:`,
      `- Name: ${profile.name || 'Farmer'}`,
      `- Preferred Language: ${langName}`,
      `- Location: ${locationStr}`,
      `- Land Size: ${landStr}`,
      `- Soil Type: ${profile.soilType || 'Not tested / unspecified'}`,
      `- Primary Crops: ${primaryCropsStr}`,
      `- Current Season: ${season}`,
    ];

    if (cropPlans.length > 0) {
      const planSummaries = cropPlans.map(p => {
        const sow = p.sow_date ? `Sown: ${p.sow_date}` : 'Sowing unrecorded';
        const harvest = p.expected_harvest_date ? `Harvest: ${p.expected_harvest_date}` : '';
        return `${p.crop_type} (${[sow, harvest].filter(Boolean).join(', ')})`;
      });
      lines.push(`- Active Crop Plans: ${planSummaries.join('; ')}`);
    }

    if (healthScore) {
      lines.push(`- Crop Health Score: ${healthScore.score}/100 (${healthScore.trend || 'stable'}) - ${healthScore.explanation || ''}`);
    }

    if (alerts.length > 0) {
      const alertSummary = alerts.map(a => `[${a.alert_type.toUpperCase()}] ${a.title}: ${a.body}`).join('; ');
      lines.push(`- Active Regional Alerts: ${alertSummary}`);
    }

    if (recentTopics.length > 0) {
      lines.push(`- Recent Topics Discussed: ${recentTopics.join('; ')}`);
    }

    lines.push(`INSTRUCTION: Respond in ${langName}. Provide practical agricultural guidance strictly grounded in this farmer's location, recorded crops, and seasonal constraints.`);

    return lines.join('\n');
  } catch (err) {
    console.error('[FARMER CONTEXT BUILD ERROR]', err.message);
    return `FARMER CONTEXT: Role=farmer, Language=English, Season=${getCurrentSeason()}`;
  }
}

/**
 * Update the farmer's stored AI context with a new topic summary.
 * Keeps a rolling 3-topic window in Supabase.
 *
 * @param {string} userId
 * @param {string} newTopicSummary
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
      last_updated: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[UPDATE TOPIC MEMORY ERROR]', err.message);
  }
}

module.exports = {
  getFarmerProfile,
  getFarmContext,
  buildContextDocument,
  updateTopicMemory,
  getCurrentSeason,
};
