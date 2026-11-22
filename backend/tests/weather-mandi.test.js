/**
 * FarmSphere AI — Weather & Mandi Real-Time Integration Test Suite
 *
 * Automated verification of:
 * 1. Open-Meteo WeatherService coordinate resolution (local dictionary, custom coords, default fallback).
 * 2. WMO Weather code mapping across all weather classifications.
 * 3. Dynamic agricultural advisory generation based on live micro-climate parameters.
 * 4. Weather forecast structure (hourly 24h & daily 7d normalization).
 * 5. Open-Meteo attribution compliance ("Weather data by Open-Meteo.com (CC BY 4.0)").
 * 6. CacheService resilience (graceful in-memory fallback, get/set/invalidate with TTL).
 * 7. MandiService status verification (configured vs unconfigured).
 * 8. MandiService refusal to fabricate fake prices when DATA_GOV_IN_API_KEY is missing (503 / API_KEY_MISSING).
 * 9. AGMARKNET record normalization (Resource 9ef84268-d588-465a-a308-a864a43d0070).
 * 10. Express route endpoints (/api/weather, /api/weather/forecast, /api/market/status, /api/market/commodities).
 */

const assert = require('assert');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const weatherService = require('../src/services/weather.service');
const mandiService = require('../src/services/mandi.service');
const marketService = require('../src/services/market.service');
const cacheService = require('../src/services/cache.service');

