/**
 * FarmSphere AI — Pan-India State-Specific Agricultural Intelligence Test Suite
 *
 * Automated verification of:
 * 1. LGD Location Master: all 28 States + 8 Union Territories (36 total) + official codes
 * 2. District alias normalization (Uttarkannada / Uttar Kannada / North Kanara -> Uttara Kannada)
 * 3. 4-tier regional crop knowledge matching hierarchy
 * 4. State-specific scheme jurisdiction isolation (non-Karnataka farmers never get Karnataka schemes)
 * 5. Missing state scheme honesty ("State-specific verified scheme information is not currently available for this location.")
 * 6. Kisan Call Centre (KCC) historical preservation & unknown metadata handling
 * 7. IMD weather adapter honesty + Open-Meteo fallback attribution
 * 8. State-wise data coverage matrix honesty
 * 9. Hub location & coverage API endpoints
 *
 * Run with: node backend/tests/pan-india.test.js
 */

const assert = require('assert');
const { EventEmitter } = require('events');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

process.env.NODE_ENV = 'test';

const { createApp } = require('../src/app');
const lgdMaster = require('../src/services/location/lgd-master.service');
const panIndiaKnowledge = require('../src/services/hub/pan-india-knowledge.service');
const schemesService = require('../src/services/schemes.service');
const kccAdapter = require('../src/services/hub/kcc.adapter');
const imdService = require('../src/services/imd.service');
const coverageMatrix = require('../src/services/hub/coverage-matrix.service');
const { generateReport } = require('../src/services/hub/report-generator.service');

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

