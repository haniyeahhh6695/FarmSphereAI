/**
 * FarmSphere AI — Query Understanding & Context Selection Service
 *
 * Analyzes the farmer's natural-language query to:
 * 1. Identify query intent (weather, mandi, crop calendar, crop advisory, general).
 * 2. Extract agricultural entities (crop/commodity, district/state).
 * 3. Select and execute ONLY the relevant data tools.
 * 4. Generate helpful follow-up questions when required context is missing.
 * 5. Provide verified data grounding and attribution metadata.
 */

const aiTools = require('./ai-tools.service');
const mandiService = require('../mandi.service');

// Commodity alias mapping to normalize vernacular and common names
const COMMODITY_ALIASES = {
  tomato: 'Tomato',
  tamatar: 'Tomato',
  onion: 'Onion',
  pyaz: 'Onion',
  kanda: 'Onion',
  potato: 'Potato',
  aloo: 'Potato',
  wheat: 'Wheat',
  gehun: 'Wheat',
  rice: 'Rice',
  paddy: 'Paddy(Dhan)',
  dhan: 'Paddy(Dhan)',
  chawal: 'Rice',
  arecanut: 'Arecanut(Betelnut/Supari)',
  supari: 'Arecanut(Betelnut/Supari)',
  betelnut: 'Arecanut(Betelnut/Supari)',
  cotton: 'Cotton',
  kapas: 'Cotton',
  soyabean: 'Soyabean',
  soybean: 'Soyabean',
  maize: 'Maize',
  corn: 'Maize',
  makka: 'Maize',
  chilli: 'Green Chilli',
  mirch: 'Green Chilli',
  mirchi: 'Green Chilli',
  turmeric: 'Turmeric',
  haldi: 'Turmeric',
  garlic: 'Garlic',
  lehsun: 'Garlic',
  ginger: 'Ginger(Green)',
  adrak: 'Ginger(Green)',
  banana: 'Banana',
  kela: 'Banana',
  pomegranate: 'Pomegranate',
  anar: 'Pomegranate',
  sugarcane: 'Sugarcane',
  ganna: 'Sugarcane',
  gram: 'Gram(Chana)',
  chana: 'Gram(Chana)',
  groundnut: 'Groundnut',
  moongphali: 'Groundnut',
  mustard: 'Mustard',
  sarson: 'Mustard',
};

/**
 * Extract crop or commodity name from message text.
 */
function extractCommodity(text) {
  if (!text) return null;
  const lower = text.toLowerCase();

  // Check aliases first (specific multi-word or transliterated names)
  for (const [alias, standard] of Object.entries(COMMODITY_ALIASES)) {
    const regex = new RegExp(`\\b${alias}\\b`, 'i');
    if (regex.test(lower)) {
      return standard;
    }
  }

  // Check standard commodities list
  for (const comm of mandiService.STANDARD_COMMODITIES) {
    const cleanComm = comm.split('(')[0].trim().toLowerCase();
    const regex = new RegExp(`\\b${cleanComm}\\b`, 'i');
    if (regex.test(lower)) {
      return comm;
    }
  }

  return null;
}

/**
 * Extract district or state name mentioned in message text.
 */
function extractLocation(text) {
  if (!text) return { district: null, state: null };
  const lower = text.toLowerCase();

  let foundDistrict = null;
  let foundState = null;

  // Check known states
  for (const st of mandiService.INDIAN_STATES) {
    const regex = new RegExp(`\\b${st.toLowerCase()}\\b`, 'i');
    if (regex.test(lower)) {
      foundState = st;
      break;
    }
  }

  // Check state districts mapping
  for (const [st, districts] of Object.entries(mandiService.STATE_DISTRICTS)) {
    for (const d of districts) {
      // Disambiguation: "Mandi" is a district in Himachal Pradesh, but also means "market" in Hindi/Indian agriculture.
      // Do not treat common phrases like "mandi price", "mandi bhav", "mandi rates", "local mandi" as the district Mandi
      // unless specifically referring to "Mandi district" or Himachal Pradesh.
      if (d.toLowerCase() === 'mandi') {
        const isMandiDistrict =
          lower.includes('mandi district') ||
          lower.includes('district of mandi') ||
          lower.includes('himachal') ||
          (foundState && foundState.toLowerCase().includes('himachal'));
        if (!isMandiDistrict) {
          continue;
        }
      }

      const regex = new RegExp(`\\b${d.toLowerCase()}\\b`, 'i');
      if (regex.test(lower)) {
        foundDistrict = d;
        if (!foundState) foundState = st;
        break;
      }
    }
    if (foundDistrict) break;
  }

  return { district: foundDistrict, state: foundState };
}

