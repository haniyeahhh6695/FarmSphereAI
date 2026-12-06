/**
 * FarmSphere AI — Information Hub Report Generator & Query Router
 *
 * Orchestrates:
 * 1. One-shot query classification into the 9 supported agricultural topics.
 * 2. Guided input validation & farmer profile defaults.
 * 3. Topic-specific data retrieval (Open-Meteo, AGMARKNET, Supabase, ICAR references).
 * 4. Deterministic source-grounded report generation (with optional behind-the-scenes
 *    AI summarization/translation when a live AI provider is configured).
 * 5. Per-farmer report history persistence.
 */

const { getTopicById, HUB_TOPICS, SUPPORTED_LANGUAGES } = require('./topics.config');
const agriReference = require('./agri-reference.adapter');
const aiTools = require('../ai/ai-tools.service');
const queryClassifier = require('../ai/query-classifier.service');
const schemesService = require('../schemes.service');
const farmerContextService = require('../farmer-context.service');
const { aiService: defaultAiService } = require('../ai/ai.service');

const VALID_LANG_CODES = new Set(SUPPORTED_LANGUAGES.map((l) => l.code));

// In-memory fallback store used when Supabase is unavailable or in isolated tests
const memoryReportHistory = new Map();

/**
 * Route a one-shot natural language search query to one of the 9 hub topics.
 */
function routeQueryToTopic(query) {
  const raw = String(query || '').trim();
  const lower = raw.toLowerCase();

  // Check specialized agricultural topics first
  if (/\b(disease|pest|blight|curl|insect|worm|borer|fungus|spots|yellowing|aphid|whitefly|rot)\b/i.test(lower)) {
    return 'diseases';
  }
  if (/\b(soil|fertilizer|fertiliser|npk|urea|dap|potash|ph|compost|manure|organic carbon|nutrient)\b/i.test(lower)) {
    return 'soil';
  }
  if (/\b(irrigat|water|drip|sprinkler|moisture|canal|borewell)\b/i.test(lower)) {
    return 'irrigation';
  }
  if (/\b(scheme|subsidy|pm-kisan|pmkisan|pmfby|insurance|loan|kcc|yojana|grant|government)\b/i.test(lower)) {
    return 'schemes';
  }
  if (/\b(harvest|storage|store|dry|drying|warehouse|cold storage|post-harvest|spoilage)\b/i.test(lower)) {
    return 'harvest';
  }
  if (/\b(sow|sowing|spacing|variety|weed|cultivat|practice|mulch|planting)\b/i.test(lower)) {
    return 'practices';
  }

  // Delegate weather / mandi / calendar classification to existing classifier
  const classified = queryClassifier.classifyIntent(raw);
  if (classified === 'weather') return 'weather';
  if (classified === 'mandi') return 'market';
  if (classified === 'crop_calendar') return 'calendar';

  return 'practices';
}

function validateTopicInputs(topic, inputs = {}) {
  const missingFields = [];
  for (const field of topic.fields) {
    if (field.required) {
      const val = inputs[field.name];
      if (val === undefined || val === null || String(val).trim() === '') {
        missingFields.push(field.label || field.name);
      }
    }
  }
  return missingFields;
}

function normalizeLanguage(lang, fallback = 'en') {
  const code = String(lang || fallback || 'en').toLowerCase().trim();
  return VALID_LANG_CODES.has(code) ? code : 'en';
}

