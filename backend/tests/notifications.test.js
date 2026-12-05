/**
 * FarmSphere AI — Notifications Module Test Suite
 *
 * Automated verification of:
 * 1. Notification retrieval & category/timestamp preservation
 * 2. Empty notification state
 * 3. Unread count endpoint
 * 4. Mark one notification as read & persistence
 * 5. Mark all notifications as read
 * 6. Pagination & query parameter validation
 * 7. Invalid notification IDs (400 / 404)
 * 8. Farmer data isolation (cross-farmer read/update blocked)
 * 9. Unauthorized requests (401)
 * 10. Supabase/database failure handling (500, no fake fallback data)
 *
 * Uses isolated in-memory test data and never modifies real farmer records.
 * Run with: node backend/tests/notifications.test.js
 */

const assert = require('assert');
const { EventEmitter } = require('events');
const path = require('path');
const express = require('express');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

process.env.NODE_ENV = 'test';

const { createApp } = require('../src/app');
const notificationsRouter = require('../src/routes/notifications');

const FARMER_A_ID = '00000000-0000-0000-0000-000000000001';
const FARMER_B_ID = '00000000-0000-0000-0000-000000000002';
const FARMER_EMPTY_ID = '00000000-0000-0000-0000-000000000003';

function createInitialRows() {
  return [
    {
      id: '11111111-1111-4111-8111-111111111101',
      user_id: FARMER_A_ID,
      title: 'Heavy Rainfall Alert',
      body: 'Moderate to heavy rain expected in your district over the next 24 hours.',
      type: 'emergency',
      language: 'en',
      is_read: false,
      link: '/dashboard/weather',
      created_at: '2026-12-05T10:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      user_id: FARMER_A_ID,
      title: 'Fertilizer Application Due',
      body: 'Second NPK dose is scheduled for your Tomato crop today.',
      type: 'reminder',
      language: 'en',
      is_read: false,
      link: '/dashboard/crop-calendar',
      created_at: '2026-12-05T08:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111103',
      user_id: FARMER_A_ID,
      title: 'PM-KISAN Installment Update',
      body: 'Check your beneficiary status for the upcoming installment.',
      type: 'scheme',
      language: 'en',
      is_read: true,
      link: null,
      created_at: '2026-12-04T15:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111104',
      user_id: FARMER_A_ID,
      title: 'Soil Moisture Insight',
      body: 'Pause drip irrigation for 24 hours based on forecast humidity.',
      type: 'ai',
      language: 'en',
      is_read: false,
      link: '/dashboard/ai',
      created_at: '2026-12-04T12:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111105',
      user_id: FARMER_A_ID,
      title: 'Profile Verified',
      body: 'Your farm profile details were saved.',
      type: 'system',
      language: 'en',
      is_read: true,
      link: '/dashboard/farm',
      created_at: '2026-12-03T09:00:00.000Z',
    },
    {
      id: '22222222-2222-4222-8222-222222222201',
      user_id: FARMER_B_ID,
      title: 'Farmer B Private Alert',
      body: 'This belongs strictly to Farmer B.',
      type: 'emergency',
      language: 'en',
      is_read: false,
      link: null,
      created_at: '2026-12-05T11:00:00.000Z',
    },
  ];
}

/**
 * Minimal in-memory Supabase query builder mock for the `notifications` table.
 */