/**
 * Classify intent of user query.
 */
function classifyIntent(text) {
  const lower = (text || '').toLowerCase();

  const isWeather =
    lower.includes('rain') ||
    lower.includes('weather') ||
    lower.includes('forecast') ||
    lower.includes('monsoon') ||
    lower.includes('temperature') ||
    lower.includes('humidity') ||
    lower.includes('wind') ||
    lower.includes('spray') ||
    lower.includes('shower') ||
    lower.includes('cloud') ||
    lower.includes('thunderstorm') ||
    lower.includes('will it rain');

  const isMandi =
    lower.includes('price') ||
    lower.includes('rate') ||
    lower.includes('bhav') ||
    lower.includes('mandi') ||
    lower.includes('market') ||
    lower.includes('sell') ||
    lower.includes('cost') ||
    lower.includes('quintal') ||
    lower.includes('msp') ||
    lower.includes('apmc');

  const isCalendar =
    lower.includes('harvest') ||
    lower.includes('when should i harvest') ||
    lower.includes('sow') ||
    lower.includes('sowing') ||
    lower.includes('plant') ||
    lower.includes('stage') ||
    lower.includes('calendar') ||
    lower.includes('schedule') ||
    lower.includes('task') ||
    lower.includes('activity') ||
    lower.includes('activities') ||
    lower.includes('when to');

  const isAdvisory =
    lower.includes('fertilizer') ||
    lower.includes('urea') ||
    lower.includes('dap') ||
    lower.includes('npk') ||
    lower.includes('pest') ||
    lower.includes('disease') ||
    lower.includes('leaf curl') ||
    lower.includes('yellow') ||
    lower.includes('blight') ||
    lower.includes('fungus') ||
    lower.includes('what should i do for my') ||
    lower.includes('symptom');

  if (isWeather && !isMandi && !isCalendar) return 'weather';
  if (isMandi && !isWeather && !isCalendar) return 'mandi';
  if (isCalendar && !isMandi) return 'crop_calendar';
  if (isAdvisory) return 'crop_advisory';
  if (isWeather) return 'weather';
  if (isMandi) return 'mandi';

  return 'general';
}

/**
 * Main query understanding & context selection orchestrator.
 *
 * @param {object} params
 * @param {string} params.message - Farmer's input text
 * @param {string} params.userId - Authenticated user UUID
 * @param {number} [params.lat] - Optional current device GPS latitude
 * @param {number} [params.lon] - Optional current device GPS longitude
 * @returns {Promise<object>} Structured ground truth context and metadata
 */
