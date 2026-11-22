/**
 * FarmSphere AI — Legacy Gemini Service Adapter
 *
 * Forwards requests to the unified provider-independent AiService.
 * Preserves backwards compatibility with existing route imports.
 */

const { aiService } = require('./ai/ai.service');

async function chat(contextDocument, userMessage, history = []) {
  const result = await aiService.chat({
    contextDocument,
    message: userMessage,
    history,
  });
  return result.reply;
}

async function analyseCropDisease(imageBuffer, mimeType, cropType, language) {
  return aiService.analyseCropDisease({
    imageBuffer,
    mimeType,
    cropType,
    language,
  });
}

async function translate(text, targetLanguage) {
  const result = await aiService.translate({ text, targetLanguage });
  return result.translatedText;
}

module.exports = { chat, analyseCropDisease, translate };
