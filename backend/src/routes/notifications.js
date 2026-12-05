/**
 * Notification routes.
 *
 * All routes are mounted behind `verifyAuth` in `src/app.js`, which sets `req.user`.
 * Farmer identity is always derived from `req.user.id` — never from request params/body/query.
 */
const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_TYPES = new Set(['emergency', 'reminder', 'scheme', 'ai', 'system']);

let defaultSupabase = null;
function getSupabaseClient(req) {
  if (req?.app?.locals?.supabase) {
    return req.app.locals.supabase;
  }
  if (!defaultSupabase) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new Error('Supabase configuration is missing (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
    }
    defaultSupabase = createClient(url, key);
  }
  return defaultSupabase;
}

function parsePositiveInt(value, defaultValue, maxValue) {
  if (value === undefined || value === null || value === '') {
    return { valid: true, value: defaultValue };
  }
  const str = String(value).trim();
  if (!/^\d+$/.test(str)) {
    return { valid: false };
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 1 || (maxValue && num > maxValue)) {
    return { valid: false };
  }
  return { valid: true, value: num };
}

// GET /api/notifications/unread-count — get unread count for authenticated farmer
router.get('/unread-count', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const supabase = getSupabaseClient(req);
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) {
      console.error('[NOTIFICATIONS UNREAD COUNT ERROR]', error.message);
      return res.status(500).json({ error: 'Failed to retrieve unread notification count.' });
    }

    return res.json({ unreadCount: count ?? 0 });
  } catch (err) {
    console.error('[NOTIFICATIONS UNREAD COUNT EXCEPTION]', err.message);
    return res.status(500).json({ error: 'Failed to retrieve unread notification count.' });
  }
});

// GET /api/notifications — get paginated notifications for authenticated farmer
router.get('/', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const pageParsed = parsePositiveInt(req.query.page, 1);
    if (!pageParsed.valid) {
      return res.status(400).json({ error: 'Invalid page parameter. Must be a positive integer.' });
    }

    const limitParsed = parsePositiveInt(req.query.limit, 20, 100);
    if (!limitParsed.valid) {
      return res.status(400).json({ error: 'Invalid limit parameter. Must be an integer between 1 and 100.' });
    }

    const page = pageParsed.value;
    const limit = limitParsed.value;
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const rawType = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : '';
    if (rawType && rawType !== 'all' && !VALID_TYPES.has(rawType)) {
      return res.status(400).json({
        error: `Invalid notification type. Allowed values: ${Array.from(VALID_TYPES).join(', ')}.`,
      });
    }

    const unreadOnly = req.query.unread_only === 'true';

    const supabase = getSupabaseClient(req);

    let listQuery = supabase
      .from('notifications')
      .select('id, user_id, title, body, type, language, is_read, link, created_at', { count: 'exact' })
      .eq('user_id', userId);

    if (rawType && rawType !== 'all') {
      listQuery = listQuery.eq('type', rawType);
    }
    if (unreadOnly) {
      listQuery = listQuery.eq('is_read', false);
    }

    const [listResult, unreadResult] = await Promise.all([
      listQuery.order('created_at', { ascending: false }).range(from, to),
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_read', false),
    ]);

    if (listResult.error) {
      console.error('[NOTIFICATIONS FETCH ERROR]', listResult.error.message);
      return res.status(500).json({ error: 'Failed to retrieve notifications.' });
    }

    if (unreadResult.error) {
      console.error('[NOTIFICATIONS UNREAD FETCH ERROR]', unreadResult.error.message);
      return res.status(500).json({ error: 'Failed to retrieve notifications.' });
    }

    const notifications = listResult.data || [];
    const total = listResult.count ?? notifications.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return res.json({
      notifications,
      unreadCount: unreadResult.count ?? 0,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages,
      },
    });
  } catch (err) {
    console.error('[NOTIFICATIONS FETCH EXCEPTION]', err.message);
    return res.status(500).json({ error: 'Failed to retrieve notifications.' });
  }
});

// PATCH /api/notifications/read-all — mark all unread notifications as read for current farmer
router.patch('/read-all', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const supabase = getSupabaseClient(req);
    const { data, error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false)
      .select('id');

    if (error) {
      console.error('[NOTIFICATIONS READ-ALL ERROR]', error.message);
      return res.status(500).json({ error: 'Failed to mark notifications as read.' });
    }

    return res.json({
      success: true,
      updatedCount: Array.isArray(data) ? data.length : 0,
      unreadCount: 0,
    });
  } catch (err) {
    console.error('[NOTIFICATIONS READ-ALL EXCEPTION]', err.message);
    return res.status(500).json({ error: 'Failed to mark notifications as read.' });
  }
});

// PATCH /api/notifications/:id/read — mark single notification as read (owned by current farmer)
router.patch('/:id/read', async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { id } = req.params;
    if (!id || !UUID_REGEX.test(id)) {
      return res.status(400).json({ error: 'Invalid notification ID format.' });
    }

    const supabase = getSupabaseClient(req);
    const { data, error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)
      .eq('user_id', userId)
      .select('id, user_id, title, body, type, language, is_read, link, created_at')
      .maybeSingle();

    if (error) {
      console.error('[NOTIFICATIONS MARK-READ ERROR]', error.message);
      return res.status(500).json({ error: 'Failed to mark notification as read.' });
    }

    if (!data) {
      return res.status(404).json({ error: 'Notification not found.' });
    }

    return res.json({
      success: true,
      id: data.id,
      notification: data,
    });
  } catch (err) {
    console.error('[NOTIFICATIONS MARK-READ EXCEPTION]', err.message);
    return res.status(500).json({ error: 'Failed to mark notification as read.' });
  }
});

module.exports = router;
