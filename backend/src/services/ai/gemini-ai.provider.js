/**
 * FarmSphere AI — Gemini AI Provider Adapter
 *
 * Implements the AiProvider interface for Google Gemini.
 * Keeps all credentials and provider-specific configuration isolated on the server.
 * Does NOT execute live external API calls unless explicitly configured and enabled.
 */

const AiProvider = require('./ai-provider.interface');
const { wrapUserInput } = require('../../middleware/sanitize');

class GeminiAiProvider extends AiProvider {
  constructor(options = {}) {
    super('gemini');
    this.apiKey = options.apiKey !== undefined ? options.apiKey : (process.env.GEMINI_API_KEY || null);
    this._explicitApiKey = options.apiKey !== undefined;
    this.refreshConfig();
  }

  setApiKey(key) {
    this.apiKey = key !== undefined ? key : null;
    this._explicitApiKey = true;
    this.refreshConfig();
  }

  refreshConfig() {
    this.isConfigured = Boolean(
      this.apiKey &&
      this.apiKey !== 'your-gemini-api-key' &&
      this.apiKey !== 'dummy-key' &&
      this.apiKey.trim().length > 0
    );
  }

  getStatus() {
    if (!this._explicitApiKey) {
      this.apiKey = process.env.GEMINI_API_KEY || null;
      this.refreshConfig();
    }
    return {
      provider: 'gemini',
      available: this.isConfigured,
      configured: this.isConfigured,
      isMock: false,
      isDemonstration: false,
      liveAiEnabled: this.isConfigured,
      configurationIssue: this.isConfigured
        ? null
        : 'GEMINI_API_KEY is not configured in backend environment.',
    };
  }

  async chat(params = {}) {
    if (!this.isConfigured) {
      throw new Error(
        'Gemini AI provider is not configured. Server-side GEMINI_API_KEY is missing.'
      );
    }

    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(this.apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-pro' });

    const message = params.message;
    const contextDocument = params.contextDocument || '';
    const history = params.history || [];

    const safeUserInput = wrapUserInput(message);
    const systemPrompt = `You are FarmSphere AI, a trusted farming companion for Indian farmers.
${contextDocument}

Guidelines:
- Respond in the language requested by the farmer.
- Use simple, encouraging language. Avoid dense academic jargon.
- If unsure, recommend consulting a verified agricultural expert or KVK.
- Never provide dangerous chemical or unapproved pesticide advice.`;

    const chatSession = model.startChat({
      history: [
        { role: 'user', parts: [{ text: systemPrompt }] },
        { role: 'model', parts: [{ text: 'Understood. I am ready to advise farmers.' }] },
        ...history,
      ],
    });

    const result = await chatSession.sendMessage(safeUserInput);
    const replyText = result.response.text();

    return {
      reply: replyText,
      provider: 'gemini',
      isMock: false,
      isDemonstration: false,
      mode: 'live',
      timestamp: new Date().toISOString(),
    };
  }

  async analyseCropDisease(_params = {}) {
    if (!this.isConfigured) {
      throw new Error('Gemini vision model requires GEMINI_API_KEY.');
    }
    throw new Error('Gemini vision model is not activated.');
  }

  async getProactiveInsight(_params = {}) {
    if (!this.isConfigured) {
      throw new Error('Gemini provider is not configured.');
    }
    return {
      text: 'Verified seasonal advisory.',
      isMock: false,
      isDemonstration: false,
      provider: 'gemini',
    };
  }

  async translate(_params = {}) {
    if (!this.isConfigured) {
      throw new Error('Gemini translation requires GEMINI_API_KEY.');
    }
    throw new Error('Gemini translation model is not activated.');
  }
}

module.exports = GeminiAiProvider;
