/**
 * FarmSphere AI — Base AI Provider Interface
 *
 * Defines the contract that every AI provider (Mock, Gemini, OpenAI, Claude, etc.)
 * must implement. This ensures the rest of the backend and frontend remain completely
 * decoupled from specific AI vendor SDKs or implementations.
 */

class AiProvider {
  /**
   * @param {string} name - Unique identifier for the provider (e.g. 'mock', 'gemini')
   */
  constructor(name) {
    if (!name || typeof name !== 'string') {
      throw new Error('AiProvider must be initialized with a non-empty name string.');
    }
    this.name = name;
  }

  /**
   * Process a conversational agricultural query.
   *
   * @param {object} params
   * @param {string} params.message - Sanitized user message
   * @param {string} [params.contextDocument] - Farmer context document string
   * @param {Array}  [params.history] - Array of previous {sender/role, text/content} messages
   * @param {string} [params.language] - Farmer preferred language code (en|hi|mr|kn|te)
   * @param {object} [params.farmerProfile] - Farmer profile details from database
   * @param {string} [params.userId] - Supabase user ID
   * @returns {Promise<{ reply: string, provider: string, isMock: boolean, isDemonstration: boolean, mode: string, metadata?: object }>}
   */
  async chat(_params) {
    throw new Error(`chat() method must be implemented by provider "${this.name}".`);
  }

  /**
   * Analyse an uploaded crop disease photograph.
   *
   * @param {object} params
   * @param {Buffer} [params.imageBuffer] - Binary image buffer
   * @param {string} [params.mimeType] - Image MIME type
   * @param {string} [params.cropType] - Crop name (e.g. 'Tomato')
   * @param {string} [params.language] - Target language
   * @returns {Promise<{ disease: string, confidence: number, description: string, recommendations: string[], isMock: boolean, isDemonstration: boolean }>}
   */
  async analyseCropDisease(_params) {
    throw new Error(`analyseCropDisease() method must be implemented by provider "${this.name}".`);
  }

  /**
   * Generate a proactive daily insight for the farmer dashboard.
   *
   * @param {object} params
   * @param {string} [params.contextDocument]
   * @param {object} [params.farmerProfile]
   * @param {string} [params.language]
   * @returns {Promise<{ text: string, isMock: boolean, isDemonstration: boolean, provider: string }>}
   */
  async getProactiveInsight(_params) {
    throw new Error(`getProactiveInsight() method must be implemented by provider "${this.name}".`);
  }

  /**
   * Translate agricultural text into a target regional language.
   *
   * @param {object} params
   * @param {string} params.text - Source text
   * @param {string} params.targetLanguage - Target language code or name
   * @returns {Promise<{ translatedText: string, targetLanguage: string, isMock: boolean }>}
   */
  async translate(_params) {
    throw new Error(`translate() method must be implemented by provider "${this.name}".`);
  }

  /**
   * Check provider readiness, configuration, and operational status.
   *
   * @returns {{ provider: string, available: boolean, isMock: boolean, isDemonstration: boolean, liveAiEnabled: boolean, configured: boolean, configurationIssue: string | null }}
   */
  getStatus() {
    return {
      provider: this.name,
      available: true,
      isMock: false,
      isDemonstration: false,
      liveAiEnabled: true,
      configured: true,
      configurationIssue: null,
    };
  }
}

module.exports = AiProvider;
