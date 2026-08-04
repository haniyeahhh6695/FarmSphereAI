/**
 * District Insights Aggregation Job
 * Schedule: Every day at 11:00 PM IST (17:30 UTC)
 *
 * Aggregates community posts, disease reports, and weather signals
 * into the district_insights table. Only district-level aggregates
 * are stored — never individual farmer data.
 */

const cron = require("node-cron");

cron.schedule(
  "30 17 * * *", // 17:30 UTC = 23:00 IST
  async () => {
    console.log(
      "[JOB] District insights aggregation started at",
      new Date().toISOString()
    );
    // TODO: aggregate community_posts tagged with crop diseases by district
    // TODO: count affected farmers per crop per district (from crop plan data)
    // TODO: upsert into district_insights with week_of = current ISO week start
    console.log("[JOB] District insights aggregation complete.");
  },
  { timezone: "UTC" }
);
