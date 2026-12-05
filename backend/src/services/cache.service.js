/**
 * CacheService — read/write to the api_cache table in Supabase.
 * Used by all external API services (weather, market, news).
 *
 * Schema: api_cache (key TEXT PK, data JSONB, fetched_at, expires_at)
 */

const { createClient } = require('@supabase/supabase-js');

// In-memory fallback cache when Supabase is unavailable or in offline test environments
const memoryCache = new Map();

let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
  try {
    supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );
  } catch (err) {
    console.warn('[CacheService] Failed to initialize Supabase client for cache:', err.message);
  }
}

/**
 * Retrieve cached data if not expired.
 * Returns null if cache miss or expired.
 */
async function get(key) {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('api_cache')
        .select('data, expires_at')
        .eq('key', key)
        .single();

      if (!error && data) {
        if (new Date(data.expires_at) >= new Date()) {
          return data.data;
        }
      }
    } catch (err) {
      console.warn(`[CacheService] Supabase get error for "${key}":`, err.message);
    }
  }

  // Fallback to memory cache
  const memEntry = memoryCache.get(key);
  if (memEntry) {
    if (memEntry.expiresAt >= Date.now()) {
      return memEntry.data;
    }
    memoryCache.delete(key);
  }

  return null;
}

/**
 * Store data in cache with a TTL in minutes.
 */
async function set(key, data, ttlMinutes) {
  const expiresAtMs = Date.now() + ttlMinutes * 60 * 1000;
  const expiresAtIso = new Date(expiresAtMs).toISOString();

  // Always store in memory cache
  memoryCache.set(key, { data, expiresAt: expiresAtMs });

  if (supabase) {
    try {
      await supabase.from('api_cache').upsert({
        key,
        data,
        fetched_at: new Date().toISOString(),
        expires_at: expiresAtIso,
      });
    } catch (err) {
      console.warn(`[CacheService] Supabase set error for "${key}":`, err.message);
    }
  }
}

/**
 * Invalidate a specific cache key.
 */
async function invalidate(key) {
  memoryCache.delete(key);
  if (supabase) {
    try {
      await supabase.from('api_cache').delete().eq('key', key);
    } catch (err) {
      console.warn(`[CacheService] Supabase delete error for "${key}":`, err.message);
    }
  }
}

/**
 * Find recent mandi records across cache entries for a given district, state, and commodity.
 * Used as a fallback when daily live arrivals feed returns 0 records (e.g. weekend/mandi closure/roll-over).
 */
async function findRecentMandiRecords({ state, district, commodity } = {}) {
  const normCommodity = commodity ? commodity.toLowerCase() : null;
  const candidates = [];
  const seen = new Set();

  // 1. Search memory cache
  for (const [key, entry] of memoryCache.entries()) {
    if (!key.startsWith('mandi:')) continue;
    const records = entry.data?.records || entry.data?.items || [];
    if (!Array.isArray(records)) continue;

    for (const r of records) {
      if (state && r.state && r.state.toLowerCase() !== state.toLowerCase()) continue;
      if (district && r.district && r.district.toLowerCase() !== district.toLowerCase()) continue;

      if (!normCommodity) {
        const uKey = `${r.market}-${r.commodity}-${r.variety}`;
        if (!seen.has(uKey)) {
          seen.add(uKey);
          candidates.push(r);
        }
      } else {
        const rComm = (r.commodity || r.crop || '').toLowerCase();
        const cleanNormComm = normCommodity.split('(')[0].trim();
        if (rComm.includes(cleanNormComm) || normCommodity.includes(rComm.split('(')[0].trim())) {
          const uKey = `${r.market}-${r.variety}`;
          if (!seen.has(uKey)) {
            seen.add(uKey);
            candidates.push(r);
          }
        }
      }
    }
  }

  // 2. Search Supabase api_cache
  if (supabase) {
    try {
      const statePart = state ? state.trim().toLowerCase().replace(/\s+/g, '_') : '%';
      const districtPart = district ? district.trim().toLowerCase().replace(/\s+/g, '_') : '%';
      const pattern = `mandi:${statePart}:${districtPart}%`;

      const { data, error } = await supabase
        .from('api_cache')
        .select('key, data, fetched_at, expires_at')
        .like('key', pattern)
        .order('fetched_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const records = row.data?.records || row.data?.items || [];
          if (!Array.isArray(records) || records.length === 0) continue;

          for (const r of records) {
            if (!normCommodity) {
              const uKey = `${r.market}-${r.commodity}-${r.variety}`;
              if (!seen.has(uKey)) {
                seen.add(uKey);
                candidates.push(r);
              }
            } else {
              const rComm = (r.commodity || r.crop || '').toLowerCase();
              const cleanNormComm = normCommodity.split('(')[0].trim();
              if (rComm.includes(cleanNormComm) || normCommodity.includes(rComm.split('(')[0].trim())) {
                const uKey = `${r.market}-${r.variety}`;
                if (!seen.has(uKey)) {
                  seen.add(uKey);
                  candidates.push(r);
                }
              }
            }
          }
        }
      }
    } catch (err) {
      console.warn('[CacheService] Error searching recent mandi records:', err.message);
    }
  }

  return candidates;
}

module.exports = { get, set, invalidate, findRecentMandiRecords };
