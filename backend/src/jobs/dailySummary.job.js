/**
 * Daily Farm Summary Job
 * Schedule: Every day at 5:30 AM IST (00:00 UTC)
 *
 * Generates a proactive AI daily briefing for all active farmers
 * and stores it as an in-app notification (type: 'ai').
 */

const cron = require("node-cron");

cron.schedule(
  "0 0 * * *", // 00:00 UTC = 05:30 AM IST
  async () => {
    console.log(
      "[JOB] Daily Farm Summary started at",
      new Date().toISOString()
    );
    // TODO: fetch all active farmers (deleted_at IS NULL, role = 'farmer')
    // TODO: for each farmer in batches of 50:
    //   - build FarmerContextDocument via farmer-context.service.js
    //   - call gemini.service.js chat() with proactive morning prompt
    //   - create notification via notification.service.js (type: 'ai')
    console.log("[JOB] Daily Farm Summary completed.");
  },
  { timezone: "UTC" }
);