function createMockSupabase(rowsRef, options = {}) {
  return {
    from(table) {
      assert.strictEqual(table, 'notifications');
      let mode = 'select';
      let selectOptions = {};
      let updatePayload = null;
      const filters = [];
      let orderConfig = null;
      let rangeConfig = null;
      let singleMode = null;

      const builder = {
        select(_columns, opts = {}) {
          if (mode === 'select') {
            selectOptions = opts;
          }
          return builder;
        },
        update(payload) {
          mode = 'update';
          updatePayload = payload;
          return builder;
        },
        eq(col, val) {
          filters.push({ col, val });
          return builder;
        },
        order(col, { ascending = true } = {}) {
          orderConfig = { col, ascending };
          return builder;
        },
        range(from, to) {
          rangeConfig = { from, to };
          return builder;
        },
        maybeSingle() {
          singleMode = 'maybeSingle';
          return execute();
        },
        then(resolve, reject) {
          return execute().then(resolve, reject);
        },
      };

      async function execute() {
        if (options.simulateError) {
          return { data: null, count: null, error: { message: options.simulateError } };
        }

        const matches = (row) => filters.every((f) => row[f.col] === f.val);

        if (mode === 'update') {
          const updated = [];
          for (const row of rowsRef) {
            if (matches(row)) {
              Object.assign(row, updatePayload);
              updated.push({ ...row });
            }
          }
          if (singleMode === 'maybeSingle') {
            return { data: updated[0] || null, error: null };
          }
          return { data: updated, error: null };
        }

        let filtered = rowsRef.filter(matches).map((r) => ({ ...r }));

        if (orderConfig) {
          filtered.sort((a, b) => {
            const cmp = String(a[orderConfig.col]).localeCompare(String(b[orderConfig.col]));
            return orderConfig.ascending ? cmp : -cmp;
          });
        }

        const totalCount = filtered.length;

        if (selectOptions.head) {
          return { data: null, count: totalCount, error: null };
        }

        if (rangeConfig) {
          filtered = filtered.slice(rangeConfig.from, rangeConfig.to + 1);
        }

        if (singleMode === 'maybeSingle') {
          return { data: filtered[0] || null, error: null };
        }

        return {
          data: filtered,
          count: selectOptions.count === 'exact' ? totalCount : null,
          error: null,
        };
      }

      return builder;
    },
  };
}

