/**
 * Crop calendar routes.
 */
const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// GET /api/calendar — get farmer's crop plans
router.get('/', async (req, res) => {
  try {
    const { data: plans, error } = await supabase
      .from('farmer_crop_plans')
      .select('*')
      .eq('farmer_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) {
      return res.json({ plans: [], status: 'no_plans' });
    }

    return res.json({ plans: plans || [] });
  } catch (_err) {
    return res.json({ plans: [], status: 'no_plans' });
  }
});

// POST /api/calendar/plan — create a new crop plan
router.post('/plan', async (req, res) => {
  try {
    const { crop_type, sow_date, expected_harvest_date, tasks } = req.body;

    if (!crop_type) {
      return res.status(400).json({ error: 'crop_type is required.' });
    }

    let planTasks = tasks;

    // If no tasks provided, check for existing template
    if (!planTasks || !Array.isArray(planTasks) || planTasks.length === 0) {
      const { data: template } = await supabase
        .from('crop_calendar_templates')
        .select('tasks')
        .ilike('crop_type', `%${crop_type}%`)
        .maybeSingle();

      if (template && Array.isArray(template.tasks) && template.tasks.length > 0) {
        planTasks = template.tasks;
      } else {
        // Default tasks for new crop plan
        planTasks = [
          {
            id: 't-1',
            title: 'Initial soil preparation & basal fertilizer application',
            category: 'fertilizer',
            dueDate: 'Day 1',
            status: 'pending',
            completed: false,
          },
          {
            id: 't-2',
            title: 'Sowing seeds / Transplanting seedlings',
            category: 'harvest',
            dueDate: 'Day 5',
            status: 'pending',
            completed: false,
          },
          {
            id: 't-3',
            title: 'First light irrigation cycle',
            category: 'irrigation',
            dueDate: 'Day 7',
            status: 'pending',
            completed: false,
          },
          {
            id: 't-4',
            title: 'Monitor early growth & weed control check',
            category: 'pest',
            dueDate: 'Day 14',
            status: 'pending',
            completed: false,
          },
        ];
      }
    }

    const newPlan = {
      farmer_id: req.user.id,
      crop_type,
      sow_date: sow_date || new Date().toISOString().split('T')[0],
      expected_harvest_date: expected_harvest_date || null,
      tasks: planTasks,
    };

    const { data: inserted, error } = await supabase
      .from('farmer_crop_plans')
      .insert(newPlan)
      .select('*')
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    return res.status(201).json({ plan: inserted });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create crop plan.' });
  }
});

// PATCH /api/calendar/task/:taskId — mark task complete/snooze
router.patch('/task/:taskId', async (req, res) => {
  try {
    const { taskId } = req.params;
    const { plan_id, completed, status } = req.body;

    let query = supabase.from('farmer_crop_plans').select('*').eq('farmer_id', req.user.id);
    if (plan_id) {
      query = query.eq('id', plan_id);
    }

    const { data: plans, error: fetchErr } = await query;
    if (fetchErr || !plans || plans.length === 0) {
      return res.status(404).json({ error: 'Crop plan not found.' });
    }

    // Find plan containing target task ID
    let targetPlan = null;
    let taskIndex = -1;

    for (const p of plans) {
      if (Array.isArray(p.tasks)) {
        const idx = p.tasks.findIndex((t) => t.id === taskId);
        if (idx !== -1) {
          targetPlan = p;
          taskIndex = idx;
          break;
        }
      }
    }

    if (!targetPlan || taskIndex === -1) {
      return res.status(404).json({ error: 'Task not found in user crop plans.' });
    }

    const isCompleted = completed !== undefined ? Boolean(completed) : true;
    const updatedTasks = [...targetPlan.tasks];
    updatedTasks[taskIndex] = {
      ...updatedTasks[taskIndex],
      completed: isCompleted,
      status: status || (isCompleted ? 'completed' : 'pending'),
      completed_at: isCompleted ? new Date().toISOString() : null,
    };

    const { data: updated, error: updateErr } = await supabase
      .from('farmer_crop_plans')
      .update({ tasks: updatedTasks })
      .eq('id', targetPlan.id)
      .eq('farmer_id', req.user.id)
      .select('*')
      .single();

    if (updateErr) {
      return res.status(400).json({ error: updateErr.message });
    }

    return res.json({ success: true, plan: updated });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update task status.' });
  }
});

module.exports = router;
