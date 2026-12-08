/**
 * WeatherService — Live weather & forecast powered by Open-Meteo.
 *
 * Provider: Open-Meteo (https://open-meteo.com/en/docs)
 * License: CC BY 4.0 (Weather data by Open-Meteo.com)
 *
 * Caching: Cached in api_cache table (TTL 30 minutes).
 * Coordinate Resolution: Fast local dictionary of Indian districts with fallback to Open-Meteo Geocoding.
 * Never substitutes hardcoded weather values if the API request fails.
 */

const cacheService = require('./cache.service');

const OPEN_METEO_BASE_URL = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const CACHE_TTL_MINUTES = 30;

/**
 * Curated dictionary of major Indian districts and state capitals.
 * Provides immediate zero-latency resolution without external network dependency.
 */
const INDIAN_DISTRICT_COORDINATES = {
  // Maharashtra
  'pune': { lat: 18.5204, lon: 73.8567, district: 'Pune', state: 'Maharashtra' },
  'mumbai': { lat: 19.0760, lon: 72.8777, district: 'Mumbai', state: 'Maharashtra' },
  'nashik': { lat: 19.9975, lon: 73.7898, district: 'Nashik', state: 'Maharashtra' },
  'nagpur': { lat: 21.1458, lon: 79.0882, district: 'Nagpur', state: 'Maharashtra' },
  'kolhapur': { lat: 16.7050, lon: 74.2433, district: 'Kolhapur', state: 'Maharashtra' },
  'chhatrapati sambhajinagar': { lat: 19.8762, lon: 75.3433, district: 'Chhatrapati Sambhajinagar', state: 'Maharashtra' },
  'aurangabad': { lat: 19.8762, lon: 75.3433, district: 'Aurangabad', state: 'Maharashtra' },
  'solapur': { lat: 17.6599, lon: 75.9064, district: 'Solapur', state: 'Maharashtra' },
  'ahmednagar': { lat: 19.0948, lon: 74.7480, district: 'Ahmednagar', state: 'Maharashtra' },
  'ahilyanagar': { lat: 19.0948, lon: 74.7480, district: 'Ahilyanagar', state: 'Maharashtra' },
  'satara': { lat: 17.6859, lon: 73.9933, district: 'Satara', state: 'Maharashtra' },
  'sangli': { lat: 16.8524, lon: 74.5815, district: 'Sangli', state: 'Maharashtra' },
  'jalgaon': { lat: 21.0077, lon: 75.5626, district: 'Jalgaon', state: 'Maharashtra' },
  'amravati': { lat: 20.9320, lon: 77.7523, district: 'Amravati', state: 'Maharashtra' },
  'nanded': { lat: 19.1383, lon: 77.3210, district: 'Nanded', state: 'Maharashtra' },
  'latur': { lat: 18.4088, lon: 76.5604, district: 'Latur', state: 'Maharashtra' },
  'dhule': { lat: 20.9042, lon: 74.7749, district: 'Dhule', state: 'Maharashtra' },
  'akola': { lat: 20.7002, lon: 77.0082, district: 'Akola', state: 'Maharashtra' },
  'yavatmal': { lat: 20.3888, lon: 78.1204, district: 'Yavatmal', state: 'Maharashtra' },
  'thane': { lat: 19.2183, lon: 72.9781, district: 'Thane', state: 'Maharashtra' },
  'chandrapur': { lat: 19.9615, lon: 79.2961, district: 'Chandrapur', state: 'Maharashtra' },

  // Gujarat
  'ahmedabad': { lat: 23.0225, lon: 72.5714, district: 'Ahmedabad', state: 'Gujarat' },
  'surat': { lat: 21.1702, lon: 72.8311, district: 'Surat', state: 'Gujarat' },
  'vadodara': { lat: 22.3072, lon: 73.1812, district: 'Vadodara', state: 'Gujarat' },
  'rajkot': { lat: 22.3039, lon: 70.8022, district: 'Rajkot', state: 'Gujarat' },
  'bhavnagar': { lat: 21.7645, lon: 72.1519, district: 'Bhavnagar', state: 'Gujarat' },
  'jamnagar': { lat: 22.4707, lon: 70.0577, district: 'Jamnagar', state: 'Gujarat' },
  'junagadh': { lat: 21.5222, lon: 70.4579, district: 'Junagadh', state: 'Gujarat' },
  'anand': { lat: 22.5645, lon: 72.9289, district: 'Anand', state: 'Gujarat' },
  'mehsana': { lat: 23.5880, lon: 72.3693, district: 'Mehsana', state: 'Gujarat' },

  // Punjab
  'ludhiana': { lat: 30.9010, lon: 75.8573, district: 'Ludhiana', state: 'Punjab' },
  'amritsar': { lat: 31.6340, lon: 74.8723, district: 'Amritsar', state: 'Punjab' },
  'jalandhar': { lat: 31.3260, lon: 75.5762, district: 'Jalandhar', state: 'Punjab' },
  'patiala': { lat: 30.3398, lon: 76.3869, district: 'Patiala', state: 'Punjab' },
  'bathinda': { lat: 30.2110, lon: 74.9455, district: 'Bathinda', state: 'Punjab' },
  'firozpur': { lat: 30.9237, lon: 74.6138, district: 'Firozpur', state: 'Punjab' },

  // Haryana
  'karnal': { lat: 29.6857, lon: 76.9905, district: 'Karnal', state: 'Haryana' },
  'ambala': { lat: 30.3782, lon: 76.7767, district: 'Ambala', state: 'Haryana' },
  'hisar': { lat: 29.1492, lon: 75.7217, district: 'Hisar', state: 'Haryana' },
  'panipat': { lat: 29.3909, lon: 76.9635, district: 'Panipat', state: 'Haryana' },
  'rohtak': { lat: 28.8955, lon: 76.6066, district: 'Rohtak', state: 'Haryana' },
  'sirsa': { lat: 29.5349, lon: 75.0298, district: 'Sirsa', state: 'Haryana' },
  'sonipat': { lat: 28.9931, lon: 77.0151, district: 'Sonipat', state: 'Haryana' },

  // Uttar Pradesh
  'lucknow': { lat: 26.8467, lon: 80.9462, district: 'Lucknow', state: 'Uttar Pradesh' },
  'kanpur': { lat: 26.4499, lon: 80.3319, district: 'Kanpur', state: 'Uttar Pradesh' },
  'varanasi': { lat: 25.3176, lon: 82.9739, district: 'Varanasi', state: 'Uttar Pradesh' },
  'agra': { lat: 27.1767, lon: 78.0081, district: 'Agra', state: 'Uttar Pradesh' },
  'prayagraj': { lat: 25.4358, lon: 81.8463, district: 'Prayagraj', state: 'Uttar Pradesh' },
  'allahabad': { lat: 25.4358, lon: 81.8463, district: 'Allahabad', state: 'Uttar Pradesh' },
  'bareilly': { lat: 28.3670, lon: 79.4304, district: 'Bareilly', state: 'Uttar Pradesh' },
  'aligarh': { lat: 27.8974, lon: 78.0880, district: 'Aligarh', state: 'Uttar Pradesh' },
  'meerut': { lat: 28.9845, lon: 77.7064, district: 'Meerut', state: 'Uttar Pradesh' },
  'gorakhpur': { lat: 26.7606, lon: 83.3732, district: 'Gorakhpur', state: 'Uttar Pradesh' },

  // Madhya Pradesh
  'bhopal': { lat: 23.2599, lon: 77.4126, district: 'Bhopal', state: 'Madhya Pradesh' },
  'indore': { lat: 22.7196, lon: 75.8577, district: 'Indore', state: 'Madhya Pradesh' },
  'jabalpur': { lat: 23.1815, lon: 79.9864, district: 'Jabalpur', state: 'Madhya Pradesh' },
  'gwalior': { lat: 26.2183, lon: 78.1828, district: 'Gwalior', state: 'Madhya Pradesh' },
  'ujjain': { lat: 23.1765, lon: 75.7885, district: 'Ujjain', state: 'Madhya Pradesh' },
  'sagar': { lat: 23.8388, lon: 78.7378, district: 'Sagar', state: 'Madhya Pradesh' },

  // Rajasthan
  'jaipur': { lat: 26.9124, lon: 75.7873, district: 'Jaipur', state: 'Rajasthan' },
  'jodhpur': { lat: 26.2389, lon: 73.0243, district: 'Jodhpur', state: 'Rajasthan' },
  'kota': { lat: 25.2138, lon: 75.8648, district: 'Kota', state: 'Rajasthan' },
  'bikaner': { lat: 28.0229, lon: 73.3119, district: 'Bikaner', state: 'Rajasthan' },
  'ajmer': { lat: 26.4499, lon: 74.6399, district: 'Ajmer', state: 'Rajasthan' },
  'udaipur': { lat: 24.5854, lon: 73.7125, district: 'Udaipur', state: 'Rajasthan' },
  'sri ganganagar': { lat: 29.9038, lon: 73.8772, district: 'Sri Ganganagar', state: 'Rajasthan' },

  // Karnataka
  'bengaluru': { lat: 12.9716, lon: 77.5946, district: 'Bengaluru', state: 'Karnataka' },
  'bengaluru urban': { lat: 12.9716, lon: 77.5946, district: 'Bengaluru Urban', state: 'Karnataka' },
  'bengaluru rural': { lat: 13.2846, lon: 77.6078, district: 'Bengaluru Rural', state: 'Karnataka' },
  'bangalore': { lat: 12.9716, lon: 77.5946, district: 'Bengaluru', state: 'Karnataka' },
  'mysuru': { lat: 12.2958, lon: 76.6394, district: 'Mysuru', state: 'Karnataka' },
  'belagavi': { lat: 15.8497, lon: 74.4977, district: 'Belagavi', state: 'Karnataka' },
  'hubballi': { lat: 15.3647, lon: 75.1240, district: 'Hubballi', state: 'Karnataka' },
  'dharwad': { lat: 15.4589, lon: 75.0078, district: 'Dharwad', state: 'Karnataka' },
  'shivamogga': { lat: 13.9299, lon: 75.5681, district: 'Shivamogga', state: 'Karnataka' },
  'uttara kannada': { lat: 14.8136, lon: 74.1297, district: 'Uttara Kannada', state: 'Karnataka' },
  'dakshina kannada': { lat: 12.9141, lon: 74.8560, district: 'Dakshina Kannada', state: 'Karnataka' },
  'udupi': { lat: 13.3409, lon: 74.7421, district: 'Udupi', state: 'Karnataka' },
  'chikkamagaluru': { lat: 13.3161, lon: 75.7720, district: 'Chikkamagaluru', state: 'Karnataka' },
  'kodagu': { lat: 12.4244, lon: 75.7382, district: 'Kodagu', state: 'Karnataka' },
  'hassan': { lat: 13.0033, lon: 76.1004, district: 'Hassan', state: 'Karnataka' },
  'mandya': { lat: 12.5218, lon: 76.8951, district: 'Mandya', state: 'Karnataka' },
  'tumakuru': { lat: 13.3379, lon: 77.1173, district: 'Tumakuru', state: 'Karnataka' },
  'kolar': { lat: 13.1362, lon: 78.1291, district: 'Kolar', state: 'Karnataka' },
  'chikkaballapura': { lat: 13.4355, lon: 77.7315, district: 'Chikkaballapura', state: 'Karnataka' },
  'ramanagara': { lat: 12.7150, lon: 77.2813, district: 'Ramanagara', state: 'Karnataka' },
  'chamarajanagar': { lat: 11.9261, lon: 76.9437, district: 'Chamarajanagar', state: 'Karnataka' },
  'chitradurga': { lat: 14.2251, lon: 76.3980, district: 'Chitradurga', state: 'Karnataka' },
  'davanagere': { lat: 14.4644, lon: 75.9218, district: 'Davanagere', state: 'Karnataka' },
  'haveri': { lat: 14.7951, lon: 75.4044, district: 'Haveri', state: 'Karnataka' },
  'gadag': { lat: 15.4315, lon: 75.6355, district: 'Gadag', state: 'Karnataka' },
  'bagalkote': { lat: 16.1691, lon: 75.6615, district: 'Bagalkote', state: 'Karnataka' },
  'vijayapura': { lat: 16.8302, lon: 75.7100, district: 'Vijayapura', state: 'Karnataka' },
  'kalaburagi': { lat: 17.3297, lon: 76.8343, district: 'Kalaburagi', state: 'Karnataka' },
  'bidar': { lat: 17.9104, lon: 77.5199, district: 'Bidar', state: 'Karnataka' },
  'yadgir': { lat: 16.7702, lon: 77.1376, district: 'Yadgir', state: 'Karnataka' },
  'raichur': { lat: 16.2120, lon: 77.3439, district: 'Raichur', state: 'Karnataka' },
  'koppal': { lat: 15.3452, lon: 76.1548, district: 'Koppal', state: 'Karnataka' },
  'ballari': { lat: 15.1394, lon: 76.9214, district: 'Ballari', state: 'Karnataka' },
  'vijayanagara': { lat: 15.2689, lon: 76.3909, district: 'Vijayanagara', state: 'Karnataka' },

  // Telangana & Andhra Pradesh
  'hyderabad': { lat: 17.3850, lon: 78.4867, district: 'Hyderabad', state: 'Telangana' },
  'warangal': { lat: 17.9689, lon: 79.5941, district: 'Warangal', state: 'Telangana' },
  'visakhapatnam': { lat: 17.6868, lon: 83.2185, district: 'Visakhapatnam', state: 'Andhra Pradesh' },
  'vijayawada': { lat: 16.5062, lon: 80.6480, district: 'Vijayawada', state: 'Andhra Pradesh' },
  'guntur': { lat: 16.3067, lon: 80.4365, district: 'Guntur', state: 'Andhra Pradesh' },

  // Tamil Nadu
  'chennai': { lat: 13.0827, lon: 80.2707, district: 'Chennai', state: 'Tamil Nadu' },
  'coimbatore': { lat: 11.0168, lon: 76.9558, district: 'Coimbatore', state: 'Tamil Nadu' },
  'madurai': { lat: 9.9252, lon: 78.1198, district: 'Madurai', state: 'Tamil Nadu' },
  'thanjavur': { lat: 10.7870, lon: 79.1378, district: 'Thanjavur', state: 'Tamil Nadu' },
  'salem': { lat: 11.6643, lon: 78.1460, district: 'Salem', state: 'Tamil Nadu' },

  // West Bengal, Bihar, Odisha, Kerala, etc.
  'kolkata': { lat: 22.5726, lon: 88.3639, district: 'Kolkata', state: 'West Bengal' },
  'bardhaman': { lat: 23.2324, lon: 87.8615, district: 'Bardhaman', state: 'West Bengal' },
  'patna': { lat: 25.5941, lon: 85.1376, district: 'Patna', state: 'Bihar' },
  'muzaffarpur': { lat: 26.1209, lon: 85.3647, district: 'Muzaffarpur', state: 'Bihar' },
  'bhubaneswar': { lat: 20.2961, lon: 85.8245, district: 'Bhubaneswar', state: 'Odisha' },
  'cuttack': { lat: 20.4625, lon: 85.8830, district: 'Cuttack', state: 'Odisha' },
  'thiruvananthapuram': { lat: 8.5241, lon: 76.9366, district: 'Thiruvananthapuram', state: 'Kerala' },
  'kochi': { lat: 9.9312, lon: 76.2673, district: 'Kochi', state: 'Kerala' },
  'delhi': { lat: 28.7041, lon: 77.1025, district: 'Delhi', state: 'Delhi' },
  'new delhi': { lat: 28.6139, lon: 77.2090, district: 'New Delhi', state: 'Delhi' },
  'chandigarh': { lat: 30.7333, lon: 76.7794, district: 'Chandigarh', state: 'Chandigarh' },
  'raipur': { lat: 21.2514, lon: 81.6296, district: 'Raipur', state: 'Chhattisgarh' },
  'ranchi': { lat: 23.3441, lon: 85.3096, district: 'Ranchi', state: 'Jharkhand' },
  'guwahati': { lat: 26.1445, lon: 91.7362, district: 'Guwahati', state: 'Assam' },
  'shimla': { lat: 31.1048, lon: 77.1734, district: 'Shimla', state: 'Himachal Pradesh' },
  'dehradun': { lat: 30.3165, lon: 78.0322, district: 'Dehradun', state: 'Uttarakhand' }
};

