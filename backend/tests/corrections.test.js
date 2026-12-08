/**
 * FarmSphere AI — Correction & Data Quality Verification Suite
 *
 * Tests:
 * 1. Uttara Kannada alias normalization & coordinate resolution in WeatherService
 * 2. Consultant application stays pending (cannot self-verify)
 * 3. Pending consultants are excluded from public directory
 * 4. Admin-only verification workflow (farmer gets 403, admin approves + writes audit_log)
 * 5. Verified consultant filtering by state, district (including alias), specialization, crop
 * 6. Specific Government Schemes report for Karnataka + Uttara Kannada + Arecanut + Fertilizer
 * 7. Empty / non-matching scheme filter returns honest empty result without generic filler
 *
 * Run with: node backend/tests/corrections.test.js
 */

const assert = require('assert');
const { EventEmitter } = require('events');
const path = require('path');
const express = require('express');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

process.env.NODE_ENV = 'test';

const weatherService = require('../src/services/weather.service');
const { generateReport } = require('../src/services/hub/report-generator.service');
const consultantRouter = require('../src/routes/consultant');
const adminRouter = require('../src/routes/admin');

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

function createMockConsultantSupabase() {
  const tables = {
    consultant_profiles: [],
    audit_log: [],
    notifications: [],
  };
  const authUsers = new Map();

  return {
    tables,
    auth: {
      admin: {
        async listUsers() {
          return {
            data: { users: Array.from(authUsers.values()) },
            error: null,
          };
        },
        async updateUserById(id, attrs) {
          const existing = authUsers.get(id) || { id, user_metadata: {} };
          const updated = {
            ...existing,
            user_metadata: { ...existing.user_metadata, ...(attrs.user_metadata || {}) },
          };
          authUsers.set(id, updated);
          return { data: { user: updated }, error: null };
        },
      },
    },
    from(table) {
      let mode = 'select';
      let payload = null;
      let conflictKey = 'user_id';
      const filters = [];
      let singleMode = null;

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
          conflictKey = opts.onConflict || 'user_id';
          return builder;
        },
        update(row) {
          mode = 'update';
          payload = row;
          return builder;
        },
        eq(col, val) {
          filters.push({ type: 'eq', col, val });
          return builder;
        },
        is(col, val) {
          filters.push({ type: 'is', col, val });
          return builder;
        },
        maybeSingle() {
          singleMode = 'maybe';
          return execute();
        },
        single() {
          singleMode = 'single';
          return execute();
        },
        then(resolve, reject) {
          return execute().then(resolve, reject);
        },
      };

      async function execute() {
        const rows = tables[table] || [];
        const matches = (r) =>
          filters.every((f) =>
            f.type === 'is' ? (r[f.col] ?? null) === f.val : r[f.col] === f.val
          );

        if (mode === 'insert') {
          const created = { id: `row-${Date.now()}`, ...payload };
          rows.push(created);
          return { data: created, error: null };
        }

        if (mode === 'upsert') {
          const idx = rows.findIndex((r) => r[conflictKey] === payload[conflictKey]);
          let saved;
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...payload };
            saved = rows[idx];
          } else {
            saved = { deleted_at: null, rating: 0, review_count: 0, ...payload };
            rows.push(saved);
          }
          return { data: saved, error: null };
        }

        if (mode === 'update') {
          const updated = [];
          for (const r of rows) {
            if (matches(r)) {
              Object.assign(r, payload);
              updated.push({ ...r });
            }
          }
          if (singleMode === 'maybe') {
            return { data: updated[0] || null, error: null };
          }
          return { data: updated, error: null };
        }

        const matched = rows.filter(matches).map((r) => ({ ...r }));
        if (singleMode === 'maybe') return { data: matched[0] || null, error: null };
        if (singleMode === 'single') {
          return matched[0]
            ? { data: matched[0], error: null }
            : { data: null, error: { message: 'Not found' } };
        }
        return { data: matched, error: null };
      }

      return builder;
    },
  };
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 Starting FarmSphereAI Corrections Verification Suite');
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

  // 1. Uttara Kannada alias normalization & Weather resolution
  await test('1. Uttara Kannada aliases resolve to canonical Uttara Kannada coordinates', async () => {
    for (const alias of ['Uttarkannada', 'Uttar Kannada', 'uttar kannada', 'North Kanara', 'Uttara Kannada']) {
      const resolved = await weatherService.resolveCoordinates({ district: alias, state: 'Karnataka' });
      assert.strictEqual(resolved.district, 'Uttara Kannada');
      assert.strictEqual(resolved.state, 'Karnataka');
      assert.strictEqual(resolved.resolvedBy, 'static_dictionary');
      assert.ok(Math.abs(resolved.lat - 14.8136) < 0.01);
    }
  });

  // 2-5. Consultant Directory & Admin Verification
  const mockSupabase = createMockConsultantSupabase();
  const CONSULTANT_ID = '11111111-1111-4111-8111-111111111111';
  const FARMER_ID = '22222222-2222-4222-8222-222222222202';
  const ADMIN_ID = '33333333-3333-4333-8333-333333333303';

  let currentUser = { id: CONSULTANT_ID, role: 'farmer', language: 'en' };
  const app = express();
  app.use(express.json());
  app.locals.supabase = mockSupabase;
  app.use((req, _res, next) => {
    req.user = currentUser;
    next();
  });
  app.use('/api/consultant', consultantRouter);
  app.use('/api/admin', adminRouter);

  await test('2. Consultant application ignores frontend verification_status and stays pending', async () => {
    const res = await invokeApp(
      app,
      'POST',
      '/api/consultant/apply',
      {},
      {
        name: 'Dr. Kavita Hegde',
        qualification: 'Ph.D. Horticulture',
        state: 'Karnataka',
        district: 'Uttara Kannada',
        specializations: ['Horticulture & Plantation Crops'],
        crop_expertise: ['Arecanut', 'Black Pepper'],
        languages: ['kn', 'en'],
        experience_years: 12,
        verification_status: 'verified', // Attempted privilege escalation
      }
    );
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.application.verification_status, 'pending');
  });

  await test('3. Pending consultant does NOT appear in public GET /api/consultant/list', async () => {
    currentUser = { id: FARMER_ID, role: 'farmer', language: 'en' };
    const res = await invokeApp(app, 'GET', '/api/consultant/list');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.consultants.length, 0);
  });

  await test('4. Non-admin cannot verify consultant (403); Admin verifies and logs audit_log', async () => {
    currentUser = { id: FARMER_ID, role: 'farmer', language: 'en' };
    const forbidden = await invokeApp(app, 'POST', `/api/admin/consultants/${CONSULTANT_ID}/verify`);
    assert.strictEqual(forbidden.status, 403);

    currentUser = { id: ADMIN_ID, role: 'admin', language: 'en' };
    const pendingList = await invokeApp(app, 'GET', '/api/admin/consultants/pending');
    assert.strictEqual(pendingList.status, 200);
    assert.strictEqual(pendingList.body.consultants.length, 1);

    const verified = await invokeApp(app, 'POST', `/api/admin/consultants/${CONSULTANT_ID}/verify`);
    assert.strictEqual(verified.status, 200);
    assert.strictEqual(verified.body.consultant.verification_status, 'verified');
    assert.strictEqual(mockSupabase.tables.audit_log.length, 1);
    assert.strictEqual(mockSupabase.tables.audit_log[0].action, 'verify_consultant');
  });

  await test('5. Verified consultant appears in directory and filters by state, district alias, specialization, crop', async () => {
    currentUser = { id: FARMER_ID, role: 'farmer', language: 'en' };
    const matchRes = await invokeApp(
      app,
      'GET',
      '/api/consultant/list?state=Karnataka&district=uttarkannada&specialization=Horticulture&crop=Arecanut'
    );
    assert.strictEqual(matchRes.status, 200);
    assert.strictEqual(matchRes.body.consultants.length, 1);
    assert.strictEqual(matchRes.body.consultants[0].name, 'Dr. Kavita Hegde');
    assert.strictEqual(matchRes.body.consultants[0].district, 'Uttara Kannada');

    const noMatchRes = await invokeApp(app, 'GET', '/api/consultant/list?state=Punjab');
    assert.strictEqual(noMatchRes.status, 200);
    assert.strictEqual(noMatchRes.body.consultants.length, 0);
  });

  // 6 & 7. Specific Government Schemes Report
  await test('6. Karnataka + Uttara Kannada + Arecanut + Fertilizer report returns specific schemes', async () => {
    const report = await generateReport({
      topicId: 'schemes',
      inputs: {
        state: 'Karnataka',
        district: 'Uttara Kannada',
        crop: 'Arecanut',
        category: 'Fertilizer and nutrients',
      },
      userId: null,
      language: 'en',
      supabaseClient: null,
    });
    assert.ok(report.tables.length > 0);
    assert.ok(report.sections.some((s) => s.heading.includes('MIDH')));
    assert.ok(report.sections.some((s) => s.heading.includes('Soil Health Card')));
    assert.ok(report.sections[0].items.some((i) => i.includes('How to apply:')));
    assert.ok(report.sections[0].items.some((i) => i.includes('Required documents:')));
    assert.ok(report.sources.every((s) => s.url));
  });

  await test('7. Non-matching scheme filter honestly reports no matching verified scheme records', async () => {
    const report = await generateReport({
      topicId: 'schemes',
      inputs: {
        state: 'Karnataka',
        district: 'Uttara Kannada',
        crop: 'Arecanut',
        category: 'NonExistentSubsidyCategoryXYZ',
      },
      userId: null,
      language: 'en',
      supabaseClient: null,
    });
    assert.strictEqual(report.sections.length, 0);
    assert.ok(
      report.summary.includes('No matching verified scheme records are available') ||
        report.summary.includes('not currently available for this location')
    );
  });

  await test('8. Weather hub report preserves daily temp_min/temp_max in Celsius and handles missing temps honestly', async () => {
    const aiTools = require('../src/services/ai/ai-tools.service');
    const origGetForecast = aiTools.getWeatherForecast;
    try {
      aiTools.getWeatherForecast = async () => ({
        available: true,
        location: 'Uttara Kannada, Karnataka',
        locationSource: 'query_parameter',
        current: {
          temperature: 28.4,
          condition: 'Partly Cloudy',
          humidity: 72,
          wind_speed: 11,
          advisory: 'Favorable micro-climate.',
        },
        daily: [
          {
            date: '2026-12-08',
            condition: 'Clear Sky',
            temp_min: 19.2,
            temp_max: 31.5,
            precipitation_sum: 0,
            precipitation_probability: 10,
          },
          {
            date: '2026-12-09',
            condition: 'Overcast',
            temp_min: null,
            temp_max: null,
            precipitation_sum: 4.2,
            precipitation_probability: 60,
          },
        ],
        fetched_at: '2026-12-07T17:30:00Z',
        attribution: 'Weather data by Open-Meteo.com (CC BY 4.0)',
      });

      const report = await generateReport({
        topicId: 'weather',
        inputs: { state: 'Karnataka', district: 'Uttara Kannada', days: '7' },
        userId: null,
        language: 'en',
        supabaseClient: null,
      });

      assert.ok(report.summary.includes('28.4°C'));
      assert.strictEqual(report.tables[0].rows[0][2], '19.2°C – 31.5°C');
      assert.strictEqual(report.tables[0].rows[1][2], 'Temperature unavailable');
      assert.ok(report.missingData.some((m) => m.includes('temperature values')));
    } finally {
      aiTools.getWeatherForecast = origGetForecast;
    }
  });

  await test('9. resolveCoordinates ignores lat=null/lon=null and resolves Uttara Kannada (14.8136, 74.1297)', async () => {
    const resolved = await weatherService.resolveCoordinates({
      lat: null,
      lon: null,
      district: 'Uttara Kannada',
      state: 'Karnataka',
    });
    assert.strictEqual(resolved.district, 'Uttara Kannada');
    assert.strictEqual(resolved.resolvedBy, 'static_dictionary');
    assert.ok(Math.abs(resolved.lat - 14.8136) < 0.01);
    assert.ok(Math.abs(resolved.lon - 74.1297) < 0.01);
  });

  await test('10. GET /api/consultant/recommended ranks verified experts without requiring consultant name', async () => {
    currentUser = { id: FARMER_ID, role: 'farmer', language: 'en' };
    const res = await invokeApp(
      app,
      'GET',
      '/api/consultant/recommended?concern=Horticulture&crop=Arecanut&state=Karnataka&district=Uttara%20Kannada'
    );
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.recommendations.length, 1);
    assert.strictEqual(res.body.recommendations[0].name, 'Dr. Kavita Hegde');
    assert.strictEqual(res.body.recommendations[0].matchScope, 'exact_district');
    assert.ok(res.body.recommendations[0].recommendationReasons.length >= 2);
    assert.ok(Array.isArray(res.body.officialReferrals));
    assert.ok(res.body.officialReferrals.some((r) => r.phone === '1800-180-1551'));
  });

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
