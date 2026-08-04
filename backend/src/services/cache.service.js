/**
 * CacheService — read/write to the api_cache table in Supabase.
 * Used by all external API services (weather, market, news).
 *
 * Schema: api_cache (key TEXT PK, data JSONB, fetched_at, expires_at)
 */

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Retrieve cached data if not expired.
 * Returns null if cache miss or expired.
 */
async function get(key) {
  const { data, error } = await supabase
    .from('api_cache')
    .select('data, expires_at')
    .eq('key', key)
    .single();

  if (error || !data) return null;
  if (new Date(data.expires_at) < new Date()) return null; // expired
  return data.data;
}

/**
 * Store data in cache with a TTL in minutes.
 */
async function set(key, data, ttlMinutes) {
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
  await supabase.from('api_cache').upsert({
    key,
    data,
    fetched_at: new Date().toISOString(),
    expires_at: expiresAt,
  });
}

/**
 * Invalidate a specific cache key.
 */
async function invalidate(key) {
  await supabase.from('api_cache').delete().eq('key', key);
}

module.exports = { get, set, invalidate };