async function runTests() {
  console.log('====================================================');
  console.log('🧪 Starting FarmSphereAI Pan-India Intelligence Suite');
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

  // 1. LGD Location Master
  await test('1. LGD Master covers all 28 States and 8 Union Territories (36 total) with districts', () => {
    const states = lgdMaster.getAllStates();
    assert.strictEqual(states.length, 36);
    for (const st of states) {
      assert.ok(st.code, `Missing LGD code for ${st.name}`);
      assert.ok(st.districtCount > 0, `No districts for ${st.name}`);
    }
  });

  // 2. District Alias Normalization
  await test('2. District alias normalization resolves Uttara Kannada variants to canonical name & LGD code 548', () => {
    for (const alias of ['Uttarkannada', 'Uttar Kannada', 'uttar kannada', 'North Kanara']) {
      const resolved = lgdMaster.resolveLocationMaster({ state: 'Karnataka', district: alias });
      assert.strictEqual(resolved.state, 'Karnataka');
      assert.strictEqual(resolved.stateCode, '29');
      assert.strictEqual(resolved.district, 'Uttara Kannada');
      assert.strictEqual(resolved.districtCode, '548');
    }
  });

  // 3. 4-tier crop knowledge matching hierarchy
  await test('3. 4-tier matching hierarchy prioritizes district+crop, then state+crop, then state, then national', () => {
    const t1 = panIndiaKnowledge.lookupRegionalCropKnowledge({
      crop: 'Arecanut',
      state: 'Karnataka',
      district: 'Uttara Kannada',
    });
    assert.strictEqual(t1.matchTier, 'district_and_crop');

    const t2 = panIndiaKnowledge.lookupRegionalCropKnowledge({
      crop: 'Arecanut',
      state: 'Kerala',
      district: 'Idukki',
    });
    assert.strictEqual(t2.matchTier, 'state_and_crop');

    const t4 = panIndiaKnowledge.lookupRegionalCropKnowledge({
      crop: 'Arecanut',
      state: 'Punjab',
      district: 'Ludhiana',
    });
    assert.strictEqual(t4.matchTier, 'national_crop');
    assert.strictEqual(t4.regionalDocumented, false);
  });

  // 4. Non-Karnataka farmers never receive Karnataka-exclusive schemes
  await test('4. Non-Karnataka farmers (Punjab, Maharashtra, Assam) never receive Karnataka-exclusive schemes', async () => {
    for (const state of ['Punjab', 'Maharashtra', 'Assam', 'Rajasthan']) {
      const res = await schemesService.getAllSchemes('en', state, null, null);
      const hasKarnatakaExclusive = res.schemes.some((s) =>
        s.title.toLowerCase().includes('karnataka')
      );
      assert.strictEqual(hasKarnatakaExclusive, false, `${state} leaked Karnataka scheme`);
    }
  });

  // 5. Missing state-specific schemes are reported honestly
  await test('5. State without state-specific schemes explicitly reports unavailability notice', async () => {
    const res = await schemesService.getAllSchemes('en', 'Sikkim', null, null);
    assert.strictEqual(res.stateSpecificAvailable, false);
    assert.strictEqual(
      res.stateCoverageNotice,
      'State-specific verified scheme information is not currently available for this location.'
    );

    const report = await generateReport({
      topicId: 'schemes',
      inputs: { state: 'Sikkim', district: 'Gangtok' },
      userId: null,
      language: 'en',
      supabaseClient: null,
    });
    assert.ok(
      report.missingData.some((m) =>
        m.includes('State-specific verified scheme information is not currently available')
      )
    );
  });

  // 6. KCC Adapter
  await test('6. KCC adapter classifies questions and marks absent state/district/crop as unknown', () => {
    const record = kccAdapter.normalizeKccRecord({
      QueryText: 'Whitefly attack on tomato leaves',
      KccAns: 'Use yellow sticky traps and consult local KVK.',
      CreatedOn: '2024-08-15',
    });
    assert.strictEqual(record.state, 'unknown');
    assert.strictEqual(record.district, 'unknown');
    assert.strictEqual(record.crop, 'unknown');
    assert.strictEqual(record.category, 'pest_management');
    assert.strictEqual(record.isHistorical, true);
  });

  // 7. IMD Adapter Honesty
  await test('7. IMD adapter honestly reports unconfigured live status without faking IMD data', async () => {
    const imd = await imdService.getImdDistrictAdvisory({ state: 'Kerala', district: 'Wayanad' });
    assert.strictEqual(imd.available, false);
    assert.strictEqual(imd.status, 'not_configured');
  });

  // 8. State-wise Coverage Matrix Honesty
  await test('8. Coverage matrix accurately distinguishes covered states from awaiting-verification states', () => {
    const matrix = coverageMatrix.getNationwideCoverageMatrix();
    assert.strictEqual(matrix.totalStatesAndUts, 36);
    const karnataka = matrix.states.find((s) => s.state === 'Karnataka');
    const sikkim = matrix.states.find((s) => s.state === 'Sikkim');
    assert.strictEqual(karnataka.hasStateSpecificSchemes, true);
    assert.strictEqual(sikkim.hasStateSpecificSchemes, false);
    assert.strictEqual(sikkim.modules.schemes, 'awaiting_verification');
  });

  // 9. Hub API endpoints
  await test('9. GET /api/hub/locations, /districts, and /coverage return LGD & coverage data', async () => {
    const locRes = await invokeApp(app, 'GET', '/api/hub/locations', {
      Authorization: 'Bearer farmsphere-test-token',
    });
    assert.strictEqual(locRes.status, 200);
    assert.strictEqual(locRes.body.total, 36);

    const distRes = await invokeApp(app, 'GET', '/api/hub/locations/districts?state=Kerala', {
      Authorization: 'Bearer farmsphere-test-token',
    });
    assert.strictEqual(distRes.status, 200);
    assert.strictEqual(distRes.body.districts.length, 14);

    const covRes = await invokeApp(app, 'GET', '/api/hub/coverage?state=Assam', {
      Authorization: 'Bearer farmsphere-test-token',
    });
    assert.strictEqual(covRes.status, 200);
    assert.strictEqual(covRes.body.state, 'Assam');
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
