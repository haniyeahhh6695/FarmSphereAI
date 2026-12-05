/**
 * FarmSphere AI — Provider-Independent Agricultural AI Tools
 *
 * Implements standard, reusable internal tool contracts:
 * - getFarmerProfile(userId)
 * - getFarmContext(userId)
 * - getCurrentWeather({ lat, lon, district, state, userId })
 * - getWeatherForecast({ lat, lon, district, state, userId, days })
 * - getMandiPrices({ commodity, state, district, market, limit, userId })
 * - getNearbyMarkets({ district, state, commodity, userId })
 * - getCropCalendar(userId)
 * - getUpcomingFarmActivities(userId, daysAhead)
 *
 * Designed to be called directly in mock mode, heuristics, or by future eligible
 * LLM providers (Gemini, Claude, OpenAI) via function calling / tool use.
 */

const { createClient } = require('@supabase/supabase-js');
const farmerContextService = require('../farmer-context.service');
const weatherService = require('../weather.service');
const mandiService = require('../mandi.service');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * 1. getFarmerProfile(userId)
 * Retrieves authenticated farmer's verified profile from Supabase.
 */
async function getFarmerProfile(userId) {
  return farmerContextService.getFarmerProfile(userId);
}

/**
 * 2. getFarmContext(userId)
 * Assembles comprehensive farmer context (profile, crops, soil, health, alerts).
 */
async function getFarmContext(userId) {
  return farmerContextService.getFarmContext(userId);
}

/**
 * Resolve location parameters with strict priority:
 * 1. Explicit GPS coordinates (lat, lon)
 * 2. Farmer's saved farm location (district, state) from Supabase profile
 * 3. Explicit district / state provided in arguments
 * 4. Error if unresolvable (never silently assume Pune or another city)
 */
async function resolveLocation({ lat, lon, district, state, userId }) {
  // Priority 1: Explicit coordinates
  if (lat !== undefined && lon !== undefined && lat !== null && lon !== null && lat !== '' && lon !== '') {
    const parsedLat = Number(lat);
    const parsedLon = Number(lon);
    if (!isNaN(parsedLat) && !isNaN(parsedLon)) {
      return {
        lat: parsedLat,
        lon: parsedLon,
        district: district || null,
        state: state || null,
        source: 'gps_coordinates',
      };
    }
  }

  // Priority 2: Explicit district/state requested in query/params
  if (district && district.trim()) {
    const resolvedState = state ? state.trim() : (mandiService.findStateForDistrict(district.trim()) || null);
    return {
      lat: null,
      lon: null,
      district: district.trim(),
      state: resolvedState,
      source: 'query_parameter',
    };
  }

  // Priority 3: Farmer's profile saved location
  if (userId) {
    const profile = await farmerContextService.getFarmerProfile(userId);
    if (profile.district || profile.state) {
      return {
        lat: null,
        lon: null,
        district: profile.district,
        state: profile.state,
        source: 'farmer_profile',
      };
    }
  }

  // Priority 4: Missing location
  return null;
}

/**
 * 3. getCurrentWeather({ lat, lon, district, state, userId })
 * Live micro-climate observations from Open-Meteo.
 */
async function getCurrentWeather(params = {}) {
  const loc = await resolveLocation(params);
  if (!loc) {
    return {
      available: false,
      reason: 'LOCATION_REQUIRED',
      message: 'Location is required to check weather. Please share your farm district or enable GPS.',
    };
  }

  try {
    const weather = await weatherService.getWeather({
      lat: loc.lat,
      lon: loc.lon,
      district: loc.district,
      state: loc.state,
    });

    return {
      available: true,
      location: `${weather.district}${weather.state ? ', ' + weather.state : ''}`,
      district: weather.district,
      state: weather.state,
      latitude: weather.latitude,
      longitude: weather.longitude,
      locationSource: loc.source,
      current: {
        temperature: weather.current.temperature,
        apparent_temperature: weather.current.apparent_temperature,
        humidity: weather.current.humidity,
        precipitation: weather.current.precipitation,
        wind_speed: weather.current.wind_speed,
        wind_direction: weather.current.wind_direction,
        condition: weather.current.condition,
        condition_icon: weather.current.condition_icon,
        advisory: weather.current.advisory,
      },
      source: weather.source || 'Open-Meteo',
      attribution: weather.attribution || 'Weather data by Open-Meteo.com (CC BY 4.0)',
      fetched_at: weather.fetched_at,
      cached: !!weather.cached,
    };
  } catch (err) {
    return {
      available: false,
      reason: err.code || 'WEATHER_ERROR',
      message: err.message || 'Unable to retrieve live weather data.',
    };
  }
}

