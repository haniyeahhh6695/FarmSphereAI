/**
 * MarketService — pluggable market price provider.
 *
 * MVP: Agmarknet API (India government mandi prices)
 * Fallback: Admin-managed prices stored in Supabase
 * Interface is identical regardless of provider — frontend never changes.
 *
 * Caching: 4 hours per commodity+state.
 */

const cacheService = require('./cache.service');

const PROVIDER = process.env.MARKET_PROVIDER || 'admin'; // 'agmarknet' | 'admin'
const CACHE_TTL_MINUTES = 240; // 4 hours

async function getPrices(commodity, state) {
  const cacheKey = `market:${commodity.toLowerCase()}:${state.toLowerCase().replace(/ /g, '_')}`;
  const cached = await cacheService.get(cacheKey);
  if (cached) return cached;

  let data;
  if (PROVIDER === 'agmarknet') {
    data = await _fetchFromAgmarknet(commodity, state);
  } else {
    data = await _fetchFromAdminDB(commodity, state);
  }

  await cacheService.set(cacheKey, data, CACHE_TTL_MINUTES);
  return data;
}

async function _fetchFromAgmarknet(commodity, state) {
  // TODO: integrate Agmarknet API
  throw new Error('Agmarknet integration not yet implemented');
}

async function _fetchFromAdminDB(commodity, state) {
  // TODO: query admin-managed market_prices table in Supabase
  throw new Error('Admin market data not yet implemented');
}

module.exports = { getPrices };