/**
 * Standard WMO Weather Interpretation Codes (WW)
 */
const WMO_CODE_MAP = {
  0: { label: 'Clear Sky', category: 'clear', icon: 'sun' },
  1: { label: 'Mainly Clear', category: 'clear', icon: 'sun' },
  2: { label: 'Partly Cloudy', category: 'cloudy', icon: 'cloud-sun' },
  3: { label: 'Overcast', category: 'cloudy', icon: 'cloud' },
  45: { label: 'Fog', category: 'fog', icon: 'cloud-fog' },
  48: { label: 'Depositing Rime Fog', category: 'fog', icon: 'cloud-fog' },
  51: { label: 'Light Drizzle', category: 'drizzle', icon: 'cloud-drizzle' },
  53: { label: 'Moderate Drizzle', category: 'drizzle', icon: 'cloud-drizzle' },
  55: { label: 'Dense Drizzle', category: 'drizzle', icon: 'cloud-drizzle' },
  56: { label: 'Light Freezing Drizzle', category: 'drizzle', icon: 'cloud-snow' },
  57: { label: 'Dense Freezing Drizzle', category: 'drizzle', icon: 'cloud-snow' },
  61: { label: 'Slight Rain', category: 'rain', icon: 'cloud-rain' },
  63: { label: 'Moderate Rain', category: 'rain', icon: 'cloud-rain' },
  65: { label: 'Heavy Rain', category: 'rain', icon: 'cloud-rain-wind' },
  66: { label: 'Light Freezing Rain', category: 'rain', icon: 'cloud-snow' },
  67: { label: 'Heavy Freezing Rain', category: 'rain', icon: 'cloud-snow' },
  71: { label: 'Slight Snowfall', category: 'snow', icon: 'snowflake' },
  73: { label: 'Moderate Snowfall', category: 'snow', icon: 'snowflake' },
  75: { label: 'Heavy Snowfall', category: 'snow', icon: 'snowflake' },
  77: { label: 'Snow Grains', category: 'snow', icon: 'snowflake' },
  80: { label: 'Slight Showers', category: 'rain', icon: 'cloud-rain' },
  81: { label: 'Moderate Showers', category: 'rain', icon: 'cloud-rain' },
  82: { label: 'Violent Showers', category: 'rain', icon: 'cloud-lightning' },
  85: { label: 'Slight Snow Showers', category: 'snow', icon: 'snowflake' },
  86: { label: 'Heavy Snow Showers', category: 'snow', icon: 'snowflake' },
  95: { label: 'Thunderstorm', category: 'thunderstorm', icon: 'cloud-lightning' },
  96: { label: 'Thunderstorm with Slight Hail', category: 'thunderstorm', icon: 'cloud-hail' },
  99: { label: 'Thunderstorm with Heavy Hail', category: 'thunderstorm', icon: 'cloud-hail' }
};

