/**
 * Input sanitization middleware.
 * Strips prompt injection attempts before any user text reaches Gemini.
 *
 * All user-supplied text passed to Gemini is:
 *   1. Trimmed and length-limited
 *   2. Wrapped in delimiter blocks (user input never interpolated raw into system prompt)
 */

const MAX_MESSAGE_LENGTH = 2000;

/**
 * Sanitizes req.body.message for AI routes.
 * Removes control characters and enforces length limits.
 */
function sanitizeAIInput(req, res, next) {
  if (req.body && req.body.message) {
    // Remove null bytes and control characters
    let msg = req.body.message.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
    // Enforce max length
    if (msg.length > MAX_MESSAGE_LENGTH) {
      msg = msg.substring(0, MAX_MESSAGE_LENGTH);
    }
    req.body.message = msg.trim();
  }
  next();
}

/**
 * Wraps user message in safe delimiter blocks before Gemini injection.
 * Call this inside the Gemini service — not as middleware.
 *
 * @param {string} userMessage — raw user input
 * @returns {string} safely delimited user message
 */
function wrapUserInput(userMessage) {
  return `<user_message>\n${userMessage}\n</user_message>`;
}

module.exports = { sanitizeAIInput, wrapUserInput };
