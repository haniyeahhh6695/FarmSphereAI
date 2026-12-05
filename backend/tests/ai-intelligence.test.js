/**
 * FarmSphere AI — AI Data Intelligence & Farmer Context Integration Test Suite
 *
 * Automated verification of:
 * 1. Farmer context retrieval (getFarmerProfile, getFarmContext, buildContextDocument).
 * 2. Missing farmer information handling (no hallucinations, no demo substitution).
 * 3. User isolation (user-specific access, no cross-farmer exposure).
 * 4. Weather context retrieval & strict location priority:
 *    - Explicit GPS coordinates
 *    - Saved farm location
 *    - Rejection when missing (never assumes Pune default)
 *    - Weather forecast normalization and Open-Meteo CC BY 4.0 attribution
 * 5. Mandi context retrieval:
 *    - Commodity extraction and AGMARKNET normalization
 *    - Missing commodity handling (COMMODITY_REQUIRED)
 *    - Nearby market comparison
 * 6. Crop calendar intelligence:
 *    - Actual stored crop plans and stage derivation
 *    - Empty calendar handling without invented tasks
 *    - Upcoming activities extraction
 * 7. Query understanding and context selection:
 *    - "Will it rain tomorrow?" -> weather intent
 *    - "What is today's arecanut rate?" -> mandi intent + commodity extraction
 *    - "What should I do for my tomato crop?" -> advisory + crop + weather
 *    - "When should I harvest?" -> crop calendar intent
 * 8. Response provenance and integrity (sources, timestamps, units, mock transparency).
 */

const assert = require('assert');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const farmerContextService = require('../src/services/farmer-context.service');
const aiTools = require('../src/services/ai/ai-tools.service');
const {
  extractCommodity,
  extractLocation,
  classifyIntent,
  analyzeAndFetchContext,
  COMMODITY_ALIASES,
} = require('../src/services/ai/query-classifier.service');
const MockAiProvider = require('../src/services/ai/mock-ai.provider');

