/**
 * Agriculture news routes — NewsAPI + Gemini translation for regional languages.
 */
const express = require('express');
const router = express.Router();

// GET /api/news?language=hi&page=1
router.get('/', async (req, res) => {
  // TODO: call newsService.getNews(language, page)
  // TODO: for en/hi use NewsAPI directly
  // TODO: for kn/mr/te use Gemini to translate English summaries
  // TODO: cache per language (TTL 1 hour)
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