/**
 * Map WMO code to human-readable condition info.
 */
function mapWeatherCode(code) {
  if (WMO_CODE_MAP[code]) {
    return WMO_CODE_MAP[code];
  }
  return { label: `Weather Code ${code}`, category: 'cloudy', icon: 'cloud' };
}

/**
 * Generate agricultural advisory based on live weather parameters.
 */
function generateAdvisory({ temperature, humidity, precipitation, precipitationProb, windSpeed, weatherCode }) {
  const isRain = (weatherCode >= 51 && weatherCode <= 67) || (weatherCode >= 80 && weatherCode <= 99) || precipitation > 1 || (precipitationProb && precipitationProb > 50);
  const isThunderstorm = weatherCode >= 95;

  if (isThunderstorm) {
    return 'Severe thunderstorm alert. Suspend all outdoor farming activities and chemical spraying immediately. Keep livestock in secure shelter.';
  }
  if (isRain) {
    return 'Rain expected. Postpone pesticide and foliar fertilizer spraying to avoid wash-off. Ensure field drainage channels are clear to prevent waterlogging.';
  }
  if (windSpeed > 25) {
    return 'High wind speeds detected (>25 km/h). Avoid spray applications due to high drift risk. Provide staking support for tall crops (banana, papaya, tomato).';
  }
  if (temperature > 37) {
    return 'High heat stress conditions. Schedule irrigation during early morning or late evening to minimize evaporative loss. Mulch soil to preserve moisture.';
  }
  if (temperature < 10) {
    return 'Cold stress advisory. Protect sensitive nursery beds and young plants with mulch or covers. Delay morning irrigation until ambient temperature rises.';
  }
  if (humidity > 85) {
    return 'High relative humidity. Favorable environment for fungal pathogens (powdery mildew, blast, blight). Inspect crop canopy closely and maintain spacing.';
  }
  return 'Favorable micro-climate. Suitable conditions for general field operations, intercultural practices, harvesting, and solar drying.';
}

