/**
 * FarmSphere AI — Express Backend Server
 *
 * Entry point. Registers all middleware, mounts route modules,
 * starts the HTTP server, and initialises scheduled cron jobs.
 */

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");

// ── Route modules ──────────────────────────────────────────────────────────
const authRoutes = require("./routes/auth");
const farmerRoutes = require("./routes/farmer");
const consultantRoutes = require("./routes/consultant");
const adminRoutes = require("./routes/admin");
const aiRoutes = require("./routes/ai");
const alertsRoutes = require("./routes/alerts");
const appointmentsRoutes = require("./routes/appointments");
const messagesRoutes = require("./routes/messages");
const weatherRoutes = require("./routes/weather");
const marketRoutes = require("./routes/market");
const newsRoutes = require("./routes/news");
const schemesRoutes = require("./routes/schemes");
const calendarRoutes = require("./routes/calendar");
const notificationsRoutes = require("./routes/notifications");
const communityRoutes = require("./routes/community");
const hubRoutes = require("./routes/hub");

// ── Middleware ─────────────────────────────────────────────────────────────
const { verifyAuth } = require("./middleware/auth");
const { rateLimiter, aiRateLimiter } = require("./middleware/rateLimiter");

// ── App setup ──────────────────────────────────────────────────────────────
function createApp(options = {}) {
  const app = express();

  if (options.aiService) {
    app.locals.aiService = options.aiService;
  }

  // Security & logging
  app.use(helmet());
  if (process.env.NODE_ENV !== "test") {
    app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
  }

  // CORS — allow Next.js frontend origin
  const allowedOrigins = [
    process.env.FRONTEND_URL || "http://localhost:3000",
    "https://farmsphere.vercel.app",
  ];
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error("Not allowed by CORS"));
        }
      },
      credentials: true,
    })
  );

  // Body parsing
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Global rate limiter (all routes) — can be disabled in test options
  if (!options.disableRateLimit) {
    app.use(rateLimiter);
  }

  // ── Health check ───────────────────────────────────────────────────────────
  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "farmsphere-ai-backend",
      version: "1.0.0",
      timestamp: new Date().toISOString(),
    });
  });

  // ── Public routes (no auth required) ──────────────────────────────────────
  app.use("/api/auth", authRoutes);
  app.use("/api/news", newsRoutes);
  app.use("/api/schemes", schemesRoutes); // public listing
  app.use("/api/weather", weatherRoutes); // cached, no auth

  // ── Protected routes (auth required) ──────────────────────────────────────
  const aiLimiter = options.disableRateLimit ? ((_req, _res, next) => next()) : aiRateLimiter;
  app.use("/api/ai", verifyAuth, aiLimiter, aiRoutes);
  app.use("/api/farmer", verifyAuth, farmerRoutes);
  app.use("/api/consultant", verifyAuth, consultantRoutes);
  app.use("/api/admin", verifyAuth, adminRoutes);
  app.use("/api/alerts", verifyAuth, alertsRoutes);
  app.use("/api/appointments", verifyAuth, appointmentsRoutes);
  app.use("/api/messages", verifyAuth, messagesRoutes);
  app.use("/api/market", marketRoutes); // cached data, public ok
  app.use("/api/calendar", verifyAuth, calendarRoutes);
  app.use("/api/notifications", verifyAuth, notificationsRoutes);
  app.use("/api/community", verifyAuth, communityRoutes);
  app.use("/api/hub", verifyAuth, hubRoutes);

  // ── 404 handler ───────────────────────────────────────────────────────────
  app.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  // ── Global error handler ──────────────────────────────────────────────────
  app.use((err, _req, res, _next) => {
    console.error("[ERROR]", err.message);
    const status = err.status || err.statusCode || 500;
    res.status(status).json({
      error: err.message || "Internal server error",
      ...(process.env.NODE_ENV === "development" && { stack: err.stack }),
    });
  });

  return app;
}

const app = createApp();

// ── Start server only when executed directly ──────────────────────────────
if (require.main === module) {
  // ── Scheduled jobs ─────────────────────────────────────────────────────────
  if (process.env.NODE_ENV !== "test") {
    require("./jobs/dailySummary.job");
    require("./jobs/cropHealthScore.job");
    require("./jobs/appointmentReminder.job");
    require("./jobs/weatherAlert.job");
    require("./jobs/districtInsights.job");
    require("./jobs/inactivityReengagement.job");
    require("./jobs/cacheRefresh.job");
  }

  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(
      `🌱 FarmSphere AI backend running on http://localhost:${PORT} [${process.env.NODE_ENV || "development"}]`
    );
  });
}

module.exports = app;
module.exports.createApp = createApp;