/**
 * 4. getWeatherForecast({ lat, lon, district, state, userId, days })
 * 7-day daily forecast and 24-hour hourly forecast from Open-Meteo.
 */
async function getWeatherForecast(params = {}) {
  const loc = await resolveLocation(params);
  if (!loc) {
    return {
      available: false,
      reason: 'LOCATION_REQUIRED',
      message: 'Location is required to retrieve weather forecast. Please share your farm district or enable GPS.',
    };
  }

  try {
    const forecast = await weatherService.getForecast({
      lat: loc.lat,
      lon: loc.lon,
      district: loc.district,
      state: loc.state,
    });

    const daysCount = params.days && params.days > 0 && params.days <= 7 ? params.days : 7;
    const dailyItems = Array.isArray(forecast.daily) ? forecast.daily.slice(0, daysCount) : [];

    return {
      available: true,
      location: `${forecast.district}${forecast.state ? ', ' + forecast.state : ''}`,
      district: forecast.district,
      state: forecast.state,
      latitude: forecast.latitude,
      longitude: forecast.longitude,
      locationSource: loc.source,
      current: forecast.current,
      daily: dailyItems,
      hourly: Array.isArray(forecast.hourly) ? forecast.hourly.slice(0, 24) : [],
      advisory: forecast.current?.advisory || null,
      source: forecast.source || 'Open-Meteo',
      attribution: forecast.attribution || 'Weather data by Open-Meteo.com (CC BY 4.0)',
      fetched_at: forecast.fetched_at,
      cached: !!forecast.cached,
    };
  } catch (err) {
    return {
      available: false,
      reason: err.code || 'FORECAST_ERROR',
      message: err.message || 'Unable to retrieve weather forecast.',
    };
  }
}

/**
 * 5. getMandiPrices({ commodity, state, district, market, limit, userId })
 * Live daily agricultural wholesale commodity prices via AGMARKNET.
 */
async function getMandiPrices(params = {}) {
  let { commodity, state, district, market, limit = 10, userId } = params;

  // If district was explicitly provided, auto-resolve state if missing
  if (district && !state) {
    state = mandiService.findStateForDistrict(district) || state;
  }

  // Only if NO location was specified at all in query, fall back to farmer's saved profile
  if (!district && !state && userId) {
    const profile = await farmerContextService.getFarmerProfile(userId);
    if (profile.district) district = profile.district;
    if (profile.state) state = profile.state;
  }

  // If commodity omitted, try to see if farmer has a single recorded crop
  if (!commodity && userId) {
    const profile = await farmerContextService.getFarmerProfile(userId);
    if (profile.primaryCrops && profile.primaryCrops.length === 1) {
      commodity = profile.primaryCrops[0];
    }
  }

  if (!commodity || !commodity.trim()) {
    return {
      configured: true,
      available: false,
      reason: 'COMMODITY_REQUIRED',
      message: 'Please specify which commodity or crop you want mandi rates for (e.g. Tomato, Onion, Wheat, Arecanut).',
      records: [],
    };
  }

  try {
    const result = await mandiService.getMandiPrices({
      commodity: commodity.trim(),
      state: state ? state.trim() : undefined,
      district: district ? district.trim() : undefined,
      market: market ? market.trim() : undefined,
      limit,
    });

    return {
      configured: true,
      available: true,
      commodity: commodity.trim(),
      state: state || null,
      district: district || null,
      total: result.total || 0,
      count: result.count || 0,
      records: result.records || [],
      source: result.source || 'data.gov.in / AGMARKNET',
      attribution: result.attribution || 'Data source: Open Government Data (OGD) Platform India / AGMARKNET',
      resource_id: result.resource_id,
      fetched_at: result.fetched_at,
      cached: !!result.cached,
    };
  } catch (err) {
    if (err.code === 'API_KEY_MISSING' || err.statusCode === 503) {
      return {
        configured: false,
        available: false,
        reason: 'API_KEY_MISSING',
        message: 'Government Mandi API key (DATA_GOV_IN_API_KEY) is not configured in backend environment.',
        portal_url: 'https://data.gov.in',
        records: [],
      };
    }

    return {
      configured: true,
      available: false,
      reason: 'MANDI_API_ERROR',
      message: `Unable to retrieve live mandi prices from data.gov.in: ${err.message}`,
      records: [],
    };
  }
}