/**
 * Find the nearest indexed Indian district to given coordinates.
 */
function findNearestDistrict(lat, lon) {
  let nearest = null;
  let minDistanceKm = Infinity;

  for (const entry of Object.values(INDIAN_DISTRICT_COORDINATES)) {
    const dLat = (entry.lat - lat) * (Math.PI / 180);
    const dLon = (entry.lon - lon) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat * (Math.PI / 180)) * Math.cos(entry.lat * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distKm = 6371 * c;

    if (distKm < minDistanceKm) {
      minDistanceKm = distKm;
      nearest = entry;
    }
  }

  return { nearest, distanceKm: Math.round(minDistanceKm) };
}

/**
 * District spelling aliases -> canonical lowercase dictionary key.
 */
const DISTRICT_ALIASES = {
  'uttarkannada': 'uttara kannada',
  'uttar kannada': 'uttara kannada',
  'north kanara': 'uttara kannada',
  'karwar': 'uttara kannada',
  'dakshinakannada': 'dakshina kannada',
  'south kanara': 'dakshina kannada',
  'mangalore': 'dakshina kannada',
  'mangaluru': 'dakshina kannada',
  'chikmagalur': 'chikkamagaluru',
  'mysore': 'mysuru',
  'belgaum': 'belagavi',
  'shimoga': 'shivamogga',
  'bellary': 'ballari',
  'gulbarga': 'kalaburagi',
  'bijapur': 'vijayapura',
  'tumkur': 'tumakuru',
  'hubli': 'hubballi',
  'osmanabad': 'dharashiv',
};

