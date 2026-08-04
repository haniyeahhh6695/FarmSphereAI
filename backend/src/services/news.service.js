/**
 * News Service — fetches agriculture news via NewsAPI + Gemini translation.
 */
const cacheService = require('./cache.service');

const NEWS_API_KEY = process.env.NEWS_API_KEY;
const CACHE_TTL_MINUTES = 60; // 1 hour

async function getNews(language = 'en', page = 1) {
  const cacheKey = `news:${language}:${page}`;
  const cached = await cacheService.get(cacheKey);
  if (cached) return cached;

  // TODO: for 'en' and 'hi' — call NewsAPI with language filter + 'agriculture india' query
  // TODO: for 'kn', 'mr', 'te' — fetch English news then translate summaries via geminiService.translate()
  // TODO: cache result

  throw new Error('News service not yet implemented');
}

module.exports = { getNews };
