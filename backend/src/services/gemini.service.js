/**
 * Gemini AI Service
 * Wraps Google Generative AI SDK for all LLM calls.
 * Language instruction is always injected via the FarmerContextDocument.
 */

const { GoogleGenerativeAI } = require('@google/generative-ai');
const { wrapUserInput } = require('../middleware/sanitize');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Default model for text generation
const MODEL_TEXT = 'gemini-1.5-pro';
// Vision model for crop disease detection
const MODEL_VISION = 'gemini-1.5-pro-vision';

/**
 * Send a chat message with farmer context injected.
 *
 * @param {string} contextDocument - FarmerContextDocument string
 * @param {string} userMessage - sanitized user input
 * @param {Array}  history - previous {role, parts} messages for this session
 * @returns {Promise<string>} AI response text
 */
async function chat(contextDocument, userMessage, history = []) {
  // TODO: implement full chat with context injection
  const model = genAI.getGenerativeModel({ model: MODEL_TEXT });
  const safeUserInput = wrapUserInput(userMessage);

  const systemPrompt = `You are FarmSphere AI, a trusted farming companion for Indian farmers.
${contextDocument}

Guidelines:
- Respond ONLY in the language specified in the FARMER CONTEXT above.
- Use simple, encouraging language. Avoid technical jargon.
- If unsure, recommend consulting a verified agricultural expert.
- Never provide dangerous chemical or pesticide advice.`;

  const chat = model.startChat({
    history: [
      { role: 'user', parts: [{ text: systemPrompt }] },
      { role: 'model', parts: [{ text: 'Understood. I am ready to help farmers.' }] },
      ...history,
    ],
  });

  const result = await chat.sendMessage(safeUserInput);
  return result.response.text();
}

/**
 * Analyse a crop disease image.
 *
 * @param {Buffer} imageBuffer - image data
 * @param {string} mimeType - e.g. 'image/jpeg'
 * @param {string} cropType - e.g. 'Tomato'
 * @param {string} language - farmer's language code (en|hi|kn|mr|te)
 * @returns {Promise<object>} { disease, confidence, description, recommendations }
 */
async function analyseCropDisease(imageBuffer, mimeType, cropType, language) {
  // TODO: implement vision API call
  throw new Error('Not implemented yet');
}

/**
 * Translate text into a target language using Gemini.
 * Used for news, scheme descriptions, and notifications.
 *
 * @param {string} text - source text (English)
 * @param {string} targetLanguage - full language name e.g. 'Kannada'
 * @returns {Promise<string>} translated text
 */
async function translate(text, targetLanguage) {
  // TODO: implement translation with farming-domain instruction
  throw new Error('Not implemented yet');
}

module.exports = { chat, analyseCropDisease, translate };