async function generateReport({
  topicId,
  inputs = {},
  query = '',
  userId = null,
  language = 'en',
  aiService = defaultAiService,
  supabaseClient = null,
}) {
  const resolvedTopicId = topicId || routeQueryToTopic(query);
  const topic = getTopicById(resolvedTopicId);

  if (!topic) {
    const err = new Error(`Unsupported agricultural topic "${resolvedTopicId}".`);
    err.statusCode = 400;
    throw err;
  }

  const targetLang = normalizeLanguage(language);
  const cleanInputs = { ...inputs };

  // Extract entities from one-shot query if fields were not explicitly passed
  if (query && typeof query === 'string') {
    const extractedCrop = queryClassifier.extractCommodity(query);
    const extractedLoc = queryClassifier.extractLocation(query);
    if (extractedCrop && !cleanInputs.crop && !cleanInputs.commodity) {
      cleanInputs.crop = extractedCrop;
      cleanInputs.commodity = extractedCrop;
    }
    if (extractedLoc.district && !cleanInputs.district) {
      cleanInputs.district = extractedLoc.district;
    }
    if (extractedLoc.state && !cleanInputs.state) {
      cleanInputs.state = extractedLoc.state;
    }
    if (topic.id === 'diseases' && !cleanInputs.symptoms) {
      cleanInputs.symptoms = query.trim();
    }
  }

  // Apply farmer profile defaults when available (only for missing fields)
  let farmerProfile = null;
  if (userId) {
    try {
      farmerProfile = await farmerContextService.getFarmerProfile(userId);
      if (farmerProfile) {
        if (!cleanInputs.district && farmerProfile.district) {
          cleanInputs.district = farmerProfile.district;
        }
        if (!cleanInputs.state && farmerProfile.state) {
          cleanInputs.state = farmerProfile.state;
        }
        if (!cleanInputs.crop && !cleanInputs.commodity && Array.isArray(farmerProfile.primaryCrops) && farmerProfile.primaryCrops.length > 0) {
          cleanInputs.crop = farmerProfile.primaryCrops[0];
          cleanInputs.commodity = farmerProfile.primaryCrops[0];
        }
        if (!cleanInputs.soilType && farmerProfile.soilType) {
          cleanInputs.soilType = farmerProfile.soilType;
        }
      }
    } catch (_e) {
      // Non-fatal: proceed with explicit inputs
    }
  }

  const missingFields = validateTopicInputs(topic, cleanInputs);
  if (missingFields.length > 0) {
    const err = new Error(`Please provide required information: ${missingFields.join(', ')}.`);
    err.statusCode = 400;
    err.missingFields = missingFields;
    throw err;
  }

  let reportBody;

  // ── Topic-Specific Data Retrieval ────────────────────────────────────────
  if (topic.id === 'weather') {
    const days = Number(cleanInputs.days) === 3 ? 3 : 7;
    const weather = await aiTools.getWeatherForecast({
      district: cleanInputs.district,
      state: cleanInputs.state,
      userId,
      days,
    });

    if (!weather.available) {
      reportBody = {
        title: 'Weather & Farm Alerts',
        summary: weather.message || 'Location is required to retrieve local weather forecasts.',
        sections: [],
        tables: [],
        cautions: [weather.error === 'LOCATION_REQUIRED' ? 'No farm location or district was provided.' : 'Live weather service is currently unavailable.'],
        assumptions: [],
        missingData: [weather.message || 'District or GPS coordinates required.'],
        sources: [{ name: 'Open-Meteo Weather API', url: 'https://open-meteo.com', status: 'unavailable' }],
      };
    } else {
      const dailyRows = (weather.daily || []).map((d) => ({
        date: d.date,
        condition: d.condition || 'N/A',
        tempRange: `${d.temperature_min ?? '--'}°C – ${d.temperature_max ?? '--'}°C`,
        rain: `${d.precipitation_sum ?? 0} mm (${d.precipitation_probability ?? 0}%)`,
      }));

      reportBody = {
        title: `Weather & Alerts: ${weather.location}`,
        summary: `Current conditions in ${weather.location}: ${weather.temperature ?? '--'}°C, ${weather.condition || 'N/A'}, Humidity ${weather.humidity ?? '--'}%, Wind ${weather.wind_speed ?? '--'} km/h.`,
        sections: [
          {
            heading: 'Field Weather Advisory',
            items: [
              weather.advisory || 'Conditions are within normal range for routine field operations.',
              `Forecast retrieved at: ${weather.fetched_at || new Date().toISOString()}`,
            ],
          },
        ],
        tables: [
          {
            title: `${days}-Day Weather Forecast`,
            columns: ['Date', 'Condition', 'Temp (Min–Max)', 'Rainfall'],
            rows: dailyRows.map((r) => [r.date, r.condition, r.tempRange, r.rain]),
          },
        ],
        cautions: [],
        assumptions: [`Location: ${weather.location} (${weather.location_source || 'resolved'})`],
        missingData: [],
        sources: [
          {
            name: 'Open-Meteo Weather API',
            url: 'https://open-meteo.com',
            attribution: weather.attribution || 'Weather data by Open-Meteo.com (CC BY 4.0)',
            fetchedAt: weather.fetched_at,
            status: 'live',
          },
        ],
      };
    }
  } else if (topic.id === 'market') {
    const mandi = await aiTools.getMandiPrices({
      commodity: cleanInputs.commodity || cleanInputs.crop,
      district: cleanInputs.district,
      state: cleanInputs.state,
      limit: 15,
      userId,
    });

    if (!mandi.available || !Array.isArray(mandi.records) || mandi.records.length === 0) {
      reportBody = {
        title: `Mandi Prices: ${cleanInputs.commodity || cleanInputs.crop || 'Selected Crop'}`,
        summary: mandi.message || 'Live mandi price records are currently unavailable for this selection.',
        sections: [],
        tables: [],
        cautions: [
          mandi.configured === false
            ? 'Live AGMARKNET / data.gov.in API key is not configured on this server.'
            : 'No matching mandi arrivals found for the requested commodity and location.',
        ],
        assumptions: [],
        missingData: [mandi.message || 'No live mandi records returned.'],
        sources: [
          {
            name: 'AGMARKNET / data.gov.in',
            url: 'https://agmarknet.gov.in',
            status: mandi.configured === false ? 'unavailable' : 'empty',
          },
        ],
      };
    } else {
      const rows = mandi.records.map((r) => [
        `${r.market} (${r.district}, ${r.state})`,
        r.variety || 'Standard',
        r.min_price !== null ? `₹${r.min_price}` : '--',
        r.modal_price !== null ? `₹${r.modal_price}` : '--',
        r.max_price !== null ? `₹${r.max_price}` : '--',
        r.arrival_date || '--',
      ]);

      reportBody = {
        title: `Mandi & Market Prices: ${mandi.commodity}`,
        summary: `Showing ${mandi.records.length} reported mandi price record(s) for ${mandi.commodity}${mandi.state ? ` in ${mandi.state}` : ''} (₹ per quintal).`,
        sections: [
          {
            heading: 'Market Comparison Notes',
            items: [
              'Modal price reflects the most common traded rate in the mandi on the reporting date.',
              'Always verify transport costs and grading deductions with the local APMC mandi before dispatch.',
            ],
          },
        ],
        tables: [
          {
            title: 'AGMARKNET Mandi Price Table (₹ / Quintal)',
            columns: ['Market', 'Variety', 'Min', 'Modal', 'Max', 'Reported Date'],
            rows,
          },
        ],
        cautions: [],
        assumptions: [`Commodity: ${mandi.commodity}`],
        missingData: [],
        sources: [
          {
            name: 'AGMARKNET / data.gov.in',
            url: 'https://data.gov.in',
            fetchedAt: mandi.fetched_at,
            status: 'live',
          },
        ],
      };
    }
  } else if (topic.id === 'calendar') {
    const calendar = await aiTools.getCropCalendar(userId);
    const upcoming = await aiTools.getUpcomingFarmActivities(userId, 14);
    const cropLabel = cleanInputs.crop || (calendar.plans?.[0]?.cropType) || 'Your Crop';
    const seasonLabel = cleanInputs.season || farmerContextService.getCurrentSeason();

    const sections = [];
    if (calendar.hasPlans && Array.isArray(calendar.plans)) {
      sections.push({
        heading: 'Your Saved Crop Plans',
        items: calendar.plans.map(
          (p) => `${p.cropType} — Stage: ${p.stage}${p.sowDate ? `, Sown: ${p.sowDate}` : ''}${p.expectedHarvestDate ? `, Expected Harvest: ${p.expectedHarvestDate}` : ''} (${p.pendingTasks} pending tasks)`
        ),
      });
    } else {
      sections.push({
        heading: 'Saved Crop Calendar Status',
        items: [
          `No active crop plan is saved in your Crop Calendar yet. Create one under Crop Calendar to track exact sowing and task dates for ${cropLabel}.`,
        ],
      });
    }

    if (upcoming.activities && upcoming.activities.length > 0) {
      sections.push({
        heading: 'Upcoming Tasks (Next 14 Days)',
        items: upcoming.activities.map((a) => `${a.crop}: ${a.title}${a.dueDate ? ` (Due: ${a.dueDate})` : ''}`),
      });
    }

    sections.push({
      heading: `General Seasonal Reference (${seasonLabel})`,
      items: [
        'Kharif crops (June–October): align sowing with reliable monsoon onset and ensure field drainage.',
        'Rabi crops (October–March): conserve residual soil moisture and plan timely basal nutrient application.',
        'Zaid crops (March–June): prioritize short-duration varieties and early-morning irrigation.',
      ],
    });

    reportBody = {
      title: `Crop Planning & Calendar: ${cropLabel}`,
      summary: calendar.hasPlans
        ? `Summary of your ${calendar.plans.length} saved crop plan(s) and seasonal guidance for ${seasonLabel}.`
        : `General seasonal guidance for ${cropLabel} (${seasonLabel}). No personal crop plan is saved yet.`,
      sections,
      tables: [],
      cautions: ['General seasonal notes are reference guidance; exact sowing windows depend on local variety and rainfall.'],
      assumptions: [`Season: ${seasonLabel}`, `Crop: ${cropLabel}`],
      missingData: calendar.hasPlans ? [] : ['No saved crop plans found in your account.'],
      sources: [
        { name: 'FarmSphere Crop Calendar (Your Saved Plans)', status: calendar.hasPlans ? 'live' : 'empty' },
        { ...agriReference.OFFICIAL_SOURCES.icar, status: 'reference', note: 'Indian cropping season calendar' },
      ],
    };
  } else if (topic.id === 'schemes') {
    const schemesData = await schemesService.getAllSchemes(
      targetLang,
      cleanInputs.state || null,
      cleanInputs.crop || null,
      supabaseClient
    );

    const sections = [];
    if (schemesData.schemes.length > 0) {
      sections.push({
        heading: 'Active Database Schemes',
        items: schemesData.schemes.map(
          (s) => `${s.title}${s.benefit_amount ? ` — Benefit: ${s.benefit_amount}` : ''}${s.deadline ? ` (Deadline: ${s.deadline})` : ''}${s.scheme_url ? ` | Official link: ${s.scheme_url}` : ''}`
        ),
      });
    } else {
      sections.push({
        heading: 'Official Government Portals Directory',
        items: schemesData.officialPortals.map(
          (p) => `${p.title}: ${p.description} Official URL: ${p.scheme_url}`
        ),
      });
    }

    reportBody = {
      title: `Government Schemes & Subsidies${cleanInputs.state ? `: ${cleanInputs.state}` : ''}`,
      summary:
        schemesData.schemes.length > 0
          ? `Found ${schemesData.schemes.length} active government scheme record(s) matching your criteria.`
          : 'No state-specific scheme records are currently populated in the database; showing verified central government portals for direct verification.',
      sections,
      tables: [],
      cautions: [schemesData.disclaimer],
      assumptions: [
        cleanInputs.state ? `State filter: ${cleanInputs.state}` : 'All-India central portals',
      ],
      missingData: schemesData.schemes.length === 0 ? ['No active rows in government_schemes table for this filter.'] : [],
      sources: [
        { name: 'Ministry of Agriculture & Farmers Welfare', url: 'https://agricoop.gov.in', status: 'reference' },
        { name: 'PM-KISAN Portal', url: 'https://pmkisan.gov.in', status: 'reference' },
        { name: 'PMFBY Portal', url: 'https://pmfby.gov.in', status: 'reference' },
      ],
    };
  } else if (topic.id === 'diseases') {
    reportBody = agriReference.getDiseaseGuidance(cleanInputs);
  } else if (topic.id === 'soil') {
    reportBody = agriReference.getSoilGuidance(cleanInputs);
  } else if (topic.id === 'irrigation') {
    let weatherData = null;
    if (cleanInputs.district || userId) {
      try {
        weatherData = await aiTools.getWeatherForecast({
          district: cleanInputs.district,
          state: cleanInputs.state,
          userId,
          days: 3,
        });
      } catch (_e) {
        weatherData = null;
      }
    }
    reportBody = agriReference.getIrrigationGuidance({ ...cleanInputs, weatherData });
  } else if (topic.id === 'practices') {
    reportBody = agriReference.getPracticesGuidance(cleanInputs);
  } else if (topic.id === 'harvest') {
    reportBody = agriReference.getHarvestGuidance(cleanInputs);
  }

  // ── Optional Behind-the-Scenes AI Language / Plain-Summary Layer ─────────
  let aiSummary = null;
  let aiEnhanced = false;
  if (aiService && aiService.isAvailable() && aiService.liveAiEnabled) {
    try {
      const evidenceText = JSON.stringify({
        title: reportBody.title,
        summary: reportBody.summary,
        sections: reportBody.sections,
        cautions: reportBody.cautions,
      });
      const aiResult = await aiService.chat({
        message: `Summarize the following verified agricultural report in simple, farmer-friendly language (${targetLang}). Do NOT add any facts, dosages, or prices not present in this evidence: ${evidenceText}`,
        language: targetLang,
        farmerProfile,
        userId,
      });
      if (aiResult && aiResult.reply) {
        aiSummary = aiResult.reply;
        aiEnhanced = true;
      }
    } catch (_err) {
      // Deterministic fallback remains intact
      aiEnhanced = false;
    }
  }

  const report = {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    topicId: topic.id,
    topicTitle: topic.title,
    language: targetLang,
    inputs: cleanInputs,
    query: query ? String(query).trim() : null,
    aiEnhanced,
    aiSummary,
    generatedAt: new Date().toISOString(),
    ...reportBody,
  };

  await saveReportToHistory(userId, report, supabaseClient);
  return report;
}

