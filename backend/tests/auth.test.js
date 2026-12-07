/**
 * FarmSphere AI — Demo OTP Login & First-Time Registration Test Suite
 *
 * Automated verification of all 14 requirements:
 * 1. Invalid phone number rejection (400)
 * 2. Valid 10-digit Indian phone number acceptance (+91[6-9]XXXXXXXXX)
 * 3. Backend 6-digit OTP generation
 * 4. Demo OTP payload in development mode ("DEMO OTP — NO SMS SENT")
 * 5. Correct OTP verification
 * 6. Incorrect OTP rejection with remaining attempts
 * 7. Expired OTP rejection (5-minute TTL)
 * 8. Too many verification attempts lockout (5 attempts -> 429)
 * 9. Resend OTP cooldown enforcement & new OTP issuance
 * 10. Existing farmer login (returns session, skips registration)
 * 11. First-time farmer registration (saves profile, returns session)
 * 12. Duplicate phone number prevention (never creates duplicate user rows)
 * 13. Production mode refuses simulated OTP (even if DEMO_OTP_ENABLED=true)
 * 14. Existing dashboard access & farmer data isolation
 *
 * Run with: node backend/tests/auth.test.js
 */

const assert = require('assert');
const { EventEmitter } = require('events');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { createApp } = require('../src/app');
const authRouter = require('../src/routes/auth');

function invokeApp(app, method, urlPath, headers = {}, body = null) {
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
    req.body = body;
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
    res.send = (b) => {
      if (typeof b === 'object' && !Buffer.isBuffer(b)) return res.json(b);
      res.end(b);
      return res;
    };

    try {
      app(req, res, (err) => {
        if (err) reject(err);
      });
      process.nextTick(() => req.emit('end'));
    } catch (err) {
      reject(err);
    }
  });
}