function normalizeDistrictQuery(district) {
  const cleaned = String(district || '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!cleaned) return '';
  if (DISTRICT_ALIASES[cleaned]) return DISTRICT_ALIASES[cleaned];
  const compact = cleaned.replace(/[\s-]+/g, '');
  if (DISTRICT_ALIASES[compact]) return DISTRICT_ALIASES[compact];
  return cleaned;
}

/**
 * Resolve coordinates for a given district / state or explicit lat/lon.
 */
async function resolveCoordinates({ district, state, lat, lon }) {
  // If coordinates are explicitly supplied and valid (guard against null/empty-string since Number(null) === 0)
  if (
    lat !== undefined &&
    lon !== undefined &&
    lat !== null &&
    lon !== null &&
    String(lat).trim() !== '' &&
    String(lon).trim() !== '' &&
    !isNaN(Number(lat)) &&
    !isNaN(Number(lon))
  ) {
    const parsedLat = Number(lat);
    const parsedLon = Number(lon);
    if (parsedLat >= -90 && parsedLat <= 90 && parsedLon >= -180 && parsedLon <= 180) {
      const { nearest, distanceKm } = findNearestDistrict(parsedLat, parsedLon);
      const readableDistrict = district || (nearest ? (distanceKm <= 25 ? nearest.district : `Near ${nearest.district}`) : 'Current Location');
      const readableState = state || (nearest ? nearest.state : 'India');

      return {
        lat: parsedLat,
        lon: parsedLon,
        district: readableDistrict,
        state: readableState,
        nearestDistrict: nearest ? nearest.district : null,
        distanceKm: nearest ? distanceKm : null,
        resolvedBy: 'coordinates'
      };
    }
  }

  const queryDistrict = normalizeDistrictQuery(district);
  if (queryDistrict && INDIAN_DISTRICT_COORDINATES[queryDistrict]) {
    const entry = INDIAN_DISTRICT_COORDINATES[queryDistrict];
    return {
      lat: entry.lat,
      lon: entry.lon,
      district: entry.district,
      state: state || entry.state,
      resolvedBy: 'static_dictionary'
    };
  }

  // Fallback to Open-Meteo Geocoding API if district provided
  if (queryDistrict) {
    try {
      const geoUrl = `${OPEN_METEO_GEO_URL}?name=${encodeURIComponent(queryDistrict)}&count=1&country=India&language=en&format=json`;
      const res = await fetch(geoUrl);
      if (res.ok) {
        const geoData = await res.json();
        if (geoData.results && geoData.results.length > 0) {
          const first = geoData.results[0];
          return {
            lat: first.latitude,
            lon: first.longitude,
            district: first.name,
            state: first.admin1 || state || 'India',
            resolvedBy: 'geocoding_api'
          };
        }
      }
    } catch (err) {
      console.warn(`[WeatherService] Geocoding lookup failed for "${district}":`, err.message);
    }
  }

  // If district was provided but could not be resolved via dictionary or geocoding
  if (queryDistrict) {
    const notFoundError = new Error(`Location not found: Unable to resolve coordinates for district "${district}". Please verify the location name or select from supported districts.`);
    notFoundError.code = 'LOCATION_NOT_FOUND';
    notFoundError.statusCode = 404;
    throw notFoundError;
  }

  // If neither coordinates nor district was provided:
  const requiredError = new Error('Location required: Please specify farm coordinates (lat, lon) or a district name.');
  requiredError.code = 'LOCATION_REQUIRED';
  requiredError.statusCode = 400;
  throw requiredError;
}

/**
 * Get current live weather for a location.
 *
 * @param {object} params
 * @param {string} [params.district]
 * @param {string} [params.state]
 * @param {number|string} [params.lat]
 * @param {number|string} [params.lon]
 * @returns {Promise<object>} normalized live weather object
 */
async function getWeather({ district, state, lat, lon } = {}) {
  const loc = await resolveCoordinates({ district, state, lat, lon });
  const cacheKey = `weather:current:${loc.lat.toFixed(2)}_${loc.lon.toFixed(2)}`;

  // Check cache first
  const cached = await cacheService.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  // Fetch real-time data from Open-Meteo
  const url = `${OPEN_METEO_BASE_URL}?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m&timezone=Asia%2FKolkata`;

  const res = await fetch(url);
  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`Open-Meteo API returned status ${res.status}: ${errorText || res.statusText}`);
  }

  const data = await res.json();
  if (!data.current) {
    throw new Error('Open-Meteo response did not contain current weather data');
  }

  const current = data.current;
  const weatherCodeInfo = mapWeatherCode(current.weather_code);
  const advisory = generateAdvisory({
    temperature: current.temperature_2m,
    humidity: current.relative_humidity_2m,
    precipitation: current.precipitation,
    windSpeed: current.wind_speed_10m,
    weatherCode: current.weather_code
  });

  const normalized = {
    district: loc.district,
    state: loc.state,
    latitude: loc.lat,
    longitude: loc.lon,
    temperature: current.temperature_2m,
    apparent_temperature: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    precipitation: current.precipitation,
    wind_speed: current.wind_speed_10m,
    wind_direction: current.wind_direction_10m,
    weather_code: current.weather_code,
    condition: weatherCodeInfo.label,
    condition_category: weatherCodeInfo.category,
    condition_icon: weatherCodeInfo.icon,
    advisory,
    source: 'Open-Meteo',
    attribution: 'Weather data by Open-Meteo.com (CC BY 4.0)',
    fetched_at: current.time || new Date().toISOString(),
    cached: false
  };

  await cacheService.set(cacheKey, normalized, CACHE_TTL_MINUTES);
  return normalized;
}