async function analyzeAndFetchContext({ message, userId, lat, lon }) {
  const intent = classifyIntent(message);
  const detectedCommodity = extractCommodity(message);
  const detectedLoc = extractLocation(message);

  const groundingData = {};
  const sources = [];
  const followUps = [];
  let followUpNeeded = null;

  // Retrieve basic farmer profile for personalized address and location fallback
  const farmerProfile = await aiTools.getFarmerProfile(userId);
  if (farmerProfile.name || farmerProfile.district) {
    groundingData.farmer = {
      name: farmerProfile.name,
      location: farmerProfile.district ? `${farmerProfile.district}${farmerProfile.state ? ', ' + farmerProfile.state : ''}` : null,
      crops: farmerProfile.primaryCrops,
      landSize: farmerProfile.landSize,
      soilType: farmerProfile.soilType,
    };
    sources.push({
      name: 'Farmer Profile (Supabase)',
      type: 'farmer_data',
      timestamp: new Date().toISOString(),
    });
  }

  // 1. WEATHER INTENT
  if (intent === 'weather') {
    const weather = await aiTools.getWeatherForecast({
      lat,
      lon,
      district: detectedLoc.district,
      state: detectedLoc.state,
      userId,
      days: 7,
    });

    if (weather.available) {
      groundingData.weather = {
        location: weather.location,
        temperature: weather.current.temperature,
        condition: weather.current.condition,
        condition_icon: weather.current.condition_icon,
        humidity: weather.current.humidity,
        precipitation: weather.current.precipitation,
        wind_speed: weather.current.wind_speed,
        advisory: weather.advisory,
        daily: weather.daily,
        fetched_at: weather.fetched_at,
        attribution: weather.attribution,
      };
      sources.push({
        name: weather.source,
        type: 'weather',
        timestamp: weather.fetched_at,
        location: weather.location,
      });
      followUps.push(
        'What precautions should I take for spraying?',
        'Show 7-day rainfall outlook'
      );
    } else {
      groundingData.weather = {
        available: false,
        reason: weather.reason,
        message: weather.message,
      };
      followUpNeeded = 'Could you please specify your farm district or enable device GPS to check live weather?';
    }

  // 2. MANDI INTENT
  } else if (intent === 'mandi') {
    const commodity = detectedCommodity || (farmerProfile.primaryCrops.length === 1 ? farmerProfile.primaryCrops[0] : null);

    if (!commodity) {
      followUpNeeded = 'Which crop or commodity would you like to check mandi rates for (e.g., Tomato, Onion, Wheat, or Arecanut)?';
      groundingData.mandi = {
        available: false,
        reason: 'COMMODITY_REQUIRED',
        message: 'No commodity specified.',
      };
    } else {
      const mandiRes = await aiTools.getMandiPrices({
        commodity,
        district: detectedLoc.district,
        state: detectedLoc.state,
        userId,
        limit: 5,
      });

      groundingData.mandi = {
        configured: mandiRes.configured,
        available: mandiRes.available,
        commodity: mandiRes.commodity || commodity,
        district: mandiRes.district,
        state: mandiRes.state,
        total: mandiRes.total,
        records: mandiRes.records,
        message: mandiRes.message,
        fetched_at: mandiRes.fetched_at,
      };

      if (mandiRes.available) {
        sources.push({
          name: mandiRes.source,
          type: 'mandi',
          timestamp: mandiRes.fetched_at,
          date: mandiRes.records?.[0]?.arrival_date,
        });
        followUps.push(
          `Compare ${commodity} prices across nearby mandis`,
          `What are the quality specifications for ${commodity}?`
        );
      }
    }

  // 3. CROP CALENDAR INTENT
  } else if (intent === 'crop_calendar') {
    const calendar = await aiTools.getCropCalendar(userId);
    const activities = await aiTools.getUpcomingFarmActivities(userId, 14);

    groundingData.calendar = {
      hasPlans: calendar.hasPlans,
      plans: calendar.plans,
      upcomingActivities: activities.activities,
      message: calendar.message,
    };

    if (calendar.hasPlans) {
      sources.push({
        name: 'Crop Calendar (Supabase)',
        type: 'calendar',
        timestamp: new Date().toISOString(),
      });
      followUps.push(
        'What field tasks are due this week?',
        'How to prepare for harvest?'
      );
    } else {
      followUpNeeded = 'You do not have any crop plans saved yet. Would you like to create a crop plan for your farm?';
    }

  // 4. CROP ADVISORY INTENT (Combines crop details + local weather)
  } else if (intent === 'crop_advisory') {
    const calendar = await aiTools.getCropCalendar(userId);
    const weather = await aiTools.getCurrentWeather({
      lat,
      lon,
      district: detectedLoc.district,
      state: detectedLoc.state,
      userId,
    });

    groundingData.advisoryContext = {
      targetCrop: detectedCommodity || farmerProfile.primaryCrops[0] || null,
      soilType: farmerProfile.soilType,
      location: farmerProfile.district ? `${farmerProfile.district}, ${farmerProfile.state}` : null,
      cropPlans: calendar.plans,
      weather: weather.available ? weather.current : null,
      weatherAdvisory: weather.available ? weather.current.advisory : null,
    };

    if (weather.available) {
      groundingData.weather = {
        location: weather.location,
        temperature: weather.current.temperature,
        humidity: weather.current.humidity,
        wind_speed: weather.current.wind_speed,
        condition: weather.current.condition,
        advisory: weather.current.advisory,
      };
      sources.push({
        name: weather.source,
        type: 'weather',
        timestamp: weather.fetched_at,
        location: weather.location,
      });
    }

    if (calendar.hasPlans) {
      sources.push({
        name: 'Farmer Crop Plans (Supabase)',
        type: 'calendar',
        timestamp: new Date().toISOString(),
      });
    }

    followUps.push(
      'What are organic pest management methods?',
      'Check local weather advisory'
    );
  }

  return {
    intent,
    detectedEntities: {
      commodity: detectedCommodity,
      location: detectedLoc,
    },
    groundingData,
    sources,
    followUps,
    followUpNeeded,
  };
}

module.exports = {
  extractCommodity,
  extractLocation,
  classifyIntent,
  analyzeAndFetchContext,
  COMMODITY_ALIASES,
};