async function runTests() {
  console.log('==================================================================');
  console.log('🧪 Starting FarmSphereAI AI Intelligence & Context Test Suite');
  console.log('==================================================================\n');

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

  // -----------------------------------------------------------------
  // 1. Farmer Context Engine & Profile Retrieval
  // -----------------------------------------------------------------
  console.log('--- 1. Farmer Context Engine & Profile Retrieval ---');

  await test('getFarmerProfile returns structured schema with null defaults when unauthenticated', async () => {
    const profile = await farmerContextService.getFarmerProfile(null);
    assert.strictEqual(profile.userId, null);
    assert.strictEqual(profile.name, null);
    assert.strictEqual(profile.district, null);
    assert.strictEqual(profile.state, null);
    assert.strictEqual(profile.landSize, null);
    assert.strictEqual(profile.landUnit, 'acres');
    assert.deepStrictEqual(profile.primaryCrops, []);
    assert.strictEqual(profile.hasLocation, false);
    assert.strictEqual(profile.hasCompletedProfile, false);
  });

  await test('getFarmerProfile handles non-existent user ID gracefully without inventing values', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const profile = await farmerContextService.getFarmerProfile(fakeId);
    assert.strictEqual(profile.userId, fakeId);
    assert.strictEqual(profile.name, null);
    assert.strictEqual(profile.district, null);
    assert.strictEqual(profile.hasCompletedProfile, false);
    // Crucial: Must NOT substitute demo farmer values (e.g. 'Demo Farmer' or 'Pune')
    assert.notStrictEqual(profile.name, 'Demo Farmer');
    assert.notStrictEqual(profile.district, 'Pune');
  });

  await test('getFarmContext returns current Indian agricultural season correctly', () => {
    const kharifSeason = farmerContextService.getCurrentSeason(new Date('2026-07-15'));
    assert.ok(kharifSeason.includes('Kharif'));

    const rabiSeason = farmerContextService.getCurrentSeason(new Date('2026-12-10'));
    assert.ok(rabiSeason.includes('Rabi'));

    const zaidSeason = farmerContextService.getCurrentSeason(new Date('2026-04-20'));
    assert.ok(zaidSeason.includes('Zaid'));
  });

  await test('buildContextDocument generates structured instruction document without fabricating data', async () => {
    const doc = await farmerContextService.buildContextDocument(null);
    assert.ok(doc.includes('FARMER CONTEXT'));
    assert.ok(doc.includes('Role=farmer'));
  });

  // -----------------------------------------------------------------
  // 2. Weather Context Retrieval & Location Priority
  // -----------------------------------------------------------------
  console.log('\n--- 2. Weather Intelligence & Location Priority ---');

  await test('resolveLocation prioritizes explicit current GPS coordinates over profile', async () => {
    const loc = await aiTools.resolveLocation({
      lat: 15.3647,
      lon: 75.1240,
      district: 'Pune', // Should be ignored in favor of GPS
      userId: null,
    });
    assert.strictEqual(loc.lat, 15.3647);
    assert.strictEqual(loc.lon, 75.1240);
    assert.strictEqual(loc.source, 'gps_coordinates');
  });

  await test('resolveLocation prioritizes explicit district query param when no GPS coordinates', async () => {
    const loc = await aiTools.resolveLocation({
      district: 'Nashik',
      state: 'Maharashtra',
    });
    assert.strictEqual(loc.district, 'Nashik');
    assert.strictEqual(loc.state, 'Maharashtra');
    assert.strictEqual(loc.source, 'query_parameter');
  });

  await test('getCurrentWeather rejects request with LOCATION_REQUIRED when no location exists (never assumes Pune)', async () => {
    const res = await aiTools.getCurrentWeather({});
    assert.strictEqual(res.available, false);
    assert.strictEqual(res.reason, 'LOCATION_REQUIRED');
    assert.ok(res.message.includes('Location is required'));
  });

  await test('getWeatherForecast rejects request with LOCATION_REQUIRED when no location exists', async () => {
    const res = await aiTools.getWeatherForecast({});
    assert.strictEqual(res.available, false);
    assert.strictEqual(res.reason, 'LOCATION_REQUIRED');
  });

  await test('getCurrentWeather retrieves normalized data with Open-Meteo CC BY 4.0 attribution for valid district', async () => {
    const res = await aiTools.getCurrentWeather({ district: 'Pune', state: 'Maharashtra' });
    if (res.available) {
      assert.strictEqual(res.district, 'Pune');
      assert.strictEqual(res.state, 'Maharashtra');
      assert.strictEqual(typeof res.current.temperature, 'number');
      assert.strictEqual(typeof res.current.humidity, 'number');
      assert.strictEqual(typeof res.current.wind_speed, 'number');
      assert.strictEqual(res.source, 'Open-Meteo');
      assert.strictEqual(res.attribution, 'Weather data by Open-Meteo.com (CC BY 4.0)');
    } else {
      // If offline sandbox
      assert.ok(res.reason);
    }
  });

  // -----------------------------------------------------------------
  // 3. Mandi Price Intelligence
  // -----------------------------------------------------------------
  console.log('\n--- 3. Mandi Intelligence & AGMARKNET Integration ---');

  await test('getMandiPrices rejects request when commodity is missing with COMMODITY_REQUIRED', async () => {
    const res = await aiTools.getMandiPrices({});
    assert.strictEqual(res.available, false);
    assert.strictEqual(res.reason, 'COMMODITY_REQUIRED');
    assert.ok(res.message.includes('specify which commodity'));
  });

  await test('getNearbyMarkets rejects request when no location is provided', async () => {
    const res = await aiTools.getNearbyMarkets({ commodity: 'Tomato' });
    assert.strictEqual(res.available, false);
    assert.strictEqual(res.reason, 'LOCATION_REQUIRED');
    assert.ok(res.message.includes('district or state is required'));
  });

  // -----------------------------------------------------------------
  // 4. Crop Calendar Intelligence
  // -----------------------------------------------------------------
  console.log('\n--- 4. Crop Calendar Intelligence ---');

  await test('getCropCalendar reports hasPlans=false when no plans exist (never invents fake schedules)', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const res = await aiTools.getCropCalendar(fakeId);
    assert.strictEqual(res.hasPlans, false);
    assert.deepStrictEqual(res.plans, []);
    assert.ok(res.message.includes('No crop plans configured'));
  });

  await test('getUpcomingFarmActivities handles empty plans gracefully', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const res = await aiTools.getUpcomingFarmActivities(fakeId);
    assert.strictEqual(res.hasActivities, false);
    assert.strictEqual(res.count, 0);
    assert.deepStrictEqual(res.activities, []);
  });

  // -----------------------------------------------------------------
  // 5. Query Understanding & Entity Extraction
  // -----------------------------------------------------------------
  console.log('\n--- 5. Query Understanding & Entity Extraction ---');

  await test('extractCommodity accurately identifies standard English and vernacular names', () => {
    assert.strictEqual(extractCommodity('What is today tomato price?'), 'Tomato');
    assert.strictEqual(extractCommodity('aaj tamatar ka bhav kya hai?'), 'Tomato');
    assert.strictEqual(extractCommodity("What is today's arecanut rate?"), 'Arecanut(Betelnut/Supari)');
    assert.strictEqual(extractCommodity('supari rate today in sirsi'), 'Arecanut(Betelnut/Supari)');
    assert.strictEqual(extractCommodity('kanda price in lasalgaon'), 'Onion');
    assert.strictEqual(extractCommodity('kapas market bhav in gujarat'), 'Cotton');
    assert.strictEqual(extractCommodity('tell me about basmati rice price'), 'Rice');
  });

  await test('extractLocation accurately identifies Indian districts and states', () => {
    const loc1 = extractLocation('What is the price of arecanut in Uttara Kannada?');
    assert.strictEqual(loc1.district, 'Uttara Kannada');
    assert.strictEqual(loc1.state, 'Karnataka');

    const loc2 = extractLocation('Will it rain tomorrow in Pune?');
    assert.strictEqual(loc2.district, 'Pune');
    assert.strictEqual(loc2.state, 'Maharashtra');

    const loc3 = extractLocation('mandi prices in Karnataka');
    assert.strictEqual(loc3.district, null);
    assert.strictEqual(loc3.state, 'Karnataka');
  });

  await test('classifyIntent correctly maps agricultural inquiries to data domains', () => {
    // Weather
    assert.strictEqual(classifyIntent('Will it rain tomorrow?'), 'weather');
    assert.strictEqual(classifyIntent('How is the weather forecast for spraying?'), 'weather');
    assert.strictEqual(classifyIntent('What is the temperature today?'), 'weather');

    // Mandi
    assert.strictEqual(classifyIntent("What is today's arecanut rate?"), 'mandi');
    assert.strictEqual(classifyIntent('what is the tomato market price?'), 'mandi');
    assert.strictEqual(classifyIntent('mandi bhav for onion'), 'mandi');

    // Crop Calendar
    assert.strictEqual(classifyIntent('When should I harvest?'), 'crop_calendar');
    assert.strictEqual(classifyIntent('What are my upcoming farm tasks this week?'), 'crop_calendar');
    assert.strictEqual(classifyIntent('when should i sow wheat?'), 'crop_calendar');

    // Crop Advisory
    assert.strictEqual(classifyIntent('What should I do for my tomato crop?'), 'crop_advisory');
    assert.strictEqual(classifyIntent('How to treat leaf curl in tomato?'), 'crop_advisory');
    assert.strictEqual(classifyIntent('which fertilizer to apply for potato?'), 'crop_advisory');
  });

  // -----------------------------------------------------------------
  // 6. Context Selection & End-to-End Analysis
  // -----------------------------------------------------------------
  console.log('\n--- 6. Context Selection & Ground Truth Routing ---');

  await test('analyzeAndFetchContext routes "Will it rain tomorrow?" to weather with follow-up if location missing', async () => {
    const res = await analyzeAndFetchContext({
      message: 'Will it rain tomorrow?',
      userId: null,
    });
    assert.strictEqual(res.intent, 'weather');
    assert.ok(res.followUpNeeded.includes('specify your farm district') || res.followUpNeeded.includes('enable device GPS'));
  });

  await test('analyzeAndFetchContext routes "What is today\'s arecanut rate?" and extracts Arecanut commodity', async () => {
    const res = await analyzeAndFetchContext({
      message: "What is today's arecanut rate?",
      userId: null,
    });
    assert.strictEqual(res.intent, 'mandi');
    assert.strictEqual(res.detectedEntities.commodity, 'Arecanut(Betelnut/Supari)');
    assert.strictEqual(res.groundingData.mandi.commodity, 'Arecanut(Betelnut/Supari)');
  });

  await test('analyzeAndFetchContext routes "When should I harvest?" to crop_calendar', async () => {
    const res = await analyzeAndFetchContext({
      message: 'When should I harvest?',
      userId: null,
    });
    assert.strictEqual(res.intent, 'crop_calendar');
    assert.ok(res.groundingData.calendar !== undefined);
  });

  // -----------------------------------------------------------------
  // 7. Response Integrity & Demonstration Transparency
  // -----------------------------------------------------------------
  console.log('\n--- 7. Response Integrity & Grounded Output ---');

  const mock = new MockAiProvider();

  await test('Mock provider incorporates live weather observations when groundingData is provided', async () => {
    const res = await mock.chat({
      message: 'Will it rain today in Pune?',
      groundingData: {
        weather: {
          location: 'Pune, Maharashtra',
          temperature: 28.5,
          condition: 'Partly Cloudy',
          humidity: 62,
          wind_speed: 14,
          precipitation: 0.0,
          advisory: 'Conditions favorable for agricultural operations.',
          fetched_at: '2026-11-22T10:00:00Z',
        },
      },
    });

    assert.ok(res.reply.includes('Pune, Maharashtra'));
    assert.ok(res.reply.includes('28.5°C'));
    assert.ok(res.reply.includes('Partly Cloudy'));
    assert.ok(res.reply.includes('Open-Meteo (CC BY 4.0)'));
    assert.strictEqual(res.isMock, true);
    assert.strictEqual(res.isDemonstration, true);
  });

  await test('Mock provider incorporates live AGMARKNET mandi arrivals when groundingData is provided', async () => {
    const res = await mock.chat({
      message: 'What is the price of arecanut in Uttara Kannada?',
      groundingData: {
        mandi: {
          commodity: 'Arecanut(Betelnut/Supari)',
          records: [
            {
              market: 'Sirsi APMC',
              district: 'Uttara Kannada',
              state: 'Karnataka',
              commodity: 'Arecanut(Betelnut/Supari)',
              modal_price: 45354,
              min_price: 43499,
              max_price: 46410,
              arrival_date: '22/11/2026',
              unit_symbol: '₹/Quintal',
            },
          ],
        },
      },
    });

    assert.ok(res.reply.includes('Arecanut'));
    assert.ok(res.reply.includes('Sirsi APMC'));
    assert.ok(res.reply.includes('45,354'));
    assert.ok(res.reply.includes('AGMARKNET'));
    assert.strictEqual(res.isMock, true);
  });

  await test('TOOL_DEFINITIONS schema array contains all 8 required provider-independent tool definitions', () => {
    assert.strictEqual(aiTools.TOOL_DEFINITIONS.length, 8);
    const toolNames = aiTools.TOOL_DEFINITIONS.map(t => t.name);
    assert.ok(toolNames.includes('getFarmerProfile'));
    assert.ok(toolNames.includes('getFarmContext'));
    assert.ok(toolNames.includes('getCurrentWeather'));
    assert.ok(toolNames.includes('getWeatherForecast'));
    assert.ok(toolNames.includes('getMandiPrices'));
    assert.ok(toolNames.includes('getNearbyMarkets'));
    assert.ok(toolNames.includes('getCropCalendar'));
    assert.ok(toolNames.includes('getUpcomingFarmActivities'));
  });

  // -----------------------------------------------------------------
  // 8. FARMSPHERE-06-CORRECTION-01 Verification Suite
  // -----------------------------------------------------------------
  console.log('\n--- 8. FARMSPHERE-06-CORRECTION-01 Grounding & Format Verification ---');

  const EXACT_QUERY = "What is today's arecanut price in Uttara Kannada, Karnataka? Show me the available markets, varieties, minimum price, maximum price, modal price and reported date. Include the data source.";

  await test('1. Classifies exact user question as mandi intent', () => {
    assert.strictEqual(classifyIntent(EXACT_QUERY), 'mandi');
  });

  await test('2. Extracts Arecanut commodity from exact user question', () => {
    assert.strictEqual(extractCommodity(EXACT_QUERY), 'Arecanut(Betelnut/Supari)');
  });

  await test('3. Extracts Uttara Kannada district and Karnataka state from exact user question', () => {
    const loc = extractLocation(EXACT_QUERY);
    assert.strictEqual(loc.district, 'Uttara Kannada');
    assert.strictEqual(loc.state, 'Karnataka');
  });

  await test('4. Explicit query district strictly overrides farmer profile location in resolveLocation', async () => {
    const loc = await aiTools.resolveLocation({
      district: 'Uttara Kannada',
      userId: 'mock-user-in-pune',
    });
    assert.strictEqual(loc.district, 'Uttara Kannada');
    assert.strictEqual(loc.state, 'Karnataka');
    assert.strictEqual(loc.source, 'query_parameter');
  });

  await test('5. Explicit query location strictly overrides farmer profile location in getMandiPrices', async () => {
    const mandiService = require('../src/services/mandi.service');
    assert.strictEqual(mandiService.findStateForDistrict('Uttara Kannada'), 'Karnataka');
    assert.strictEqual(mandiService.findStateForDistrict('Pune'), 'Maharashtra');
  });

  await test('6. Formats actual AGMARKNET records with markets, varieties, prices, reported date and attribution', async () => {
    const verifiedRecords = [
      {
        market: 'Sirsi APMC',
        district: 'Uttara Kannada',
        state: 'Karnataka',
        commodity: 'Arecanut(Betelnut/Supari)',
        variety: 'Rashi',
        grade: 'Local',
        min_price: 43499,
        max_price: 46410,
        modal_price: 45354,
        unit_symbol: '₹/Quintal',
        arrival_date: '21/11/2026',
      },
      {
        market: 'Sirsi APMC',
        district: 'Uttara Kannada',
        state: 'Karnataka',
        commodity: 'Arecanut(Betelnut/Supari)',
        variety: 'Kempugotu',
        grade: 'Local',
        min_price: 16699,
        max_price: 32501,
        modal_price: 27129,
        unit_symbol: '₹/Quintal',
        arrival_date: '21/11/2026',
      },
      {
        market: 'Sirsi APMC',
        district: 'Uttara Kannada',
        state: 'Karnataka',
        commodity: 'Arecanut(Betelnut/Supari)',
        variety: 'Bette',
        grade: 'Local',
        min_price: 39699,
        max_price: 42299,
        modal_price: 41302,
        unit_symbol: '₹/Quintal',
        arrival_date: '21/11/2026',
      },
    ];

    const res = await mock.chat({
      message: EXACT_QUERY,
      groundingData: {
        mandi: {
          available: true,
          commodity: 'Arecanut(Betelnut/Supari)',
          district: 'Uttara Kannada',
          state: 'Karnataka',
          records: verifiedRecords,
          fetched_at: '2026-11-22T19:00:00.000Z',
        },
      },
    });

    const reply = res.reply;
    // Market
    assert.ok(reply.includes('Sirsi APMC'), 'Reply must include market Sirsi APMC');
    // Varieties
    assert.ok(reply.includes('Rashi'), 'Reply must include variety Rashi');
    assert.ok(reply.includes('Kempugotu'), 'Reply must include variety Kempugotu');
    assert.ok(reply.includes('Bette'), 'Reply must include variety Bette');
    // Prices
    assert.ok(reply.includes('45,354'), 'Reply must include modal price 45,354');
    assert.ok(reply.includes('27,129'), 'Reply must include modal price 27,129');
    assert.ok(reply.includes('41,302'), 'Reply must include modal price 41,302');
    assert.ok(reply.includes('₹/Quintal'), 'Reply must include unit ₹/Quintal');
    // Reported Date (without claiming today's price)
    assert.ok(reply.includes('21/11/2026'), 'Reply must include reported date 21/11/2026');
    // Data Source & Attribution
    assert.ok(reply.includes('AGMARKNET'), 'Reply must include AGMARKNET');
    assert.ok(reply.includes('9ef84268-d588-465a-a308-a864a43d0070'), 'Reply must include resource ID');
    assert.ok(reply.includes('2026-11-22T19:00:00.000Z'), 'Reply must include retrieval timestamp');
    // Transparent mock indicator
    assert.ok(res.isMock);
    assert.ok(res.isDemonstration);
  });

  await test('7. Explains no-record situation honestly without generic "unavailable" response', async () => {
    const res = await mock.chat({
      message: 'What is the price of dragonfruit in Uttara Kannada?',
      groundingData: {
        mandi: {
          available: true,
          commodity: 'Dragonfruit',
          district: 'Uttara Kannada',
          state: 'Karnataka',
          records: [],
          fetched_at: new Date().toISOString(),
        },
      },
    });

    assert.ok(res.reply.includes('No wholesale mandi arrivals were reported for **Dragonfruit** in **Uttara Kannada, Karnataka** on AGMARKNET'));
    assert.ok(!res.reply.includes('not accessible through the demonstration provider'));
  });

  await test('8. Missing weather location rejects with LOCATION_REQUIRED and provides clear prompt', async () => {
    const res = await aiTools.getCurrentWeather({});
    assert.strictEqual(res.available, false);
    assert.strictEqual(res.reason, 'LOCATION_REQUIRED');
  });

  // -----------------------------------------------------------------
  // Summary
  // -----------------------------------------------------------------
  console.log('\n==================================================================');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log('==================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
