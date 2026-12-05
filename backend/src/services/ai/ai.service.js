/**
 * FarmSphere AI — AI Service Orchestrator & Provider Factory
 *
 * Provides explicit provider-state management:
 * - Mock mode only permitted when explicitly selected (AI_PROVIDER=mock) in development.
 * - Never silently falls back to mock mode in production or on missing live credentials.
 * - Accurately reports readiness, availability, demonstration status, and issues.
 */

const MockAiProvider = require('./mock-ai.provider');
const GeminiAiProvider = require('./gemini-ai.provider');

class AiService {
  constructor(options = {}) {
    this.providers = new Map();

    // Register supported providers
    this.registerProvider('mock', new MockAiProvider());
    this.registerProvider(
      'gemini',
      new GeminiAiProvider({ apiKey: options.geminiApiKey })
    );

    this.reconfigure(options);
  }

  /**
   * Re-evaluates configuration based on environment variables or explicit options.
   *
   * @param {object} [options]
   * @param {string} [options.aiProvider]
   * @param {string} [options.nodeEnv]
   * @param {string} [options.geminiApiKey]
   */
  reconfigure(options = {}) {
    if (options.geminiApiKey !== undefined) {
      const gemini = this.providers.get('gemini');
      if (gemini && typeof gemini.setApiKey === 'function') {
        gemini.setApiKey(options.geminiApiKey);
      }
    }

    const isProd = options.nodeEnv !== undefined
      ? options.nodeEnv === 'production'
      : process.env.NODE_ENV === 'production';

    const rawProvider = options.aiProvider !== undefined
      ? options.aiProvider
      : (process.env.AI_PROVIDER || '');

    const requested = rawProvider ? String(rawProvider).toLowerCase().trim() : '';

    this.selectedProvider = requested || 'none';
    this.activeProvider = null;
    this.available = false;
    this.isDemonstration = false;
    this.liveAiEnabled = false;
    this.configurationIssue = null;
    this.environment = isProd ? 'production' : 'development';

    if (requested === 'mock') {
      if (isProd) {
        // Never allow mock mode in production
        this.configurationIssue =
          'Mock AI mode is not permitted in production environments. An operational live provider must be configured.';
      } else {
        // Explicit mock mode in development
        this.activeProvider = this.providers.get('mock');
        this.available = true;
        this.isDemonstration = true;
        this.liveAiEnabled = false;
        this.configurationIssue = null;
      }
    } else if (requested === 'gemini') {
      const gemini = this.providers.get('gemini');
      const geminiStatus = gemini.getStatus();
      if (geminiStatus.configured) {
        this.activeProvider = gemini;
        this.available = true;
        this.isDemonstration = false;
        this.liveAiEnabled = true;
        this.configurationIssue = null;
      } else {
        // Never silently fall back to mock
        this.configurationIssue =
          'Selected provider "gemini" is not configured. Server-side GEMINI_API_KEY is missing.';
      }
    } else if (!requested || requested === 'none') {
      this.configurationIssue = isProd
        ? 'No live AI provider configured. AI_PROVIDER must be configured for production.'
        : 'No AI provider explicitly configured. Set AI_PROVIDER=mock for development demonstration mode or configure an operational live provider.';
    } else {
      this.configurationIssue = `Unknown AI provider "${requested}". Supported providers: mock, gemini.`;
    }
  }

  /**
   * Register a provider instance.
   */
  registerProvider(name, providerInstance) {
    if (!name || typeof name !== 'string') {
      throw new Error('Provider name must be a valid non-empty string.');
    }
    this.providers.set(name.toLowerCase(), providerInstance);
  }

  /**
   * Check if AI service is currently available to process queries.
   */
  isAvailable() {
    return this.available && this.activeProvider !== null;
  }

  /**
   * Return comprehensive AI service status for GET /api/ai/status.
   */
  getStatus() {
    return {
      selectedProvider: this.selectedProvider,
      available: this.available,
      isDemonstration: this.isDemonstration,
      liveAiEnabled: this.liveAiEnabled,
      configurationIssue: this.configurationIssue,
      environment: this.environment,
      availableProviders: Array.from(this.providers.keys()),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Send a chat query to the active provider.
   */
  async chat(params = {}) {
    if (!this.isAvailable()) {
      const err = new Error(
        `Live AI service is currently unavailable. ${this.configurationIssue || 'No active provider.'}`
      );
      err.statusCode = 503;
      err.code = 'AI_UNAVAILABLE';
      throw err;
    }
    return this.activeProvider.chat(params);
  }

  /**
   * Analyse an image for crop disease.
   */
  async analyseCropDisease(params = {}) {
    if (!this.isAvailable()) {
      const err = new Error(
        `Crop disease analysis is currently unavailable. ${this.configurationIssue || 'No active provider.'}`
      );
      err.statusCode = 503;
      err.code = 'AI_UNAVAILABLE';
      throw err;
    }
    return this.activeProvider.analyseCropDisease(params);
  }

  /**
   * Proactive daily insight for dashboard.
   */
  async getProactiveInsight(params = {}) {
    if (!this.isAvailable()) {
      return {
        text: 'Live agricultural insight is currently unavailable. Configure an active AI provider to enable daily summaries.',
        isMock: false,
        isDemonstration: false,
        available: false,
        provider: this.selectedProvider,
        date: new Date().toISOString(),
      };
    }
    return this.activeProvider.getProactiveInsight(params);
  }

  /**
   * Translate text.
   */
  async translate(params = {}) {
    if (!this.isAvailable()) {
      const err = new Error(
        `Translation service is currently unavailable. ${this.configurationIssue || 'No active provider.'}`
      );
      err.statusCode = 503;
      throw err;
    }
    return this.activeProvider.translate(params);
  }
}

// Global service instance
const aiService = new AiService();

module.exports = {
  AiService,
  aiService,
};
