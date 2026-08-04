/**
 * Inactivity Re-engagement Job
 * Schedule: Every Sunday at 9:00 AM IST (03:30 UTC)
 *
 * Finds farmers who have not logged in for 7+ days and sends
 * a friendly check-in notification in their preferred language.
 */

const cron = require("node-cron");

cron.schedule(
  "30 3 * * 0", // Sunday 03:30 UTC = Sunday 09:00 AM IST
  async () => {
    console.log("[JOB] Inactivity re-engagement check started...");
    // TODO: query Supabase Auth for users with role='farmer'
    //       WHERE last_sign_in_at < now() - interval '7 days'
    //       AND deleted_at IS NULL
    // TODO: for each inactive farmer, create a notification in their language:
    //   "It's been a while since we checked in. How are your [crops] doing?"
    console.log("[JOB] Inactivity re-engagement check complete.");
  },
  { timezone: "UTC" }
);
