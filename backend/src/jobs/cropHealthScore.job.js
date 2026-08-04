/**
 * Crop Health Score Job
 * Schedule: Every Monday at 5:00 AM IST (Sunday 23:30 UTC)
 *
 * Computes the weekly Crop Health Score (0–100) for every active farmer
 * and stores results in crop_health_scores.
 */

const cron = require("node-cron");
const { computeAllScores } = require("../services/crop-health.service");

cron.schedule(
  "30 23 * * 0", // Sunday 23:30 UTC = Monday 05:00 AM IST
  async () => {
    console.log(
      "[JOB] Crop Health Score computation started at",
      new Date().toISOString()
    );
    try {
      await computeAllScores();
      console.log("[JOB] Crop Health Score computation complete.");
    } catch (err) {
      console.error("[JOB] Crop Health Score error:", err.message);
    }
  },
  { timezone: "UTC" }
);