/**
 * Get 7-day weather forecast with hourly breakdown for a location.
 *
 * @param {object} params
 * @param {string} [params.district]
 * @param {string} [params.state]
 * @param {number|string} [params.lat]
 * @param {number|string} [params.lon]
 * @returns {Promise<object>} normalized weather forecast object
 */
async function getForecast({ district, state, lat, lon } = {}) {
  const loc = await resolveCoordinates({ district, state, lat, lon });
  const cacheKey = `weather:forecast:${loc.lat.toFixed(2)}_${loc.lon.toFixed(2)}`;

  // Check cache first
  const cached = await cacheService.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const url = `${OPEN_METEO_BASE_URL}?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&timezone=Asia%2FKolkata&forecast_days=7`;

  const res = await fetch(url);
  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`Open-Meteo API returned status ${res.status}: ${errorText || res.statusText}`);
  }

  const data = await res.json();
  if (!data.daily || !data.daily.time) {
    throw new Error('Open-Meteo response did not contain daily forecast data');
  }

  // Format daily cards
  const daily = data.daily.time.map((dateStr, idx) => {
    const code = data.daily.weather_code[idx];
    const codeInfo = mapWeatherCode(code);
    const dateObj = new Date(dateStr);
    const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Asia/Kolkata' });

    return {
      date: dateStr,
      day: dayName,
      temp_max: data.daily.temperature_2m_max[idx],
      temp_min: data.daily.temperature_2m_min[idx],
      precipitation_sum: data.daily.precipitation_sum[idx],
      precipitation_probability: data.daily.precipitation_probability_max[idx],
      wind_speed_max: data.daily.wind_speed_10m_max[idx],
      weather_code: code,
      condition: codeInfo.label,
      condition_category: codeInfo.category,
      condition_icon: codeInfo.icon
    };
  });

  // Format next 24 hours from hourly data
  let hourly = [];
  if (data.hourly && data.hourly.time) {
    const nowIsoPrefix = new Date().toISOString().slice(0, 13); // e.g. 2026-11-21T14
    let startIndex = data.hourly.time.findIndex(t => t.startsWith(nowIsoPrefix));
    if (startIndex === -1) startIndex = 0;

    hourly = data.hourly.time.slice(startIndex, startIndex + 24).map((timeStr, offset) => {
      const idx = startIndex + offset;
      const code = data.hourly.weather_code[idx];
      const codeInfo = mapWeatherCode(code);
      const timePart = timeStr.includes('T') ? timeStr.split('T')[1] : timeStr;

      return {
        time: timeStr,
        displayTime: timePart,
        temperature: data.hourly.temperature_2m[idx],
        humidity: data.hourly.relative_humidity_2m[idx],
        precipitation_probability: data.hourly.precipitation_probability[idx],
        precipitation: data.hourly.precipitation[idx],
        wind_speed: data.hourly.wind_speed_10m[idx],
        weather_code: code,
        condition: codeInfo.label,
        condition_icon: codeInfo.icon
      };
    });
  }

  // Current overview
  const current = data.current || {};
  const weatherCodeInfo = mapWeatherCode(current.weather_code ?? 0);
  const advisory = generateAdvisory({
    temperature: current.temperature_2m,
    humidity: current.relative_humidity_2m,
    precipitation: current.precipitation,
    windSpeed: current.wind_speed_10m,
    weatherCode: current.weather_code
  });

  const normalized = {
    district: loc.district,
    state: loc.state,
    latitude: loc.lat,
    longitude: loc.lon,
    current: {
      temperature: current.temperature_2m,
      apparent_temperature: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      precipitation: current.precipitation,
      wind_speed: current.wind_speed_10m,
      wind_direction: current.wind_direction_10m,
      weather_code: current.weather_code,
      condition: weatherCodeInfo.label,
      condition_category: weatherCodeInfo.category,
      condition_icon: weatherCodeInfo.icon,
      advisory,
      fetched_at: current.time || new Date().toISOString()
    },
    daily,
    hourly,
    source: 'Open-Meteo',
    attribution: 'Weather data by Open-Meteo.com (CC BY 4.0)',
    fetched_at: new Date().toISOString(),
    cached: false
  };

  await cacheService.set(cacheKey, normalized, CACHE_TTL_MINUTES);
  return normalized;
}

/**
 * Return list of all pre-indexed districts for frontend selector autocomplete.
 */
function getSupportedDistricts() {
  return Object.values(INDIAN_DISTRICT_COORDINATES).map(d => ({
    district: d.district,
    state: d.state,
    lat: d.lat,
    lon: d.lon
  }));
}

module.exports = {
  getWeather,
  getForecast,
  resolveCoordinates,
  normalizeDistrictQuery,
  DISTRICT_ALIASES,
  findNearestDistrict,
  mapWeatherCode,
  generateAdvisory,
  getSupportedDistricts,
  INDIAN_DISTRICT_COORDINATES
};
