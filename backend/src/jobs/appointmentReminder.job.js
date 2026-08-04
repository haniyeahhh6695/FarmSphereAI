/**
 * Appointment Reminder Job
 * Schedule: Every hour at :00
 *
 * Finds upcoming appointments and sends reminder notifications
 * to both farmer and consultant at the 24-hour and 2-hour marks.
 */

const cron = require("node-cron");

cron.schedule(
  "0 * * * *", // Every hour
  async () => {
    // TODO: query appointments where status IN ('pending','confirmed')
    //       AND scheduled_at BETWEEN now() AND now() + interval '24 hours'
    // TODO: for each matching appointment:
    //   - check if 24h reminder already sent (use a sent_reminders set or flag)
    //   - send notification to farmer + consultant in their respective languages
    //   - repeat check for 2h window
  }
);
