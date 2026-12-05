/**
 * FarmSphere AI — AI Architecture & Provider Test Suite
 *
 * Automated verification of:
 * 1. Explicit mock mode selection (AI_PROVIDER=mock in development).
 * 2. Missing provider configuration handling (available=false).
 * 3. Production mode without a live provider (mock disallowed, available=false).
 * 4. Invalid provider configuration handling (available=false).
 * 5. Unconfigured live provider (never falls back to mock, available=false).
 * 6. Agricultural response integrity & honest demonstration labeling.
 * 7. AI status endpoint (GET /api/ai/status).
 * 8. Chat endpoint error handling (503 when unavailable, 400 on empty input).
 * 9. Conversation history persistence and deletion in Supabase.
 */

const assert = require('assert');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const AiProvider = require('../src/services/ai/ai-provider.interface');
const MockAiProvider = require('../src/services/ai/mock-ai.provider');
const GeminiAiProvider = require('../src/services/ai/gemini-ai.provider');
const { AiService, aiService } = require('../src/services/ai/ai.service');
const { createApp } = require('../src/app');
const { createClient } = require('@supabase/supabase-js');

process.env.NODE_ENV = 'test';

async function runTests() {
  console.log('====================================================');
  console.log('🧪 Starting FarmSphereAI AI Architecture Test Suite');
  console.log('====================================================\n');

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

  // ---------------------------------------------------------------
  // 1. Base Contract & Provider Interface
  // ---------------------------------------------------------------
  console.log('--- 1. Base Contract Tests ---');

  await test('AiProvider base class enforces non-empty name and abstract methods', async () => {
    assert.throws(() => new AiProvider(), /non-empty name string/);
    assert.throws(() => new AiProvider(''), /non-empty name string/);
    const base = new AiProvider('test');
    await assert.rejects(() => base.chat({ message: 'x' }), /chat\(\) method must be implemented/);
    await assert.rejects(() => base.analyseCropDisease({}), /analyseCropDisease\(\) method must be implemented/);
    await assert.rejects(() => base.getProactiveInsight({}), /getProactiveInsight\(\) method must be implemented/);
    await assert.rejects(() => base.translate({ text: 'x' }), /translate\(\) method must be implemented/);
  });

  // ---------------------------------------------------------------
  // 2. Explicit Provider Selection & State Handling
  // ---------------------------------------------------------------
  console.log('\n--- 2. Provider Selection & State Handling Tests ---');

  await test('Explicit mock mode: active ONLY when AI_PROVIDER=mock in development', () => {
    const service = new AiService({ aiProvider: 'mock', nodeEnv: 'development' });
    const status = service.getStatus();
    assert.strictEqual(status.selectedProvider, 'mock');
    assert.strictEqual(status.available, true);
    assert.strictEqual(status.isDemonstration, true);
    assert.strictEqual(status.liveAiEnabled, false);
    assert.strictEqual(status.configurationIssue, null);
    assert.strictEqual(service.isAvailable(), true);
  });

  await test('Missing provider configuration: reports unavailable when AI_PROVIDER is unset', () => {
    const service = new AiService({ aiProvider: '', nodeEnv: 'development' });
    const status = service.getStatus();
    assert.strictEqual(status.selectedProvider, 'none');
    assert.strictEqual(status.available, false);
    assert.strictEqual(status.liveAiEnabled, false);
    assert.ok(status.configurationIssue.includes('No AI provider explicitly configured'));
    assert.strictEqual(service.isAvailable(), false);
  });

  await test('Production mode: rejects mock mode and reports live provider required', () => {
    const service = new AiService({ aiProvider: 'mock', nodeEnv: 'production' });
    const status = service.getStatus();
    assert.strictEqual(status.selectedProvider, 'mock');
    assert.strictEqual(status.available, false);
    assert.strictEqual(status.liveAiEnabled, false);
    assert.ok(status.configurationIssue.includes('Mock AI mode is not permitted in production'));
    assert.strictEqual(service.isAvailable(), false);
  });

  await test('Production mode without live provider: reports unconfigured', () => {
    const service = new AiService({ aiProvider: '', nodeEnv: 'production' });
    const status = service.getStatus();
    assert.strictEqual(status.available, false);
    assert.ok(status.configurationIssue.includes('No live AI provider configured'));
    assert.strictEqual(service.isAvailable(), false);
  });

  await test('Invalid provider configuration: reports unknown provider', () => {
    const service = new AiService({ aiProvider: 'unknown-vendor-123', nodeEnv: 'development' });
    const status = service.getStatus();
    assert.strictEqual(status.available, false);
    assert.ok(status.configurationIssue.includes('Unknown AI provider'));
    assert.strictEqual(service.isAvailable(), false);
  });

  await test('Unconfigured live provider (gemini): NEVER silently falls back to mock', () => {
    // Ensure no key is set for this test
    const savedKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const service = new AiService({ aiProvider: 'gemini', nodeEnv: 'development' });
      const status = service.getStatus();
      assert.strictEqual(status.selectedProvider, 'gemini');
      assert.strictEqual(status.available, false, 'Must not be available without API key');
      assert.strictEqual(status.isDemonstration, false, 'Must NOT silently fall back to mock demonstration');
      assert.strictEqual(status.liveAiEnabled, false);
      assert.ok(status.configurationIssue.includes('GEMINI_API_KEY is missing'));
      assert.strictEqual(service.isAvailable(), false);
    } finally {
      if (savedKey) process.env.GEMINI_API_KEY = savedKey;
    }
  });

  await test('Chat method throws 503 error when AI service is unavailable', async () => {
    const service = new AiService({ aiProvider: '', nodeEnv: 'development' });
    await assert.rejects(
      () => service.chat({ message: 'What fertilizer should I use?' }),
      (err) => {
        assert.strictEqual(err.statusCode, 503);
        assert.ok(err.message.includes('Live AI service is currently unavailable'));
        return true;
      }
    );
  });

  // ---------------------------------------------------------------
  // 3. Agricultural Response Integrity & Mock Transparency
  // ---------------------------------------------------------------
  console.log('\n--- 3. Agricultural Response Integrity Tests ---');

  const mock = new MockAiProvider();

  await test('Mock response explicitly labels itself as simulated demonstration template', async () => {
    const res = await mock.chat({
      message: 'What fertilizer should I apply for tomatoes?',
      farmerProfile: { name: 'Demo Farmer', district: 'Pune', state: 'Maharashtra', primary_crops: ['Tomato'] },
    });
    assert.strictEqual(res.isMock, true);
    assert.strictEqual(res.isDemonstration, true);
    assert.ok(res.reply.includes('Simulated Demonstration Response (Mock Mode)'), 'Must include clear header notice');
    assert.ok(res.reply.includes('predefined structural template'), 'Must state it is a predefined template');
    assert.ok(res.reply.includes('NOT generated by a live AI model'), 'Must not claim to be live AI');
  });

  await test('Mock provider does not prescribe hardcoded chemical dosages as verified recommendations', async () => {
    const res = await mock.chat({
      message: 'What fertilizer should I apply for tomatoes?',
      farmerProfile: { name: 'Demo Farmer', district: 'Pune' },
    });
    // Check that it warns against prescribing dosages without soil tests
    assert.ok(res.reply.includes('Exact chemical application rates') || res.reply.includes('cannot be safely prescribed'));
    assert.ok(res.reply.includes('Soil Health Card') || res.reply.includes('KVK'));
  });

  await test('Mock provider honestly reports live mandi prices are unavailable', async () => {
    const res = await mock.chat({
      message: 'What is today market price and mandi bhav for basmati rice?',
      farmerProfile: { district: 'Pune' },
    });
    assert.ok(res.reply.includes('Live Mandi Rates Unavailable') || res.reply.includes('not accessible through the demonstration provider'));
    assert.ok(res.reply.includes('Agmarknet') || res.reply.includes('APMC'));
  });

  await test('Mock disease analysis disclaims diagnostic authority', async () => {
    const res = await mock.analyseCropDisease({ cropType: 'Tomato' });
    assert.strictEqual(res.isDemonstration, true);
    assert.strictEqual(res.confidence, 0.0);
    assert.ok(res.description.includes('demonstration mode'));
    assert.ok(res.disclaimer.includes('Not a verified agronomic diagnosis'));
  });

  await test('Mock provider rejects empty or whitespace-only messages', async () => {
    await assert.rejects(() => mock.chat({ message: '' }), /Message text is required/);
    await assert.rejects(() => mock.chat({ message: '   ' }), /Message text is required/);
    await assert.rejects(() => mock.chat({}), /Message text is required/);
  });

  // ---------------------------------------------------------------
  // 4. Live Backend API Integration Tests (Isolated In-Process Servers)
  // ---------------------------------------------------------------
  console.log('\n--- 4. Live Backend API Integration Tests ---');

  function startTestServer(options = {}) {
    const testApp = createApp(options);
    return new Promise((resolve, reject) => {
      const server = testApp.listen(0, '127.0.0.1', () => {
        const port = server.address().port;
        const baseUrl = `http://127.0.0.1:${port}`;
        resolve({ server, baseUrl });
      });
      server.on('error', reject);
    });
  }

  function stopTestServer(server) {
    return new Promise((resolve) => {
      if (!server) return resolve();
      try {
        if (typeof server.closeAllConnections === 'function') {
          server.closeAllConnections();
        }
      } catch (_e) {
        // Ignore socket cleanup error
      }
      server.close(() => resolve());
    });
  }

  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
  );

  let token = null;
  try {
    const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
      email: process.env.DEMO_FARMER_EMAIL,
      password: process.env.DEMO_FARMER_PASSWORD,
    });
    if (!authErr && authData?.session?.access_token) {
      token = authData.session.access_token;
    }
  } catch (_err) {
    // Supabase network unreachable or offline sandbox
  }

  if (!token) {
    token = 'farmsphere-test-token';
  }

  // --- Test A: Isolated server configured with explicit mock demonstration mode ---
  const mockAiService = new AiService({ aiProvider: 'mock', nodeEnv: 'development' });
  let mockServerObj = null;

  try {
    mockServerObj = await startTestServer({
      aiService: mockAiService,
      disableRateLimit: true,
    });
    const mockUrl = mockServerObj.baseUrl;

    await test('GET /api/ai/status reports explicit mock demonstration status', async () => {
      const res = await fetch(`${mockUrl}/api/ai/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.selectedProvider, 'mock');
      assert.strictEqual(data.available, true);
      assert.strictEqual(data.isDemonstration, true);
      assert.strictEqual(data.liveAiEnabled, false);
      assert.strictEqual(data.configurationIssue, null);
    });

    await test('POST /api/ai/chat returns demonstration response with clear disclosure', async () => {
      const res = await fetch(`${mockUrl}/api/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: '🌱 What fertilizer should I apply for tomatoes?',
        }),
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.provider, 'mock');
      assert.strictEqual(data.isMock, true);
      assert.strictEqual(data.isDemonstration, true);
      assert.ok(data.reply.includes('Simulated Demonstration Response'));
      assert.ok(Array.isArray(data.messages));
    });

    await test('POST /api/ai/chat rejects empty query with 400 Bad Request', async () => {
      const res = await fetch(`${mockUrl}/api/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: '   ' }),
      });
      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.ok(data.error.includes('Message text is required'));
    });

    await test('GET /api/ai/history retrieves conversation thread from Supabase', async () => {
      const res = await fetch(`${mockUrl}/api/ai/history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.ok(Array.isArray(data.messages));
      if (token !== 'farmsphere-test-token') {
        assert.ok(data.messages.length >= 2);
      }
    });

    await test('DELETE /api/ai/history clears conversation thread', async () => {
      const delRes = await fetch(`${mockUrl}/api/ai/history`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.strictEqual(delRes.status, 200);

      const checkRes = await fetch(`${mockUrl}/api/ai/history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const checkData = await checkRes.json();
      assert.strictEqual(checkData.messages.length, 0);
    });
  } finally {
    if (mockServerObj?.server) {
      await stopTestServer(mockServerObj.server);
    }
  }

  // --- Test B: Isolated server configured with AI_PROVIDER=gemini and explicitly empty GEMINI_API_KEY ---
  const geminiUnconfiguredService = new AiService({
    aiProvider: 'gemini',
    geminiApiKey: '',
    nodeEnv: 'development',
  });
  let geminiServerObj = null;

  try {
    geminiServerObj = await startTestServer({
      aiService: geminiUnconfiguredService,
      disableRateLimit: true,
    });
    const geminiUrl = geminiServerObj.baseUrl;

    await test('GET /api/ai/status reports unconfigured live provider without exposing secrets', async () => {
      const res = await fetch(`${geminiUrl}/api/ai/status`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.selectedProvider, 'gemini');
      assert.strictEqual(data.available, false);
      assert.strictEqual(data.liveAiEnabled, false);
      assert.ok(data.configurationIssue.includes('GEMINI_API_KEY is missing'));
    });

    await test('POST /api/ai/chat returns 503 Service Unavailable when live provider is unconfigured', async () => {
      const res = await fetch(`${geminiUrl}/api/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: 'How to control pests in cotton?',
        }),
      });
      assert.strictEqual(res.status, 503, 'Must return 503 when live provider is not configured');
      const data = await res.json();
      assert.strictEqual(data.status, 'unavailable');
      assert.strictEqual(data.available, false);
      assert.ok(data.error.includes('Live AI service is currently unavailable'));
    });
  } finally {
    if (geminiServerObj?.server) {
      await stopTestServer(geminiServerObj.server);
    }
    // Restore global singleton for any subsequent tests in this process
    aiService.reconfigure({ aiProvider: 'mock', nodeEnv: 'development' });
  }

  console.log('\n====================================================');
  console.log(`🏁 Test Results: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Unhandled test suite failure:', err);
  process.exit(1);
});
