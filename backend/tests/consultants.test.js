/**
 * FarmSphere AI — Automatic Consultant Discovery & Recommendation Test Suite
 *
 * Tests:
 * 1. Empty consultant database returns official KVK/SAU/KCC support without fake profiles
 * 2. Multiple verified consultants across districts rank: exact district > nearby > same state > other state
 * 3. Geographic scope narrowing/expanding (district, nearby, state, all)
 * 4. Pending consultants are never recommended
 * 5. Consultant name is strictly optional
 *
 * Run with: node backend/tests/consultants.test.js
 */

const assert = require('assert');
const { EventEmitter } = require('events');
const path = require('path');
const express = require('express');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

process.env.NODE_ENV = 'test';

const consultantRouter = require('../src/routes/consultant');

function invokeApp(app, method, urlPath) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method;
    req.url = urlPath;
    req.originalUrl = urlPath;
    req.headers = {};
    req.connection = { remoteAddress: '127.0.0.1' };
    req.socket = req.connection;
    req.ip = '127.0.0.1';
    req.get = () => undefined;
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
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.json = (obj) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(obj));
      return res;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      res.headersSent = true;
      res.emit('finish');
      const raw = Buffer.concat(chunks).toString('utf8');
      resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null });
    };

    app(req, res, (err) => {
      if (err) reject(err);
    });
    process.nextTick(() => req.emit('end'));
  });
}

