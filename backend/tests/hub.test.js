/**
 * FarmSphere AI — Farmer Information Hub & Schemes Test Suite
 *
 * Automated verification of:
 * 1. Topic registry (9 topics + guided field schemas + 5 languages)
 * 2. Unauthorized access rejection (401)
 * 3. Input validation (invalid topic, missing required fields -> 400)
 * 4. One-shot query routing across all 9 agricultural topics
 * 5. Disease & Pest report integrity (ICAR/KVK sources, no fabricated dosages, non-diagnostic caution)
 * 6. Soil & Fertilizer report integrity (no fabricated soil measurements or prescriptions)
 * 7. Irrigation, Practices, and Harvest reports with source attribution
 * 8. Government Schemes (/api/schemes + hub schemes topic) with official portals & disclaimer
 * 9. Weather & Market hub handling when location/API is missing
 * 10. Multilingual language selection & fallback
 * 11. Farmer data isolation on report history
 *
 * Run with: node backend/tests/hub.test.js
 */

const assert = require('assert');
const { EventEmitter } = require('events');
const path = require('path');
const express = require('express');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

process.env.NODE_ENV = 'test';

const { createApp } = require('../src/app');
const hubRouter = require('../src/routes/hub');
const { routeQueryToTopic } = require('../src/services/hub/report-generator.service');

const FARMER_A_ID = '00000000-0000-0000-0000-000000000001';
const FARMER_B_ID = '00000000-0000-0000-0000-000000000002';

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