/**
 * 6. getNearbyMarkets({ district, state, commodity, userId })
 * Market price comparison across APMC mandis in a district/state.
 */
async function getNearbyMarkets(params = {}) {
  let { district, state, commodity, userId } = params;

  if ((!district || !state) && userId) {
    const profile = await farmerContextService.getFarmerProfile(userId);
    if (!district && profile.district) district = profile.district;
    if (!state && profile.state) state = profile.state;
  }

  if (!district && !state) {
    return {
      available: false,
      reason: 'LOCATION_REQUIRED',
      message: 'A district or state is required to compare nearby mandi markets.',
      markets: [],
    };
  }

  const mandiRes = await getMandiPrices({
    commodity,
    district,
    state,
    limit: 20,
    userId,
  });

  if (!mandiRes.available) {
    return mandiRes;
  }

  const records = mandiRes.records || [];
  const marketMap = new Map();

  for (const r of records) {
    const key = r.market;
    if (!marketMap.has(key)) {
      marketMap.set(key, {
        market: r.market,
        district: r.district,
        state: r.state,
        commodities: [],
        latestArrival: r.arrival_date,
      });
    }
    marketMap.get(key).commodities.push({
      commodity: r.commodity,
      variety: r.variety,
      modal_price: r.modal_price,
      min_price: r.min_price,
      max_price: r.max_price,
      unit_symbol: r.unit_symbol,
      arrival_date: r.arrival_date,
    });
  }

  return {
    available: true,
    district: district || null,
    state: state || null,
    commodity: commodity || 'all',
    marketCount: marketMap.size,
    markets: Array.from(marketMap.values()),
    source: mandiRes.source,
    attribution: mandiRes.attribution,
    fetched_at: mandiRes.fetched_at,
  };
}

/**
 * 7. getCropCalendar(userId)
 * Retrieves actual stored crop plans and calendar schedules for the farmer from Supabase.
 */
async function getCropCalendar(userId) {
  if (!userId) {
    return {
      hasPlans: false,
      plans: [],
      message: 'User authentication required to retrieve crop calendar.',
    };
  }

  try {
    const { data: plans, error } = await supabase
      .from('farmer_crop_plans')
      .select('id, crop_type, sow_date, expected_harvest_date, tasks, created_at')
      .eq('farmer_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      return {
        hasPlans: false,
        plans: [],
        error: error.message,
        message: 'No crop plans configured for this farm: ' + error.message,
      };
    }

    if (!plans || plans.length === 0) {
      return {
        hasPlans: false,
        plans: [],
        message: 'No crop plans configured for this farm. Add your crops in the Crop Calendar to track tasks and harvest milestones.',
      };
    }

    const today = new Date();
    const enrichedPlans = plans.map(p => {
      let stage = 'Active Cultivation';
      let daysElapsed = null;

      if (p.sow_date) {
        const sow = new Date(p.sow_date);
        daysElapsed = Math.floor((today.getTime() - sow.getTime()) / (1000 * 60 * 60 * 24));
        if (daysElapsed < 0) {
          stage = 'Pre-Sowing / Planned';
        } else if (daysElapsed < 25) {
          stage = 'Seedling / Early Vegetative';
        } else if (daysElapsed < 60) {
          stage = 'Vegetative Growth & Flowering';
        } else if (daysElapsed < 90) {
          stage = 'Fruit Formation / Maturation';
        } else {
          stage = 'Harvesting Period';
        }
      }

      const tasks = Array.isArray(p.tasks) ? p.tasks : [];
      const completedCount = tasks.filter(t => t.completed || t.status === 'completed').length;

      return {
        id: p.id,
        cropType: p.crop_type,
        sowDate: p.sow_date,
        expectedHarvestDate: p.expected_harvest_date,
        stage,
        daysElapsed,
        totalTasks: tasks.length,
        completedTasks: completedCount,
        pendingTasks: tasks.length - completedCount,
        tasks,
      };
    });

    return {
      hasPlans: true,
      totalPlans: enrichedPlans.length,
      plans: enrichedPlans,
    };
  } catch (err) {
    console.error('[GET_CROP_CALENDAR_ERROR]', err.message);
    return {
      hasPlans: false,
      plans: [],
      error: err.message,
      message: 'No crop plans configured for this farm: ' + err.message,
    };
  }
}

