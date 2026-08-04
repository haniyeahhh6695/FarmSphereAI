/**
 * Weather Alert Job
 * Schedule: Every 30 minutes
 *
 * Checks weather forecasts for all districts that have active farmers.
 * If severe weather is detected (heavy rain, heatwave, flood risk),
 * creates an emergency district_alert and notifies affected farmers.
 */

const cron = require("node-cron");

cron.schedule(
  "*/30 * * * *", // Every 30 minutes
  async () => {
    // TODO: SELECT DISTINCT district, state FROM farmer_profiles WHERE user_id IN
    //       (SELECT id FROM users WHERE deleted_at IS NULL AND role = 'farmer')
    // TODO: for each distinct district, call weatherService.getForecast(district, state)
    // TODO: if forecast contains severe conditions (rain > 50mm/day, temp > 42°C, etc.):
    //   - check if alert already exists for this district + condition + today
    //   - if not, call alertService.publishAlert(...)
  }
);
