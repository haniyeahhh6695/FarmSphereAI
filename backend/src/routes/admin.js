/**
 * Admin-only routes.
 */
const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');
const { requireRole } = require('../middleware/auth');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let defaultSupabase = null;
function getSupabaseClient(req) {
  if (req?.app?.locals?.supabase) {
    return req.app.locals.supabase;
  }
  if (!defaultSupabase && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    defaultSupabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );
  }
  return defaultSupabase;
}

router.use(requireRole('admin'));

// GET /api/admin/users
router.get('/users', async (req, res) => {
  res.status(501).json({ message: 'Not implemented yet' });
});

// GET /api/admin/consultants/pending
router.get('/consultants/pending', async (req, res) => {
  try {
    const supabase = getSupabaseClient(req);
    const { data, error } = await supabase
      .from('consultant_profiles')
      .select('*')
      .eq('verification_status', 'pending')
      .is('deleted_at', null);

    if (error) {
      return res.status(500).json({ error: 'Failed to fetch pending consultants.' });
    }

    return res.json({ consultants: data || [] });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to fetch pending consultants.' });
  }
});

// POST /api/admin/consultants/:id/verify
router.post('/consultants/:id/verify', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: 'Invalid consultant ID.' });
    }

    const supabase = getSupabaseClient(req);
    const nowIso = new Date().toISOString();

    const { data: updated, error } = await supabase
      .from('consultant_profiles')
      .update({
        verification_status: 'verified',
        verified_at: nowIso,
      })
      .eq('user_id', id)
      .select('*')
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: 'Failed to verify consultant.' });
    }
    if (!updated) {
      return res.status(404).json({ error: 'Consultant application not found.' });
    }

    await supabase.from('audit_log').insert({
      admin_id: req.user.id,
      action: 'verify_consultant',
      target_table: 'consultant_profiles',
      target_id: id,
      metadata: { verified_at: nowIso },
    });

    await supabase.from('notifications').insert({
      user_id: id,
      title: 'Consultant Profile Verified',
      body: 'Your agricultural consultant application has been approved by an administrator.',
      type: 'system',
      language: 'en',
      link: '/dashboard/consultants',
    });

    return res.json({ success: true, consultant: updated });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to verify consultant.' });
  }
});

// POST /api/admin/consultants/:id/suspend
router.post('/consultants/:id/suspend', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: 'Invalid consultant ID.' });
    }

    const supabase = getSupabaseClient(req);
    const { data: updated, error } = await supabase
      .from('consultant_profiles')
      .update({ verification_status: 'suspended' })
      .eq('user_id', id)
      .select('*')
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: 'Failed to suspend consultant.' });
    }
    if (!updated) {
      return res.status(404).json({ error: 'Consultant profile not found.' });
    }

    await supabase.from('audit_log').insert({
      admin_id: req.user.id,
      action: 'suspend_consultant',
      target_table: 'consultant_profiles',
      target_id: id,
      metadata: { reason: req.body?.reason || 'Suspended by admin' },
    });

    return res.json({ success: true, consultant: updated });
  } catch (_err) {
    return res.status(500).json({ error: 'Failed to suspend consultant.' });
  }
});

// GET /api/admin/analytics
router.get('/analytics', async (req, res) => {
  res.status(501).json({ message: 'Not implemented yet' });
});

module.exports = router;
