/**
 * Crop calendar routes.
 */
const express = require('express');
const router = express.Router();

// GET /api/calendar — get farmer's crop plans
router.get('/', async (req, res) => {
  // TODO: fetch farmer_crop_plans for req.user.id
  res.status(501).json({ message: 'Not implemented yet' });
});

// POST /api/calendar/plan — create a new crop plan (AI-generated tasks)
router.post('/plan', async (req, res) => {
  // TODO: receive crop_type + sow_date
  // TODO: look up crop_calendar_templates for crop + season
  // TODO: hydrate tasks with actual dates based on sow_date
  // TODO: insert farmer_crop_plans
  res.status(501).json({ message: 'Not implemented yet' });
});

// PATCH /api/calendar/task/:taskId — mark task complete/snooze
router.patch('/task/:taskId', async (req, res) => {
  // TODO: update task completion flag in farmer_crop_plans.tasks jsonb
  // TODO: recalculate crop health score factors if needed
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
