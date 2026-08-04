/**
 * CropHealthService — computes the weekly Crop Health Score (0-100).
 * Runs every Monday at 5:00 AM IST via the scheduled job.
 * Also triggered on-demand when an emergency alert is issued.
 */

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Compute and store the crop health score for a single farmer.
 *
 * Factors considered:
 *   - Weather risk (rain, temperature extremes, humidity)
 *   - Disease reports in farmer's district this week
 *   - Active emergency alerts for farmer's crops
 *   - Crop calendar task completion rate
 *   - Current season stage vs. crop type
 *
 * @param {string} farmerId
 * @returns {Promise<object>} { score, explanation, trend, factors }
 */
async function computeScore(farmerId) {
  // TODO: fetch farmer profile (crops, district)
  // TODO: fetch district_insights for this week
  // TODO: fetch active district_alerts for farmer's crops/district
  // TODO: fetch farmer_crop_plans task completion rate
  // TODO: fetch weather data for district
  // TODO: compute weighted score
  // TODO: determine trend vs. last week's score
  // TODO: upsert into crop_health_scores

  return {
    score: 75,
    explanation: 'Score computation not yet implemented.',
    trend: 'stable',
    factors: {},
  };
}

/**
 * Compute scores for ALL active farmers.
 * Called by the weekly cron job.
 */
async function computeAllScores() {
  // TODO: fetch all active farmers (deleted_at IS NULL)
  // TODO: call computeScore() for each in batches
  console.log('[CROP HEALTH] Computing weekly scores for all farmers...');
}

module.exports = { computeScore, computeAllScores };