async function saveReportToHistory(userId, report, supabaseClient = null) {
  if (!userId) return;

  // Store in memory map for fast isolated access & fallback
  const existing = memoryReportHistory.get(userId) || [];
  memoryReportHistory.set(userId, [report, ...existing].slice(0, 20));

  if (!supabaseClient) return;
  try {
    const entry = {
      id: report.id,
      kind: 'hub_report',
      topicId: report.topicId,
      title: report.title,
      summary: report.summary,
      language: report.language,
      generatedAt: report.generatedAt,
      report,
    };

    const { data: conv } = await supabaseClient
      .from('ai_conversations')
      .select('id, messages')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (conv && Array.isArray(conv.messages)) {
      const updated = [...conv.messages, entry].slice(-30);
      await supabaseClient
        .from('ai_conversations')
        .update({ messages: updated, updated_at: report.generatedAt })
        .eq('id', conv.id)
        .eq('user_id', userId);
    } else {
      await supabaseClient.from('ai_conversations').insert({
        user_id: userId,
        messages: [entry],
        language: report.language,
        updated_at: report.generatedAt,
      });
    }
  } catch (_err) {
    // Non-fatal: memory history still works
  }
}

async function getReportHistory(userId, supabaseClient = null) {
  if (!userId) return [];

  if (supabaseClient) {
    try {
      const { data: conv, error } = await supabaseClient
        .from('ai_conversations')
        .select('messages')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && conv && Array.isArray(conv.messages)) {
        const dbReports = conv.messages
          .filter((m) => m && m.kind === 'hub_report' && m.report)
          .map((m) => m.report)
          .reverse();
        if (dbReports.length > 0) {
          return dbReports;
        }
      }
    } catch (_err) {
      // Fall back to memory store
    }
  }

  return memoryReportHistory.get(userId) || [];
}

module.exports = {
  HUB_TOPICS,
  SUPPORTED_LANGUAGES,
  routeQueryToTopic,
  generateReport,
  getReportHistory,
};