/**
 * 8. getUpcomingFarmActivities(userId, daysAhead)
 * Retrieves scheduled, pending agricultural tasks due in the upcoming window.
 */
async function getUpcomingFarmActivities(userId, daysAhead = 14) {
  const calendar = await getCropCalendar(userId);
  if (!calendar.hasPlans) {
    return {
      hasActivities: false,
      count: 0,
      activities: [],
      message: calendar.message || 'No scheduled activities found.',
    };
  }

  const activities = [];
  for (const plan of calendar.plans) {
    for (const t of plan.tasks) {
      const isDone = t.completed || t.status === 'completed';
      if (!isDone) {
        activities.push({
          crop: plan.cropType,
          planId: plan.id,
          stage: plan.stage,
          taskId: t.id || t.title,
          title: t.title,
          description: t.description || '',
          category: t.category || t.type || 'general',
          dueDate: t.dueDate || t.due_date || 'Upcoming',
          status: 'pending',
        });
      }
    }
  }

  return {
    hasActivities: activities.length > 0,
    count: activities.length,
    daysAhead,
    activities,
  };
}

/**
 * Reusable tool schemas for LLM tool/function calling registration.
 */
const TOOL_DEFINITIONS = [
  {
    name: 'getFarmerProfile',
    description: "Retrieve the authenticated farmer's verified profile details (name, location, land size, crops, soil).",
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'getFarmContext',
    description: 'Retrieve full agricultural context including profile, crops, soil, health scores, and alerts.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'getCurrentWeather',
    description: 'Retrieve live micro-climate observations (temperature, precipitation, wind, humidity, advisory) from Open-Meteo.',
    parameters: {
      type: 'object',
      properties: {
        district: { type: 'string', description: 'District name' },
        state: { type: 'string', description: 'State name' },
        lat: { type: 'number', description: 'Latitude' },
        lon: { type: 'number', description: 'Longitude' },
      },
    },
  },
  {
    name: 'getWeatherForecast',
    description: 'Retrieve a 7-day daily forecast and 24-hour hourly forecast from Open-Meteo.',
    parameters: {
      type: 'object',
      properties: {
        district: { type: 'string', description: 'District name' },
        state: { type: 'string', description: 'State name' },
        days: { type: 'integer', description: 'Number of forecast days (1-7)' },
      },
    },
  },
  {
    name: 'getMandiPrices',
    description: 'Retrieve live APMC wholesale mandi prices from Government of India AGMARKNET portal.',
    parameters: {
      type: 'object',
      required: ['commodity'],
      properties: {
        commodity: { type: 'string', description: 'Crop or commodity name (e.g. Tomato, Onion, Wheat, Arecanut)' },
        state: { type: 'string', description: 'State name' },
        district: { type: 'string', description: 'District name' },
        market: { type: 'string', description: 'Specific APMC mandi name' },
      },
    },
  },
  {
    name: 'getNearbyMarkets',
    description: 'Compare wholesale prices for a commodity across multiple APMC mandis in a district or state.',
    parameters: {
      type: 'object',
      properties: {
        commodity: { type: 'string', description: 'Crop or commodity name' },
        district: { type: 'string', description: 'District name' },
        state: { type: 'string', description: 'State name' },
      },
    },
  },
  {
    name: 'getCropCalendar',
    description: "Retrieve the authenticated farmer's saved crop plans, sowing dates, and harvest milestones.",
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'getUpcomingFarmActivities',
    description: 'Retrieve scheduled, pending field tasks and farming activities due in the upcoming days.',
    parameters: {
      type: 'object',
      properties: {
        daysAhead: { type: 'integer', description: 'Number of days ahead to look for due tasks (default 14)' },
      },
    },
  },
];

module.exports = {
  getFarmerProfile,
  getFarmContext,
  getCurrentWeather,
  getWeatherForecast,
  getMandiPrices,
  getNearbyMarkets,
  getCropCalendar,
  getUpcomingFarmActivities,
  resolveLocation,
  TOOL_DEFINITIONS,
};