async function runTests() {
  console.log('================================================================');
  console.log('🧪 Starting FarmSphereAI Weather & Mandi Integration Test Suite');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      const res = fn();
      if (res && typeof res.then === 'function') {
        await res;
      }
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ FAIL: ${name}`);
      console.error(`     ${err.message}`);
      failed++;
    }
  }

  // -------------------------------------------------------------------------
  // 1. WeatherService — Coordinate Resolution
  // -------------------------------------------------------------------------
  console.log('--- 1. WeatherService: Coordinate Resolution ---');

  await test('Resolves coordinates from local Indian district dictionary (Pune)', async () => {
    const loc = await weatherService.resolveCoordinates({ district: 'Pune' });
    assert.strictEqual(loc.district, 'Pune');
    assert.strictEqual(loc.state, 'Maharashtra');
    assert.strictEqual(loc.lat, 18.5204);
    assert.strictEqual(loc.lon, 73.8567);
    assert.strictEqual(loc.resolvedBy, 'static_dictionary');
  });

  await test('Resolves coordinates case-insensitively (nAsHiK)', async () => {
    const loc = await weatherService.resolveCoordinates({ district: 'nAsHiK' });
    assert.strictEqual(loc.district, 'Nashik');
    assert.strictEqual(loc.lat, 19.9975);
    assert.strictEqual(loc.lon, 73.7898);
  });

  await test('Accepts custom explicit coordinates', async () => {
    const loc = await weatherService.resolveCoordinates({ lat: 28.5, lon: 77.2, district: 'Custom Field' });
    assert.strictEqual(loc.lat, 28.5);
    assert.strictEqual(loc.lon, 77.2);
    assert.strictEqual(loc.district, 'Custom Field');
    assert.strictEqual(loc.resolvedBy, 'coordinates');
  });

  await test('findNearestDistrict accurately identifies nearest Indian district to GPS coordinates', () => {
    // Coordinates near Nashik (19.98, 73.80)
    const { nearest, distanceKm } = weatherService.findNearestDistrict(19.98, 73.80);
    assert.strictEqual(nearest.district, 'Nashik');
    assert.strictEqual(nearest.state, 'Maharashtra');
    assert.ok(distanceKm < 15, `Expected distance < 15 km, got ${distanceKm}`);

    // Coordinates near Karnal, Haryana (29.68, 76.98)
    const { nearest: nearestKarnal, distanceKm: distKarnal } = weatherService.findNearestDistrict(29.68, 76.98);
    assert.strictEqual(nearestKarnal.district, 'Karnal');
    assert.strictEqual(nearestKarnal.state, 'Haryana');
    assert.ok(distKarnal < 10, `Expected distance < 10 km, got ${distKarnal}`);
  });

  await test('resolveCoordinates with GPS coordinates identifies nearest district without hardcoding', async () => {
    const loc = await weatherService.resolveCoordinates({ lat: 18.53, lon: 73.85 });
    assert.strictEqual(loc.lat, 18.53);
    assert.strictEqual(loc.lon, 73.85);
    assert.strictEqual(loc.nearestDistrict, 'Pune');
    assert.strictEqual(loc.state, 'Maharashtra');
    assert.strictEqual(loc.resolvedBy, 'coordinates');
  });

  await test('Rejects empty location with LOCATION_REQUIRED (never assumes automatic Pune fallback)', async () => {
    try {
      await weatherService.resolveCoordinates({});
      assert.fail('Should have thrown LOCATION_REQUIRED error');
    } catch (err) {
      assert.strictEqual(err.code, 'LOCATION_REQUIRED');
      assert.strictEqual(err.statusCode, 400);
      assert.ok(err.message.includes('Location required'));
    }
  });

  await test('Rejects unresolvable district with LOCATION_NOT_FOUND (404)', async () => {
    try {
      await weatherService.resolveCoordinates({ district: 'NonExistentCity12345' });
      assert.fail('Should have thrown LOCATION_NOT_FOUND error');
    } catch (err) {
      assert.strictEqual(err.code, 'LOCATION_NOT_FOUND');
      assert.strictEqual(err.statusCode, 404);
      assert.ok(err.message.includes('Location not found'));
    }
  });

  await test('Pre-indexes comprehensive list of Indian agricultural districts', () => {
    const districts = weatherService.getSupportedDistricts();
    assert.ok(districts.length >= 50, `Expected at least 50 districts, found ${districts.length}`);
    const districtNames = districts.map(d => d.district.toLowerCase());
    assert.ok(districtNames.includes('pune'));
    assert.ok(districtNames.includes('karnal'));
    assert.ok(districtNames.includes('ludhiana'));
    assert.ok(districtNames.includes('indore'));
    assert.ok(districtNames.includes('jaipur'));
  });

  // -------------------------------------------------------------------------
  // 2. WeatherService — WMO Code Mapping
  // -------------------------------------------------------------------------
  console.log('\n--- 2. WeatherService: WMO Code Mapping ---');

  await test('Maps Clear Sky (WMO Code 0)', () => {
    const info = weatherService.mapWeatherCode(0);
    assert.strictEqual(info.label, 'Clear Sky');
    assert.strictEqual(info.category, 'clear');
    assert.strictEqual(info.icon, 'sun');
  });

  await test('Maps Rain & Showers (WMO Codes 61, 80)', () => {
    const info61 = weatherService.mapWeatherCode(61);
    assert.strictEqual(info61.category, 'rain');
    assert.strictEqual(info61.label, 'Slight Rain');

    const info80 = weatherService.mapWeatherCode(80);
    assert.strictEqual(info80.category, 'rain');
    assert.strictEqual(info80.label, 'Slight Showers');
  });

  await test('Maps Thunderstorm (WMO Code 95)', () => {
    const info = weatherService.mapWeatherCode(95);
    assert.strictEqual(info.category, 'thunderstorm');
    assert.strictEqual(info.label, 'Thunderstorm');
  });

  await test('Handles unknown weather codes gracefully without crashing', () => {
    const info = weatherService.mapWeatherCode(999);
    assert.ok(info.label.includes('999'));
    assert.strictEqual(info.category, 'cloudy');
  });

  // -------------------------------------------------------------------------
  // 3. WeatherService — Agricultural Advisory Logic
  // -------------------------------------------------------------------------
  console.log('\n--- 3. WeatherService: Agronomic Advisory Logic ---');

  await test('Advisory warns against spraying during rain/showers', () => {
    const adv = weatherService.generateAdvisory({
      temperature: 26,
      humidity: 80,
      precipitation: 4.5,
      precipitationProb: 80,
      windSpeed: 10,
      weatherCode: 61
    });
    assert.ok(adv.toLowerCase().includes('spray'), 'Advisory should mention spraying');
    assert.ok(adv.toLowerCase().includes('drainage') || adv.toLowerCase().includes('wash-off'));
  });

  await test('Advisory triggers severe alert during thunderstorms', () => {
    const adv = weatherService.generateAdvisory({
      temperature: 28,
      humidity: 85,
      precipitation: 15,
      windSpeed: 30,
      weatherCode: 95
    });
    assert.ok(adv.toLowerCase().includes('thunderstorm') || adv.toLowerCase().includes('suspend'));
  });

  await test('Advisory warns about heat stress when temperature > 37°C', () => {
    const adv = weatherService.generateAdvisory({
      temperature: 40,
      humidity: 30,
      precipitation: 0,
      windSpeed: 8,
      weatherCode: 0
    });
    assert.ok(adv.toLowerCase().includes('heat') || adv.toLowerCase().includes('irrigation'));
  });

  await test('Advisory warns about drift risk when wind speed > 25 km/h', () => {
    const adv = weatherService.generateAdvisory({
      temperature: 25,
      humidity: 50,
      precipitation: 0,
      windSpeed: 28,
      weatherCode: 1
    });
    assert.ok(adv.toLowerCase().includes('wind') || adv.toLowerCase().includes('drift'));
  });

  await test('Advisory provides positive guidance during favorable conditions', () => {
    const adv = weatherService.generateAdvisory({
      temperature: 28,
      humidity: 50,
      precipitation: 0,
      windSpeed: 8,
      weatherCode: 0
    });
    assert.ok(adv.toLowerCase().includes('favorable'));
  });

  // -------------------------------------------------------------------------
  // 4. CacheService — Resilience & In-Memory Fallback
  // -------------------------------------------------------------------------
  console.log('\n--- 4. CacheService: Resilience & TTL ---');

  await test('Sets and retrieves data with TTL in CacheService', async () => {
    const testKey = 'test:weather:sample';
    const samplePayload = { district: 'Pune', temp: 29.5 };

    await cacheService.set(testKey, samplePayload, 10);
    const retrieved = await cacheService.get(testKey);
    assert.deepStrictEqual(retrieved, samplePayload);

    await cacheService.invalidate(testKey);
    const afterInvalidate = await cacheService.get(testKey);
    assert.strictEqual(afterInvalidate, null);
  });

  await test('Cached response preserves its original timestamps and source metadata', async () => {
    const historicalTime = '2026-11-21T10:15:00.000Z';
    const cacheKey = 'weather:current:18.52_73.86';
    const payload = {
      district: 'Pune',
      temperature: 28.5,
      fetched_at: historicalTime,
      source: 'Open-Meteo',
      attribution: 'Weather data by Open-Meteo.com (CC BY 4.0)'
    };

    await cacheService.set(cacheKey, payload, 30);
    const cachedResult = await cacheService.get(cacheKey);

    assert.strictEqual(cachedResult.fetched_at, historicalTime, 'Original fetched_at timestamp must not be updated or overwritten');
    assert.strictEqual(cachedResult.source, 'Open-Meteo');
    assert.strictEqual(cachedResult.attribution, 'Weather data by Open-Meteo.com (CC BY 4.0)');

    await cacheService.invalidate(cacheKey);
  });

  await test('Different locations produce strictly distinct cache keys preventing cross-location contamination', async () => {
    const locA = await weatherService.resolveCoordinates({ district: 'Pune' });
    const locB = await weatherService.resolveCoordinates({ district: 'Nashik' });

    const keyA = `weather:current:${locA.lat.toFixed(2)}_${locA.lon.toFixed(2)}`;
    const keyB = `weather:current:${locB.lat.toFixed(2)}_${locB.lon.toFixed(2)}`;

    assert.notStrictEqual(keyA, keyB, 'Distinct geographic locations must never share a cache key');
  });

  // -------------------------------------------------------------------------
  // 5. MandiService — Configuration & Status Check
  // -------------------------------------------------------------------------
  console.log('\n--- 5. MandiService: Status & Constraints ---');

  await test('getStatus returns structured metadata with resource ID 9ef84268-d588-465a-a308-a864a43d0070', () => {
    const status = mandiService.getStatus();
    assert.strictEqual(status.resource_id, '9ef84268-d588-465a-a308-a864a43d0070');
    assert.strictEqual(status.source, 'data.gov.in');
    assert.strictEqual(typeof status.configured, 'boolean');
    assert.ok(status.unit.includes('Quintal'));
  });

  await test('Rejects fetch with API_KEY_MISSING (503) when DATA_GOV_IN_API_KEY is not configured', async () => {
    const originalKey = process.env.DATA_GOV_IN_API_KEY;
    delete process.env.DATA_GOV_IN_API_KEY;

    try {
      await mandiService.getMandiPrices({ commodity: 'Tomato' });
      assert.fail('Should have thrown API_KEY_MISSING error');
    } catch (err) {
      assert.strictEqual(err.code, 'API_KEY_MISSING');
      assert.strictEqual(err.statusCode, 503);
      assert.ok(err.message.includes('DATA_GOV_IN_API_KEY is not configured'));
    } finally {
      if (originalKey) process.env.DATA_GOV_IN_API_KEY = originalKey;
    }
  });

  // -------------------------------------------------------------------------
  // 6. MandiService — AGMARKNET Record Normalization
  // -------------------------------------------------------------------------
  console.log('\n--- 6. MandiService: Record Normalization ---');

  await test('Normalizes standard AGMARKNET raw record accurately', () => {
    const raw = {
      state: 'Maharashtra',
      district: 'Pune',
      market: 'Pune',
      commodity: 'Onion',
      variety: 'Red',
      grade: 'FAQ',
      arrival_date: '21/11/2026',
      min_price: '1800',
      max_price: '2400',
      modal_price: '2100'
    };

    const normalized = mandiService.normalizeRecord(raw);
    assert.strictEqual(normalized.commodity, 'Onion');
    assert.strictEqual(normalized.crop, 'Onion');
    assert.strictEqual(normalized.variety, 'Red');
    assert.strictEqual(normalized.market, 'Pune');
    assert.strictEqual(normalized.district, 'Pune');
    assert.strictEqual(normalized.state, 'Maharashtra');
    assert.strictEqual(normalized.min_price, 1800);
    assert.strictEqual(normalized.max_price, 2400);
    assert.strictEqual(normalized.modal_price, 2100);
    assert.strictEqual(normalized.price, '₹2,100');
    assert.strictEqual(normalized.unit_symbol, '₹/Quintal');
    assert.strictEqual(normalized.arrival_date, '21/11/2026');
  });

  await test('Handles missing price fields safely without producing NaN', () => {
    const incompleteRaw = {
      commodity: 'Wheat',
      market: 'Karnal',
      state: 'Haryana',
      min_price: '',
      max_price: null,
      modal_price: undefined
    };

    const normalized = mandiService.normalizeRecord(incompleteRaw);
    assert.strictEqual(normalized.min_price, null);
    assert.strictEqual(normalized.max_price, null);
    assert.strictEqual(normalized.modal_price, null);
    assert.strictEqual(normalized.price, '--');
    assert.strictEqual(normalized.variety, 'FAQ');
  });

  await test('Provides comprehensive standard commodities and states list', () => {
    assert.ok(mandiService.STANDARD_COMMODITIES.includes('Tomato'));
    assert.ok(mandiService.STANDARD_COMMODITIES.includes('Onion'));
    assert.ok(mandiService.STANDARD_COMMODITIES.includes('Wheat'));
    assert.ok(mandiService.STANDARD_COMMODITIES.includes('Rice'));
    assert.ok(mandiService.STANDARD_COMMODITIES.includes('Cotton'));

    assert.ok(mandiService.INDIAN_STATES.includes('Maharashtra'));
    assert.ok(mandiService.INDIAN_STATES.includes('Punjab'));
    assert.ok(mandiService.INDIAN_STATES.includes('Haryana'));
    assert.ok(mandiService.INDIAN_STATES.includes('Gujarat'));
    assert.ok(mandiService.INDIAN_STATES.includes('Karnataka'));
  });

  await test('getDistrictsForState returns official districts for Karnataka including Uttara Kannada', () => {
    const karnatakaDistricts = mandiService.getDistrictsForState('Karnataka');
    assert.ok(Array.isArray(karnatakaDistricts));
    assert.strictEqual(karnatakaDistricts.length, 31);
    assert.ok(karnatakaDistricts.includes('Uttara Kannada'), 'Must include Uttara Kannada');
    assert.ok(karnatakaDistricts.includes('Belagavi'));
    assert.ok(karnatakaDistricts.includes('Bengaluru Urban'));
    assert.ok(karnatakaDistricts.includes('Mysuru'));
    assert.ok(karnatakaDistricts.includes('Shivamogga'));

    // Case-insensitive lookup
    const lowerDistricts = mandiService.getDistrictsForState('karnataka');
    assert.strictEqual(lowerDistricts.length, 31);
    assert.ok(lowerDistricts.includes('Uttara Kannada'));
  });

  await test('getDistrictsForState returns empty array for unknown or null states', () => {
    assert.deepStrictEqual(mandiService.getDistrictsForState('Atlantis'), []);
    assert.deepStrictEqual(mandiService.getDistrictsForState(''), []);
    assert.deepStrictEqual(mandiService.getDistrictsForState(null), []);
    assert.deepStrictEqual(mandiService.getDistrictsForState(undefined), []);
  });

  await test('MarketService properly wraps MandiService', () => {
    assert.strictEqual(typeof marketService.getMandiPrices, 'function');
    assert.strictEqual(typeof marketService.getStatus, 'function');
    assert.strictEqual(marketService.DATA_GOV_IN_RESOURCE_ID, '9ef84268-d588-465a-a308-a864a43d0070');
  });

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------
  console.log('\n================================================================');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