function requestJson(app, method, urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const normalizedHeaders = {};
    for (const [k, v] of Object.entries(headers)) {
      normalizedHeaders[k.toLowerCase()] = v;
    }

    const req = new EventEmitter();
    req.method = method;
    req.url = urlPath;
    req.originalUrl = urlPath;
    req.headers = normalizedHeaders;
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = req.connection;
    req.ip = '127.0.0.1';
    req.get = (name) => normalizedHeaders[String(name).toLowerCase()];
    req.header = req.get;

    const chunks = [];
    const resHeaders = {};
    const res = new EventEmitter();
    res.statusCode = 200;
    res.locals = {};
    res.headersSent = false;
    res.setHeader = (name, value) => {
      resHeaders[String(name).toLowerCase()] = value;
    };
    res.getHeader = (name) => resHeaders[String(name).toLowerCase()];
    res.removeHeader = (name) => {
      delete resHeaders[String(name).toLowerCase()];
    };
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.set = (field, val) => {
      if (typeof field === 'object') {
        for (const [k, v] of Object.entries(field)) res.setHeader(k, v);
      } else {
        res.setHeader(field, val);
      }
      return res;
    };
    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      res.headersSent = true;
      res.emit('finish');
      const raw = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = raw ? JSON.parse(raw) : null;
      } catch {
        json = raw;
      }
      resolve({ status: res.statusCode, body: json });
    };
    res.json = (obj) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(obj));
      return res;
    };
    res.send = (body) => {
      if (typeof body === 'object' && !Buffer.isBuffer(body)) {
        return res.json(body);
      }
      res.end(body);
      return res;
    };

    try {
      app(req, res, (err) => {
        if (err) reject(err);
      });
      // Emit end on next tick in case body-parser waits on stream
      process.nextTick(() => req.emit('end'));
    } catch (err) {
      reject(err);
    }
  });
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 Starting FarmSphereAI Notifications Test Suite');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ FAIL: ${name}`);
      console.error(`     ${err.message}`);
      failed++;
    }
  }

  // ── App 1: Full Express app with real verifyAuth middleware ──
  const rows = createInitialRows();
  const fullApp = createApp({ disableRateLimit: true });
  fullApp.locals.supabase = createMockSupabase(rows);
  const fullBaseUrl = fullApp;

  // ── App 2: Isolated router app allowing multi-farmer switching ──
  let activeUser = { id: FARMER_A_ID, role: 'farmer', language: 'en' };
  const isolatedApp = express();
  isolatedApp.use(express.json());
  isolatedApp.locals.supabase = createMockSupabase(rows);
  isolatedApp.use(
    '/api/notifications',
    (req, res, next) => {
      if (!activeUser) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
      req.user = activeUser;
      next();
    },
    notificationsRouter
  );
  const isolatedBaseUrl = isolatedApp;

  try {
    // 1. Unauthorized requests
    await test('Unauthorized request without token returns 401', async () => {
      const res = await requestJson(fullBaseUrl, 'GET', '/api/notifications');
      assert.strictEqual(res.status, 401);
      assert.ok(res.body.error);
    });

    await test('Unauthorized request to unread-count returns 401', async () => {
      const res = await requestJson(fullBaseUrl, 'GET', '/api/notifications/unread-count');
      assert.strictEqual(res.status, 401);
    });

    // 2. Notification retrieval & ordering & categories
    await test('Notification retrieval returns Farmer A records ordered newest-first with categories and timestamps', async () => {
      const res = await requestJson(fullBaseUrl, 'GET', '/api/notifications', {
        Authorization: 'Bearer farmsphere-test-token',
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.notifications.length, 5);
      assert.strictEqual(res.body.unreadCount, 3);
      assert.strictEqual(res.body.notifications[0].id, '11111111-1111-4111-8111-111111111101');
      assert.strictEqual(res.body.notifications[0].type, 'emergency');
      assert.strictEqual(res.body.notifications[0].created_at, '2026-12-05T10:00:00.000Z');
      assert.deepStrictEqual(res.body.pagination, {
        page: 1,
        limit: 20,
        total: 5,
        totalPages: 1,
        hasMore: false,
      });
    });

    // 3. Farmer data isolation (cannot spoof user_id via query param)
    await test('Farmer data isolation: ignores user_id query param and never returns Farmer B data', async () => {
      const res = await requestJson(
        fullBaseUrl,
        'GET',
        `/api/notifications?user_id=${FARMER_B_ID}`,
        { Authorization: 'Bearer farmsphere-test-token' }
      );
      assert.strictEqual(res.status, 200);
      const ids = res.body.notifications.map((n) => n.user_id);
      assert.ok(ids.every((id) => id === FARMER_A_ID));
      assert.ok(!ids.includes(FARMER_B_ID));
    });

    // 4. Empty notification state
    await test('Empty notification state returns empty array, 0 unreadCount, and pagination total 0', async () => {
      activeUser = { id: FARMER_EMPTY_ID, role: 'farmer', language: 'en' };
      const res = await requestJson(isolatedBaseUrl, 'GET', '/api/notifications');
      assert.strictEqual(res.status, 200);
      assert.deepStrictEqual(res.body.notifications, []);
      assert.strictEqual(res.body.unreadCount, 0);
      assert.strictEqual(res.body.pagination.total, 0);
      assert.strictEqual(res.body.pagination.totalPages, 0);
      assert.strictEqual(res.body.pagination.hasMore, false);
    });

    // 5. Unread count
    await test('GET /api/notifications/unread-count returns accurate unread count per farmer', async () => {
      activeUser = { id: FARMER_A_ID, role: 'farmer', language: 'en' };
      const resA = await requestJson(isolatedBaseUrl, 'GET', '/api/notifications/unread-count');
      assert.strictEqual(resA.status, 200);
      assert.strictEqual(resA.body.unreadCount, 3);

      activeUser = { id: FARMER_B_ID, role: 'farmer', language: 'en' };
      const resB = await requestJson(isolatedBaseUrl, 'GET', '/api/notifications/unread-count');
      assert.strictEqual(resB.status, 200);
      assert.strictEqual(resB.body.unreadCount, 1);
    });

    // 6. Pagination
    await test('Pagination slices results accurately and reports hasMore', async () => {
      activeUser = { id: FARMER_A_ID, role: 'farmer', language: 'en' };
      const page1 = await requestJson(isolatedBaseUrl, 'GET', '/api/notifications?page=1&limit=2');
      assert.strictEqual(page1.status, 200);
      assert.strictEqual(page1.body.notifications.length, 2);
      assert.strictEqual(page1.body.pagination.page, 1);
      assert.strictEqual(page1.body.pagination.limit, 2);
      assert.strictEqual(page1.body.pagination.total, 5);
      assert.strictEqual(page1.body.pagination.totalPages, 3);
      assert.strictEqual(page1.body.pagination.hasMore, true);

      const page3 = await requestJson(isolatedBaseUrl, 'GET', '/api/notifications?page=3&limit=2');
      assert.strictEqual(page3.status, 200);
      assert.strictEqual(page3.body.notifications.length, 1);
      assert.strictEqual(page3.body.pagination.hasMore, false);
    });

    await test('Invalid pagination parameters return 400 Bad Request', async () => {
      const badPage = await requestJson(isolatedBaseUrl, 'GET', '/api/notifications?page=0');
      assert.strictEqual(badPage.status, 400);

      const badLimit = await requestJson(isolatedBaseUrl, 'GET', '/api/notifications?limit=500');
      assert.strictEqual(badLimit.status, 400);
    });

    // 7. Invalid notification IDs
    await test('Invalid notification UUID returns 400 Bad Request', async () => {
      const res = await requestJson(fullBaseUrl, 'PATCH', '/api/notifications/not-a-uuid/read', {
        Authorization: 'Bearer farmsphere-test-token',
      });
      assert.strictEqual(res.status, 400);
      assert.ok(res.body.error.includes('Invalid notification ID'));
    });

    await test('Non-existent notification UUID returns 404 Not Found', async () => {
      const res = await requestJson(
        fullBaseUrl,
        'PATCH',
        '/api/notifications/99999999-9999-4999-8999-999999999999/read',
        { Authorization: 'Bearer farmsphere-test-token' }
      );
      assert.strictEqual(res.status, 404);
    });

    // 8. Farmer isolation on mark-as-read
    await test('Farmer A cannot mark Farmer B notification as read (returns 404, preserves unread state)', async () => {
      const res = await requestJson(
        fullBaseUrl,
        'PATCH',
        '/api/notifications/22222222-2222-4222-8222-222222222201/read',
        { Authorization: 'Bearer farmsphere-test-token' }
      );
      assert.strictEqual(res.status, 404);

      const farmerBRow = rows.find((r) => r.id === '22222222-2222-4222-8222-222222222201');
      assert.strictEqual(farmerBRow.is_read, false);
    });

    // 9. Mark one as read & verify persistence
    await test('Mark one notification as read updates record and decrements unreadCount', async () => {
      const targetId = '11111111-1111-4111-8111-111111111101';
      const patchRes = await requestJson(
        fullBaseUrl,
        'PATCH',
        `/api/notifications/${targetId}/read`,
        { Authorization: 'Bearer farmsphere-test-token' }
      );
      assert.strictEqual(patchRes.status, 200);
      assert.strictEqual(patchRes.body.success, true);
      assert.strictEqual(patchRes.body.notification.is_read, true);

      const countRes = await requestJson(fullBaseUrl, 'GET', '/api/notifications/unread-count', {
        Authorization: 'Bearer farmsphere-test-token',
      });
      assert.strictEqual(countRes.status, 200);
      assert.strictEqual(countRes.body.unreadCount, 2);
    });

    // 10. Mark all as read (only affects authenticated farmer)
    await test('Mark all as read updates all remaining unread for Farmer A without affecting Farmer B', async () => {
      const res = await requestJson(fullBaseUrl, 'PATCH', '/api/notifications/read-all', {
        Authorization: 'Bearer farmsphere-test-token',
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.updatedCount, 2);
      assert.strictEqual(res.body.unreadCount, 0);

      // Farmer B's notification must still be unread
      const farmerBRow = rows.find((r) => r.id === '22222222-2222-4222-8222-222222222201');
      assert.strictEqual(farmerBRow.is_read, false);
    });

    // 11. Supabase / database failure handling
    await test('Supabase database errors return 500 error responses instead of fake empty lists', async () => {
      fullApp.locals.supabase = createMockSupabase(rows, {
        simulateError: 'Connection to Supabase timed out',
      });

      const listRes = await requestJson(fullBaseUrl, 'GET', '/api/notifications', {
        Authorization: 'Bearer farmsphere-test-token',
      });
      assert.strictEqual(listRes.status, 500);
      assert.ok(listRes.body.error);
      assert.strictEqual(listRes.body.notifications, undefined);

      const countRes = await requestJson(fullBaseUrl, 'GET', '/api/notifications/unread-count', {
        Authorization: 'Bearer farmsphere-test-token',
      });
      assert.strictEqual(countRes.status, 500);

      const readOneRes = await requestJson(
        fullBaseUrl,
        'PATCH',
        '/api/notifications/11111111-1111-4111-8111-111111111101/read',
        { Authorization: 'Bearer farmsphere-test-token' }
      );
      assert.strictEqual(readOneRes.status, 500);

      const readAllRes = await requestJson(fullBaseUrl, 'PATCH', '/api/notifications/read-all', {
        Authorization: 'Bearer farmsphere-test-token',
      });
      assert.strictEqual(readAllRes.status, 500);
    });
  } finally {
    // No external servers to close (in-process Express dispatch)
  }

  console.log('\n====================================================');
  console.log(`🏁 Test Results: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
