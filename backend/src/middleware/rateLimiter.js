/**
 * Rate limiting middleware.
 *
 * globalRateLimiter  — applied to all routes (100 req / 15 min per IP)
 * aiRateLimiter      — applied to /api/ai routes only (50 req / day per user)
 */

const rateLimit = require("express-rate-limit");

/**
 * Global rate limiter — protects all endpoints from abuse.
 */
const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many requests. Please try again after 15 minutes.",
  },
});

/**
 * AI-specific rate limiter.
 * Gemini API calls are expensive — limit per authenticated user per day.
 * 50 messages per user per day (MVP).
 */
const aiRateLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000, // 24 hours
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip, // per user, not per IP
  message: {
    error:
      "Daily AI message limit reached (50 messages). Your limit resets at midnight.",
  },
});

module.exports = { rateLimiter, aiRateLimiter };