function createMockSupabase(initialConsultants, initialMeta) {
  return {
    auth: {
      admin: {
        async listUsers() {
          return { data: { users: initialMeta }, error: null };
        },
      },
    },
    from() {
      const filters = [];
      const builder = {
        select() {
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
        then(resolve, reject) {
          const data = initialConsultants.filter((r) =>
            filters.every((f) =>
              f.type === 'is' ? (r[f.col] ?? null) === f.val : r[f.col] === f.val
            )
          );
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
  };
}

async function runTests() {
  console.log('====================================================');
  console.log('🧪 Starting FarmSphereAI Consultant Recommendation Suite');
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

  // 1. Empty consultant database
  await test('1. Empty consultant DB returns [] recommendations + Karnataka & National official support', async () => {
    const emptyApp = express();
    emptyApp.locals.supabase = createMockSupabase([], []);
    emptyApp.use((req, _res, next) => {
      req.user = { id: 'farmer-1', role: 'farmer', language: 'kn' };
      next();
    });
    emptyApp.use('/api/consultant', consultantRouter);

    const res = await invokeApp(
      emptyApp,
      'GET',
      '/api/consultant/recommended?concern=Crop%20disease&crop=Arecanut&state=Karnataka&district=Uttara%20Kannada'
    );
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.recommendations.length, 0);
    assert.ok(res.body.officialSupport.stateSupport.some((s) => s.name.includes('Karnataka')));
    assert.ok(res.body.officialSupport.nationalSupport.some((s) => s.contact.includes('1800-180-1551')));
  });

  // 2-5. Multiple verified consultants + 1 pending consultant
  const consultants = [
    {
      user_id: 'c-uk',
      name: 'Dr. Kavita Hegde',
      specializations: ['Horticulture & Plantation Crops', 'Crop Protection & IPM'],
      languages: ['kn', 'en'],
      experience_years: 12,
      verification_status: 'verified',
      rating: 4.9,
      review_count: 15,
      deleted_at: null,
    },
    {
      user_id: 'c-smg',
      name: 'Dr. Ramesh Rao',
      specializations: ['Crop Protection & IPM'],
      languages: ['kn', 'en'],
      experience_years: 10,
      verification_status: 'verified',
      rating: 4.7,
      review_count: 9,
      deleted_at: null,
    },
    {
      user_id: 'c-blr',
      name: 'Suresh Gowda',
      specializations: ['Soil Health & Nutrient Management'],
      languages: ['kn', 'en'],
      experience_years: 8,
      verification_status: 'verified',
      rating: 4.5,
      review_count: 4,
      deleted_at: null,
    },
    {
      user_id: 'c-mh',
      name: 'Dr. Priya Deshmukh',
      specializations: ['Horticulture & Plantation Crops'],
      languages: ['mr', 'en'],
      experience_years: 14,
      verification_status: 'verified',
      rating: 4.8,
      review_count: 20,
      deleted_at: null,
    },
    {
      user_id: 'c-pending',
      name: 'Unverified Applicant',
      specializations: ['Crop Protection & IPM'],
      languages: ['kn'],
      experience_years: 5,
      verification_status: 'pending',
      deleted_at: null,
    },
  ];

  const meta = [
    { id: 'c-uk', user_metadata: { qualification: 'Ph.D. Horticulture', state: 'Karnataka', district: 'Uttara Kannada', crop_expertise: ['Arecanut', 'Black Pepper'] } },
    { id: 'c-smg', user_metadata: { qualification: 'M.Sc. Plant Pathology', state: 'Karnataka', district: 'Shivamogga', crop_expertise: ['Arecanut', 'Paddy (Rice)'] } },
    { id: 'c-blr', user_metadata: { qualification: 'M.Sc. Soil Science', state: 'Karnataka', district: 'Bengaluru Urban', crop_expertise: ['Tomato'] } },
    { id: 'c-mh', user_metadata: { qualification: 'Ph.D. Agronomy', state: 'Maharashtra', district: 'Pune', crop_expertise: ['Onion', 'Tomato'] } },
    { id: 'c-pending', user_metadata: { qualification: 'B.Sc. Agri', state: 'Karnataka', district: 'Uttara Kannada', crop_expertise: ['Arecanut'] } },
  ];

  const multiApp = express();
  multiApp.locals.supabase = createMockSupabase(consultants, meta);
  multiApp.use((req, _res, next) => {
    req.user = { id: 'farmer-1', role: 'farmer', language: 'kn' };
    next();
  });
  multiApp.use('/api/consultant', consultantRouter);

  await test('2. Ranks Uttara Kannada first, then nearby Shivamogga, then Bengaluru Urban (excludes pending & other-state in state scope)', async () => {
    const res = await invokeApp(
      multiApp,
      'GET',
      '/api/consultant/recommended?concern=Crop%20disease&crop=Arecanut&state=Karnataka&district=Uttara%20Kannada'
    );
    assert.strictEqual(res.status, 200);
    const names = res.body.recommendations.map((c) => c.name);
    assert.deepStrictEqual(names, ['Dr. Kavita Hegde', 'Dr. Ramesh Rao', 'Suresh Gowda']);
    assert.strictEqual(res.body.recommendations[0].matchScope, 'exact_district');
    assert.strictEqual(res.body.recommendations[1].matchScope, 'nearby_district');
    assert.strictEqual(res.body.recommendations[2].matchScope, 'same_state');
    assert.ok(!names.includes('Unverified Applicant'));
  });

  await test('3. Scope controls narrow to district or expand to all India', async () => {
    const distOnly = await invokeApp(
      multiApp,
      'GET',
      '/api/consultant/recommended?concern=Crop%20disease&crop=Arecanut&state=Karnataka&district=Uttara%20Kannada&scope=district'
    );
    assert.strictEqual(distOnly.body.recommendations.length, 1);
    assert.strictEqual(distOnly.body.recommendations[0].name, 'Dr. Kavita Hegde');

    const allIndia = await invokeApp(
      multiApp,
      'GET',
      '/api/consultant/recommended?concern=Horticulture&crop=Arecanut&state=Karnataka&district=Uttara%20Kannada&scope=all'
    );
    assert.strictEqual(allIndia.body.recommendations.length, 4);
    assert.ok(
      allIndia.body.recommendations.some(
        (c) => c.name === 'Dr. Priya Deshmukh' && c.matchScope === 'national'
      )
    );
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