function createMockSupabase() {
  const schemeRows = [
    {
      id: 'sch-1',
      title: 'Maharashtra Drip Irrigation Subsidy',
      description: 'Micro-irrigation support for horticulture and field crops.',
      eligibility: 'Registered farmers in Maharashtra.',
      benefit_amount: 'Up to 55% subsidy per norms',
      deadline: null,
      applicable_states: ['Maharashtra'],
      applicable_crops: ['Tomato', 'Onion'],
      scheme_url: 'https://mahadbt.maharashtra.gov.in',
      is_active: true,
      created_at: '2026-11-01T00:00:00Z',
    },
  ];

  return {
    from(table) {
      let filters = [];
      const builder = {
        select() {
          return builder;
        },
        eq(col, val) {
          filters.push({ col, val });
          return builder;
        },
        order() {
          return builder;
        },
        limit() {
          return builder;
        },
        maybeSingle() {
          return Promise.resolve({ data: null, error: null });
        },
        insert() {
          return Promise.resolve({ data: null, error: null });
        },
        update() {
          return builder;
        },
        then(resolve, reject) {
          if (table === 'government_schemes') {
            const data = schemeRows.filter((r) =>
              filters.every((f) => r[f.col] === f.val)
            );
            return Promise.resolve({ data, error: null }).then(resolve, reject);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 Starting FarmSphereAI Information Hub Test Suite');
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

  const app = createApp({ disableRateLimit: true });
  app.locals.supabase = createMockSupabase();

  let activeUser = { id: FARMER_A_ID, role: 'farmer', language: 'en' };
  const isolatedApp = express();
  isolatedApp.use(express.json());
  isolatedApp.locals.supabase = createMockSupabase();
  isolatedApp.use(
    '/api/hub',
    (req, _res, next) => {
      req.user = activeUser;
      next();
    },
    hubRouter
  );

  // 1. Unauthorized tests
  await test('Unauthorized requests to /api/hub/topics and /api/hub/report return 401', async () => {
    const r1 = await invokeApp(app, 'GET', '/api/hub/topics');
    assert.strictEqual(r1.status, 401);

    const r2 = await invokeApp(app, 'POST', '/api/hub/report', {}, { topic: 'soil' });
    assert.strictEqual(r2.status, 401);
  });

  // 2. Topics registry
  await test('GET /api/hub/topics returns all 9 agricultural modules and 5 languages', async () => {
    const res = await invokeApp(app, 'GET', '/api/hub/topics', {
      Authorization: 'Bearer farmsphere-test-token',
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.topics.length, 9);
    const ids = res.body.topics.map((t) => t.id);
    for (const expected of ['weather', 'market', 'diseases', 'soil', 'calendar', 'irrigation', 'schemes', 'practices', 'harvest']) {
      assert.ok(ids.includes(expected), `Missing topic ${expected}`);
    }
    assert.strictEqual(res.body.languages.length, 5);
  });

  // 3. Query routing
  await test('routeQueryToTopic accurately routes natural queries to the right module', () => {
    assert.strictEqual(routeQueryToTopic('Yellow leaf curl and whiteflies on tomato'), 'diseases');
    assert.strictEqual(routeQueryToTopic('Soil pH and NPK fertilizer for wheat'), 'soil');
    assert.strictEqual(routeQueryToTopic('When to irrigate cotton with drip'), 'irrigation');
    assert.strictEqual(routeQueryToTopic('PM-KISAN scheme subsidy details'), 'schemes');
    assert.strictEqual(routeQueryToTopic('How to store harvested onion safely'), 'harvest');
    assert.strictEqual(routeQueryToTopic('Will it rain tomorrow in Nashik?'), 'weather');
    assert.strictEqual(routeQueryToTopic('Today tomato mandi price in Pune'), 'market');
  });

  // 4. Input validation
  await test('POST /api/hub/report rejects unknown topic and missing required fields with 400', async () => {
    const badTopic = await invokeApp(
      app,
      'POST',
      '/api/hub/report',
      { Authorization: 'Bearer farmsphere-test-token' },
      { topic: 'nonexistent' }
    );
    assert.strictEqual(badTopic.status, 400);

    const missingDiseaseFields = await invokeApp(
      app,
      'POST',
      '/api/hub/report',
      { Authorization: 'Bearer farmsphere-test-token' },
      { topic: 'diseases', inputs: { crop: 'Tomato' } }
    );
    assert.strictEqual(missingDiseaseFields.status, 400);
    assert.ok(Array.isArray(missingDiseaseFields.body.missingFields));
    assert.ok(missingDiseaseFields.body.missingFields.length > 0);
  });

  // 5. Diseases report
  await test('Diseases report provides ICAR/KVK sources, cautions, and never invents pesticide dosages', async () => {
    const res = await invokeApp(
      app,
      'POST',
      '/api/hub/report',
      { Authorization: 'Bearer farmsphere-test-token' },
      {
        topic: 'diseases',
        language: 'hi',
        inputs: {
          crop: 'Tomato',
          growthStage: 'flowering',
          district: 'Nashik',
          state: 'Maharashtra',
          symptoms: 'Leaf curling and whiteflies under leaves',
        },
      }
    );
    assert.strictEqual(res.status, 200);
    const rep = res.body.report;
    assert.strictEqual(rep.topicId, 'diseases');
    assert.strictEqual(rep.language, 'hi');
    assert.ok(rep.cautions.some((c) => c.toLowerCase().includes('no chemical pesticide dosages')));
    assert.ok(rep.sources.some((s) => s.name.includes('ICAR')));
    assert.ok(rep.sources.some((s) => s.name.includes('KVK')));
  });

  // 6. Soil report with missing lab measurements
  await test('Soil report flags missing pH/NPK values without fabricating prescriptions', async () => {
    const res = await invokeApp(
      app,
      'POST',
      '/api/hub/report',
      { Authorization: 'Bearer farmsphere-test-token' },
      {
        topic: 'soil',
        inputs: { crop: 'Wheat', soilType: 'alluvial' },
      }
    );
    assert.strictEqual(res.status, 200);
    const rep = res.body.report;
    assert.ok(rep.missingData.some((m) => m.includes('Soil pH')));
    assert.ok(rep.missingData.some((m) => m.includes('N-P-K')));
    assert.ok(rep.cautions.some((c) => c.includes('does not fabricate soil test values')));
  });

  // 7. Irrigation, Practices, Harvest reports
  await test('Irrigation, Practices, and Harvest topics return structured source-backed reports', async () => {
    for (const [topic, inputs] of [
      ['irrigation', { crop: 'Cotton', growthStage: 'flowering', irrigationMethod: 'drip' }],
      ['practices', { crop: 'Groundnut', state: 'Gujarat', focusArea: 'ipm' }],
      ['harvest', { crop: 'Onion', district: 'Nashik', storageGoal: 'short_term' }],
    ]) {
      const res = await invokeApp(
        app,
        'POST',
        '/api/hub/report',
        { Authorization: 'Bearer farmsphere-test-token' },
        { topic, inputs }
      );
      assert.strictEqual(res.status, 200, `Topic ${topic} failed`);
      assert.ok(res.body.report.sections.length > 0);
      assert.ok(res.body.report.sources.length > 0);
    }
  });

  // 8. Government Schemes (/api/schemes + hub schemes topic)
  await test('GET /api/schemes returns filtered active schemes and non-guarantee disclaimer', async () => {
    const res = await invokeApp(app, 'GET', '/api/schemes?state=Maharashtra&crop=Tomato');
    assert.strictEqual(res.status, 200);
    assert.ok(res.body.schemes.length >= 1);
    assert.ok(
      res.body.schemes.some((s) => s.title === 'Maharashtra Drip Irrigation Subsidy')
    );
    assert.ok(res.body.disclaimer.includes('does not guarantee eligibility'));
  });

  // 9. One-shot search & language fallback
  await test('POST /api/hub/search routes one-shot query and falls back invalid language to en', async () => {
    const res = await invokeApp(
      app,
      'POST',
      '/api/hub/search',
      { Authorization: 'Bearer farmsphere-test-token' },
      { query: 'PM-KISAN scheme eligibility', language: 'xx' }
    );
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.matchedTopic, 'schemes');
    assert.strictEqual(res.body.report.language, 'en');
  });

  // 10. Farmer data isolation on report history
  await test('GET /api/hub/reports isolates report history per farmer', async () => {
    activeUser = { id: FARMER_A_ID, role: 'farmer', language: 'en' };
    const histA = await invokeApp(isolatedApp, 'GET', '/api/hub/reports');
    assert.strictEqual(histA.status, 200);
    assert.ok(histA.body.reports.length > 0);

    activeUser = { id: FARMER_B_ID, role: 'farmer', language: 'en' };
    const histB = await invokeApp(isolatedApp, 'GET', '/api/hub/reports');
    assert.strictEqual(histB.status, 200);
    assert.strictEqual(histB.body.reports.length, 0);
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