function createMockSupabaseClients() {
  const authUsers = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      phone: '+919876543210',
      email: 'farmer-919876543210@demo.farmsphere.local',
    },
  ];
  const dbTables = {
    users: [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        phone: '+919876543210',
        email: 'farmer-919876543210@demo.farmsphere.local',
        role: 'farmer',
        language: 'en',
        deleted_at: null,
      },
    ],
    farmer_profiles: [
      {
        user_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        name: 'Existing Farmer',
        state: 'Maharashtra',
        district: 'Pune',
        primary_crops: ['Tomato'],
        onboarding_done: true,
      },
    ],
    consent_records: [
      {
        id: 'consent-1',
        user_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        consent_given: true,
        policy_version: '1.0',
      },
    ],
    notifications: [
      {
        id: '11111111-1111-4111-8111-111111111101',
        user_id: '00000000-0000-0000-0000-000000000001',
        title: 'Test Alert',
        body: 'Test body',
        type: 'system',
        is_read: false,
        created_at: '2026-12-07T00:00:00Z',
      },
      {
        id: '22222222-2222-4222-8222-222222222201',
        user_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        title: 'Other Farmer Alert',
        body: 'Private',
        type: 'system',
        is_read: false,
        created_at: '2026-12-07T00:00:00Z',
      },
    ],
  };

  let prodSmsCalled = false;
  let userCounter = 1;

  const supabase = {
    auth: {
      admin: {
        async listUsers() {
          return { data: { users: authUsers }, error: null };
        },
        async createUser({ email, phone, user_metadata }) {
          userCounter += 1;
          const id = `bbbbbbbb-bbbb-4bbb-8bbb-${String(userCounter).padStart(12, '0')}`;
          const created = { id, email, phone, user_metadata };
          authUsers.push(created);
          return { data: { user: created }, error: null };
        },
        async updateUserById(id, attrs) {
          const idx = authUsers.findIndex((u) => u.id === id);
          if (idx >= 0) {
            authUsers[idx] = { ...authUsers[idx], ...attrs };
          }
          return { data: { user: authUsers[idx] }, error: null };
        },
        async signOut() {
          return { error: null };
        },
      },
      async signInWithOtp() {
        prodSmsCalled = true;
        return { data: {}, error: null };
      },
      async verifyOtp() {
        return { data: null, error: { message: 'Invalid OTP' } };
      },
    },
    from(table) {
      let mode = 'select';
      let payload = null;
      let conflictKey = null;
      const filters = [];
      let isSingle = null;

      const builder = {
        select() {
          return builder;
        },
        insert(row) {
          mode = 'insert';
          payload = row;
          return builder;
        },
        upsert(row, opts = {}) {
          mode = 'upsert';
          payload = row;
          conflictKey = opts.onConflict || 'id';
          return builder;
        },
        eq(col, val) {
          filters.push({ col, val });
          return builder;
        },
        order() {
          return builder;
        },
        range() {
          return builder;
        },
        maybeSingle() {
          isSingle = 'maybe';
          return execute();
        },
        single() {
          isSingle = 'single';
          return execute();
        },
        then(resolve, reject) {
          return execute().then(resolve, reject);
        },
      };

      async function execute() {
        const rows = dbTables[table] || [];

        if (mode === 'insert') {
          const newRow = { id: `row-${Date.now()}-${Math.random()}`, ...payload };
          rows.push(newRow);
          return { data: newRow, error: null };
        }

        if (mode === 'upsert') {
          const idx = rows.findIndex((r) => r[conflictKey] === payload[conflictKey]);
          let saved;
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...payload };
            saved = rows[idx];
          } else {
            saved = { ...payload };
            rows.push(saved);
          }
          if (isSingle) {
            return { data: saved, error: null };
          }
          return { data: [saved], error: null };
        }

        const matched = rows.filter((r) => filters.every((f) => r[f.col] === f.val));
        if (isSingle === 'maybe') {
          return { data: matched[0] || null, error: null };
        }
        if (isSingle === 'single') {
          return matched[0]
            ? { data: matched[0], error: null }
            : { data: null, error: { message: 'Not found' } };
        }
        return { data: matched, count: matched.length, error: null };
      }

      return builder;
    },
  };

  const supabaseAnon = {
    auth: {
      async signInWithPassword({ email }) {
        const user = authUsers.find((u) => u.email === email);
        if (!user) {
          return { data: null, error: { message: 'Invalid login credentials' } };
        }
        return {
          data: {
            session: {
              access_token: `mock-jwt-${user.id}`,
              refresh_token: `mock-refresh-${user.id}`,
              expires_in: 3600,
              token_type: 'bearer',
            },
            user,
          },
          error: null,
        };
      },
    },
  };

  return {
    supabase,
    supabaseAnon,
    dbTables,
    authUsers,
    wasProdSmsCalled: () => prodSmsCalled,
    resetProdSmsFlag: () => {
      prodSmsCalled = false;
    },
  };
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 Starting FarmSphereAI Auth & Demo OTP Test Suite');
  console.log('====================================================\n');

  const origNodeEnv = process.env.NODE_ENV;
  const origDemoOtp = process.env.DEMO_OTP_ENABLED;
  const origDemoAuth = process.env.DEMO_AUTH_ENABLED;

  process.env.NODE_ENV = 'development';
  process.env.DEMO_OTP_ENABLED = 'true';

  const mocks = createMockSupabaseClients();
  const app = createApp({ disableRateLimit: true });
  app.locals.supabase = mocks.supabase;
  app.locals.supabaseAnon = mocks.supabaseAnon;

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

  try {
    // 1. Invalid phone number
    await test('1. Invalid phone number rejected with 400', async () => {
      const r1 = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: '12345' });
      assert.strictEqual(r1.status, 400);
      const r2 = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: '+911234567890' });
      assert.strictEqual(r2.status, 400);
    });

    // 2, 3, 4. Valid 10-digit number, backend OTP generation, Demo OTP label
    let newFarmerOtp = null;
    const newFarmerPhone = '+919123456789';

    await test('2-4. Valid phone generates 6-digit demo OTP with "DEMO OTP — NO SMS SENT" label', async () => {
      const res = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: newFarmerPhone });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.demo_mode, true);
      assert.strictEqual(res.body.demo_label, 'DEMO OTP — NO SMS SENT');
      assert.match(res.body.demo_otp, /^\d{6}$/);
      assert.strictEqual(res.body.expires_in_seconds, 300);
      newFarmerOtp = res.body.demo_otp;
    });

    // 9a. Resend OTP cooldown
    await test('9a. Resend OTP enforces cooldown (429 when requested immediately)', async () => {
      const res = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: newFarmerPhone });
      assert.strictEqual(res.status, 429);
      assert.ok(res.body.retryAfterSeconds > 0);
    });

    // 6. Incorrect OTP
    await test('6. Incorrect OTP returns 401 with remaining attempts', async () => {
      const wrongOtp = newFarmerOtp === '000000' ? '999999' : '000000';
      const res = await invokeApp(
        app,
        'POST',
        '/api/auth/verify-otp',
        {},
        { phone: newFarmerPhone, token: wrongOtp }
      );
      assert.strictEqual(res.status, 401);
      assert.strictEqual(res.body.attemptsRemaining, 4);
    });

    // 5 & 11. Correct OTP for new farmer -> needs_registration -> complete-registration
    let regToken = null;
    await test('5. Correct OTP verifies new farmer and returns registration_token', async () => {
      const res = await invokeApp(
        app,
        'POST',
        '/api/auth/verify-otp',
        {},
        { phone: newFarmerPhone, token: newFarmerOtp }
      );
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.verified, true);
      assert.strictEqual(res.body.is_new_user, true);
      assert.strictEqual(res.body.needs_registration, true);
      assert.ok(res.body.registration_token);
      regToken = res.body.registration_token;
    });

    await test('11. First-time farmer registration saves profile and returns authenticated session', async () => {
      const res = await invokeApp(
        app,
        'POST',
        '/api/auth/complete-registration',
        {},
        {
          registration_token: regToken,
          name: 'Ramesh Patil',
          state: 'Maharashtra',
          district: 'Nashik',
          village: 'Niphad',
          language: 'mr',
          primary_crop: 'Onion',
        }
      );
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.session?.access_token);
      assert.strictEqual(res.body.user.phone, newFarmerPhone);
      assert.strictEqual(res.body.user.language, 'mr');
      assert.strictEqual(res.body.profile.name, 'Ramesh Patil');
      assert.strictEqual(res.body.profile.district, 'Nashik');
      assert.strictEqual(res.body.profile.onboarding_done, true);
    });

    // 10 & 12. Existing farmer login + duplicate phone prevention
    await test('10 & 12. Existing farmer login returns session without duplicate account creation', async () => {
      const usersBefore = mocks.dbTables.users.filter((u) => u.phone === newFarmerPhone).length;
      assert.strictEqual(usersBefore, 1);

      const sendRes = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: newFarmerPhone });
      assert.strictEqual(sendRes.status, 200);

      const verifyRes = await invokeApp(
        app,
        'POST',
        '/api/auth/verify-otp',
        {},
        { phone: newFarmerPhone, token: sendRes.body.demo_otp }
      );
      assert.strictEqual(verifyRes.status, 200);
      assert.strictEqual(verifyRes.body.is_new_user, false);
      assert.strictEqual(verifyRes.body.needs_registration, false);
      assert.ok(verifyRes.body.session?.access_token);

      const usersAfter = mocks.dbTables.users.filter((u) => u.phone === newFarmerPhone).length;
      assert.strictEqual(usersAfter, 1);
    });

    // 7. Expired OTP
    await test('7. Expired OTP is rejected with 401', async () => {
      const testPhone = '+919222222222';
      const sendRes = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: testPhone });
      assert.strictEqual(sendRes.status, 200);

      // Force expiry in store
      const rec = authRouter._demoOtpStore.get(testPhone);
      rec.expiresAt = Date.now() - 1000;

      const verifyRes = await invokeApp(
        app,
        'POST',
        '/api/auth/verify-otp',
        {},
        { phone: testPhone, token: sendRes.body.demo_otp }
      );
      assert.strictEqual(verifyRes.status, 401);
      assert.strictEqual(verifyRes.body.expired, true);
    });

    // 8. Too many verification attempts
    await test('8. Five failed OTP attempts lock out and invalidate the OTP (429)', async () => {
      const testPhone = '+919333333333';
      const sendRes = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: testPhone });
      const wrongOtp = sendRes.body.demo_otp === '111111' ? '222222' : '111111';

      for (let i = 0; i < 4; i++) {
        const r = await invokeApp(
          app,
          'POST',
          '/api/auth/verify-otp',
          {},
          { phone: testPhone, token: wrongOtp }
        );
        assert.strictEqual(r.status, 401);
      }

      const fifth = await invokeApp(
        app,
        'POST',
        '/api/auth/verify-otp',
        {},
        { phone: testPhone, token: wrongOtp }
      );
      assert.strictEqual(fifth.status, 429);
      assert.strictEqual(fifth.body.too_many_attempts, true);
      assert.strictEqual(authRouter._demoOtpStore.has(testPhone), false);
    });

    // 9b. Resend OTP after cooldown generates a fresh OTP
    await test('9b. Resend OTP after cooldown issues a new valid OTP', async () => {
      const testPhone = '+919444444444';
      const first = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: testPhone });
      assert.strictEqual(first.status, 200);

      // Simulate cooldown elapsed
      const rec = authRouter._demoOtpStore.get(testPhone);
      rec.lastSentAt = Date.now() - 31000;

      const second = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: testPhone });
      assert.strictEqual(second.status, 200);
      assert.match(second.body.demo_otp, /^\d{6}$/);
    });

    // 13. Production mode refuses simulated OTP
    await test('13. Production mode refuses simulated OTP even when DEMO_OTP_ENABLED=true', async () => {
      process.env.NODE_ENV = 'production';
      process.env.DEMO_OTP_ENABLED = 'true';
      mocks.resetProdSmsFlag();

      const res = await invokeApp(app, 'POST', '/api/auth/send-otp', {}, { phone: '+919555555555' });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.demo_mode, false);
      assert.strictEqual(res.body.demo_otp, undefined);
      assert.strictEqual(mocks.wasProdSmsCalled(), true);

      const regRes = await invokeApp(
        app,
        'POST',
        '/api/auth/complete-registration',
        {},
        { registration_token: 'x', name: 'A', state: 'B', district: 'C' }
      );
      assert.strictEqual(regRes.status, 403);

      process.env.NODE_ENV = 'development';
    });

    // 14. Existing dashboard access & farmer data isolation
    await test('14. Protected routes enforce auth and isolate farmer data', async () => {
      process.env.NODE_ENV = 'test';
      const unauth = await invokeApp(app, 'GET', '/api/notifications');
      assert.strictEqual(unauth.status, 401);

      const authRes = await invokeApp(app, 'GET', '/api/notifications', {
        Authorization: 'Bearer farmsphere-test-token',
      });
      assert.strictEqual(authRes.status, 200);
      assert.strictEqual(authRes.body.notifications.length, 1);
      assert.strictEqual(authRes.body.notifications[0].user_id, '00000000-0000-0000-0000-000000000001');
    });
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    process.env.DEMO_OTP_ENABLED = origDemoOtp;
    process.env.DEMO_AUTH_ENABLED = origDemoAuth;
    authRouter._demoOtpStore.clear();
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
