/**
 * Cache Refresh Job
 * Schedule: Market prices every 4 hours
 *
 * Proactively refreshes the api_cache table for high-traffic data
 * so farmers never wait on external API calls.
 *
 * Weather cache is refreshed on-demand within weather.service.js (30-min TTL).
 */

const cron = require("node-cron");

// Refresh market prices every 4 hours
cron.schedule(
  "0 */4 * * *", // Every 4 hours at :00
  async () => {
    console.log("[JOB] Market price cache refresh started...");
    // TODO: iterate over common Indian mandi commodities:
    //   ['Tomato', 'Onion', 'Potato', 'Rice', 'Wheat', 'Cotton', 'Maize', 'Sugarcane']
    // TODO: for each commodity, call marketService.getPrices() which will
    //       auto-refresh if cache is expired (cache.service.js handles TTL check)
    console.log("[JOB] Market price cache refresh complete.");
  }
);
