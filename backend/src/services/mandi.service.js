/**
 * MandiService — Live daily agricultural commodity mandi prices from Government of India.
 *
 * Provider: Open Government Data (OGD) Platform India (data.gov.in / AGMARKNET)
 * Resource ID: 9ef84268-d588-465a-a308-a864a43d0070
 * Title: Current Daily Price of Various Commodities from Various Markets (Mandi)
 *
 * Requirement: DATA_GOV_IN_API_KEY environment variable.
 * If unconfigured: Reports service status clearly; never fabricates dummy prices or scrapes.
 * Caching: Cached in api_cache table (TTL 2 hours / 120 minutes).
 */

const cacheService = require('./cache.service');

const DATA_GOV_IN_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const DATA_GOV_IN_BASE_URL = `https://api.data.gov.in/resource/${DATA_GOV_IN_RESOURCE_ID}`;
const CACHE_TTL_MINUTES = 120; // 2 hours

/**
 * Standard Indian agricultural commodities tracked in AGMARKNET
 */
const STANDARD_COMMODITIES = [
  'Tomato',
  'Onion',
  'Potato',
  'Wheat',
  'Rice',
  'Paddy(Dhan)',
  'Cotton',
  'Soyabean',
  'Maize',
  'Gram(Chana)',
  'Groundnut',
  'Mustard',
  'Turmeric',
  'Ginger(Green)',
  'Garlic',
  'Green Chilli',
  'Banana',
  'Apple',
  'Mango',
  'Pomegranate',
  'Sugarcane',
  'Jowar(Sorghum)',
  'Bajra(Pearl Millet)',
  'Arhar (Tur/Red Gram)',
  'Moong(Green Gram)',
  'Urad (Black Gram)',
  'Coriander(Leaves)',
  'Cumin Seed(Jeera)',
  'Cauliflower',
  'Cabbage',
  'Brinjal',
  'Ladies Finger'
];

/**
 * Official Indian State to Districts mapping
 */
const STATE_DISTRICTS = {
  'Karnataka': [
    'Bagalkote', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban',
    'Bidar', 'Chamarajanagar', 'Chikkaballapura', 'Chikkamagaluru', 'Chitradurga',
    'Dakshina Kannada', 'Davanagere', 'Dharwad', 'Gadag', 'Hassan',
    'Haveri', 'Kalaburagi', 'Kodagu', 'Kolar', 'Koppal',
    'Mandya', 'Mysuru', 'Raichur', 'Ramanagara', 'Shivamogga',
    'Tumakuru', 'Udupi', 'Uttara Kannada', 'Vijayanagara', 'Vijayapura', 'Yadgir'
  ],
  'Maharashtra': [
    'Ahmednagar', 'Akola', 'Amravati', 'Beed', 'Bhandara', 'Buldhana',
    'Chandrapur', 'Chhatrapati Sambhajinagar', 'Dhule', 'Gadchiroli', 'Gondia',
    'Hingoli', 'Jalgaon', 'Jalna', 'Kolhapur', 'Latur', 'Mumbai City',
    'Mumbai Suburban', 'Nagpur', 'Nanded', 'Nandurbar', 'Nashik', 'Dharashiv',
    'Palghar', 'Parbhani', 'Pune', 'Raigad', 'Ratnagiri', 'Sangli', 'Satara',
    'Sindhudurg', 'Solapur', 'Thane', 'Wardha', 'Washim', 'Yavatmal'
  ],
  'Gujarat': [
    'Ahmedabad', 'Amreli', 'Anand', 'Aravalli', 'Banaskantha', 'Bharuch',
    'Bhavnagar', 'Botad', 'Chhota Udepur', 'Dahod', 'Dang', 'Devbhumi Dwarka',
    'Gandhinagar', 'Gir Somnath', 'Jamnagar', 'Junagadh', 'Kheda', 'Kutch',
    'Mahisagar', 'Mehsana', 'Morbi', 'Narmada', 'Navsari', 'Panchmahal',
    'Patan', 'Porbandar', 'Rajkot', 'Sabarkantha', 'Surat', 'Surendranagar',
    'Tapi', 'Vadodara', 'Valsad'
  ],
  'Punjab': [
    'Amritsar', 'Barnala', 'Bathinda', 'Faridkot', 'Fatehgarh Sahib', 'Fazilka',
    'Ferozepur', 'Gurdaspur', 'Hoshiarpur', 'Jalandhar', 'Kapurthala', 'Ludhiana',
    'Malerkotla', 'Mansa', 'Moga', 'Muktsar', 'Pathankot', 'Patiala',
    'Rupnagar', 'SAS Nagar (Mohali)', 'Sangrur', 'SBS Nagar', 'Tarn Taran'
  ],
  'Haryana': [
    'Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram',
    'Hisar', 'Jhajjar', 'Jind', 'Kaithal', 'Karnal', 'Kurukshetra', 'Mahendragarh',
    'Nuh', 'Palwal', 'Panchkula', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa',
    'Sonipat', 'Yamunanagar'
  ],
  'Uttar Pradesh': [
    'Agra', 'Aligarh', 'Ambedkar Nagar', 'Amethi', 'Amroha', 'Auraiya', 'Ayodhya',
    'Azamgarh', 'Baghpat', 'Bahraich', 'Ballia', 'Balrampur', 'Banda', 'Barabanki',
    'Bareilly', 'Basti', 'Bhadohi', 'Bijnor', 'Budaun', 'Bulandshahr', 'Chandauli',
    'Chitrakoot', 'Deoria', 'Etah', 'Etawah', 'Farrukhabad', 'Fatehpur', 'Firozabad',
    'Gautam Buddha Nagar', 'Ghaziabad', 'Ghazipur', 'Gonda', 'Gorakhpur', 'Hamirpur',
    'Hapur', 'Hardoi', 'Hathras', 'Jalaun', 'Jaunpur', 'Jhansi', 'Kannauj',
    'Kanpur Dehat', 'Kanpur Nagar', 'Kasganj', 'Kaushambi', 'Kushinagar', 'Lakhimpur Kheri',
    'Lalitpur', 'Lucknow', 'Maharajganj', 'Mahoba', 'Mainpuri', 'Mathura', 'Mau',
    'Meerut', 'Mirzapur', 'Moradabad', 'Muzaffarnagar', 'Pilibhit', 'Pratapgarh',
    'Prayagraj', 'Raebareli', 'Rampur', 'Saharanpur', 'Sambhal', 'Sant Kabir Nagar',
    'Shahjahanpur', 'Shamli', 'Shravasti', 'Siddharthnagar', 'Sitapur', 'Sonbhadra',
    'Sultanpur', 'Unnao', 'Varanasi'
  ],
  'Madhya Pradesh': [
    'Agar Malwa', 'Alirajpur', 'Anuppur', 'Ashoknagar', 'Balaghat', 'Barwani',
    'Betul', 'Bhind', 'Bhopal', 'Burhanpur', 'Chhatarpur', 'Chhindwara',
    'Damoh', 'Datia', 'Dewas', 'Dhar', 'Dindori', 'Guna', 'Gwalior', 'Harda',
    'Indore', 'Jabalpur', 'Jhabua', 'Katni', 'Khandwa', 'Khargone', 'Mandla',
    'Mandsaur', 'Morena', 'Narsinghpur', 'Neemuch', 'Niwari', 'Narmadapuram',
    'Panna', 'Raisen', 'Rajgarh', 'Ratlam', 'Rewa', 'Sagar', 'Satna',
    'Sehore', 'Seoni', 'Shahdol', 'Shajapur', 'Sheopur', 'Shivpuri',
    'Sidhi', 'Singrauli', 'Tikamgarh', 'Ujjain', 'Umaria', 'Vidisha'
  ],
  'Rajasthan': [
    'Ajmer', 'Alwar', 'Banswara', 'Baran', 'Barmer', 'Bharatpur', 'Bhilwara',
    'Bikaner', 'Bundi', 'Chittorgarh', 'Churu', 'Dausa', 'Dholpur', 'Dungarpur',
    'Hanumangarh', 'Jaipur', 'Jaisalmer', 'Jalore', 'Jhalawar', 'Jhunjhunu',
    'Jodhpur', 'Karauli', 'Kota', 'Nagaur', 'Pali', 'Pratapgarh', 'Rajsamand',
    'Sawai Madhopur', 'Sikar', 'Sirohi', 'Sri Ganganagar', 'Tonk', 'Udaipur'
  ],
  'Andhra Pradesh': [
    'Anakapalli', 'Ananthapuramu', 'Annamayya', 'Bapatla', 'Chittoor',
    'East Godavari', 'Eluru', 'Guntur', 'Kakinada', 'Krishna', 'Kurnool',
    'Nandyal', 'NTR', 'Palnadu', 'Prakasam', 'Srikakulam', 'Nellore',
    'Tirupati', 'Visakhapatnam', 'Vizianagaram', 'West Godavari', 'YSR Kadapa'
  ],
  'Telangana': [
    'Adilabad', 'Bhadradri Kothagudem', 'Hyderabad', 'Jagtial', 'Jangaon',
    'Jayashankar Bhupalpally', 'Jogulamba Gadwal', 'Kamareddy', 'Karimnagar',
    'Khammam', 'Mahabubabad', 'Mahabubnagar', 'Mancherial', 'Medak',
    'Medchal-Malkajgiri', 'Nalgonda', 'Nizamabad', 'Peddapalli', 'Rajanna Sircilla',
    'Ranga Reddy', 'Sangareddy', 'Siddipet', 'Suryapet', 'Vikarabad', 'Warangal'
  ],
  'Tamil Nadu': [
    'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore',
    'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kanchipuram',
    'Kanyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Nagapattinam',
    'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai', 'Ramanathapuram',
    'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni',
    'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli', 'Tirupathur', 'Tiruppur',
    'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore', 'Viluppuram', 'Virudhunagar'
  ],
  'Bihar': [
    'Araria', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bhagalpur',
    'Bhojpur', 'Buxar', 'Darbhanga', 'East Champaran', 'Gaya', 'Gopalganj',
    'Jamui', 'Jehanabad', 'Kaimur', 'Katihar', 'Khagaria', 'Kishanganj',
    'Lakhisarai', 'Madhepura', 'Madhubani', 'Munger', 'Muzaffarpur',
    'Nalanda', 'Nawada', 'Patna', 'Purnia', 'Rohtas', 'Saharsa',
    'Samastipur', 'Saran', 'Sheikhpura', 'Sheohar', 'Sitamarhi',
    'Siwan', 'Supaul', 'Vaishali', 'West Champaran'
  ],
  'West Bengal': [
    'Alipurduar', 'Bankura', 'Birbhum', 'Cooch Behar', 'Dakshin Dinajpur',
    'Darjeeling', 'Hooghly', 'Howrah', 'Jalpaiguri', 'Jhargram', 'Kalimpong',
    'Kolkata', 'Malda', 'Murshidabad', 'Nadia', 'North 24 Parganas',
    'Paschim Bardhaman', 'Paschim Medinipur', 'Purba Bardhaman',
    'Purba Medinipur', 'Purulia', 'South 24 Parganas', 'Uttar Dinajpur'
  ],
  'Odisha': [
    'Angul', 'Balangir', 'Balasore', 'Bargarh', 'Bhadrak', 'Boudh',
    'Cuttack', 'Deogarh', 'Dhenkanal', 'Gajapati', 'Ganjam', 'Jagatsinghpur',
    'Jajpur', 'Jharsuguda', 'Kalahandi', 'Kandhamal', 'Kendrapara',
    'Kendujhar', 'Khordha', 'Koraput', 'Malkangiri', 'Mayurbhanj',
    'Nabarangpur', 'Nayagarh', 'Nuapada', 'Puri', 'Rayagada',
    'Sambalpur', 'Subarnapur', 'Sundargarh'
  ],
  'Kerala': [
    'Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam',
    'Kottayam', 'Kozhikode', 'Malappuram', 'Palakkad', 'Pathanamthitta',
    'Thiruvananthapuram', 'Thrissur', 'Wayanad'
  ],
  'Assam': [
    'Baksa', 'Barpeta', 'Bongaigaon', 'Cachar', 'Charaideo', 'Chirang',
    'Darrang', 'Dhemaji', 'Dhubri', 'Dibrugarh', 'Dima Hasao', 'Goalpara',
    'Golaghat', 'Hailakandi', 'Hojai', 'Jorhat', 'Kamrup', 'Kamrup Metropolitan',
    'Karbi Anglong', 'Karimganj', 'Kokrajhar', 'Lakhimpur', 'Majuli',
    'Morigaon', 'Nagaon', 'Nalbari', 'Sivasagar', 'Sonitpur', 'Tinsukia'
  ],
  'Chhattisgarh': [
    'Balod', 'Baloda Bazar', 'Balrampur', 'Bastar', 'Bemetara', 'Bijapur',
    'Bilaspur', 'Dantewada', 'Dhamtari', 'Durg', 'Gariaband', 'Janjgir-Champa',
    'Jashpur', 'Kabirdham', 'Kanker', 'Kondagaon', 'Korba', 'Koriya',
    'Mahasamund', 'Mungeli', 'Narayanpur', 'Raigarh', 'Raipur', 'Rajnandgaon',
    'Sukma', 'Surajpur', 'Surguja'
  ],
  'Jharkhand': [
    'Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum',
    'Garhwa', 'Giridih', 'Godda', 'Gumla', 'Hazaribagh', 'Jamtara',
    'Khunti', 'Koderma', 'Latehar', 'Lohardaga', 'Pakur', 'Palamu',
    'Ramgarh', 'Ranchi', 'Sahebganj', 'Seraikela Kharsawan', 'Simdega', 'West Singhbhum'
  ],
  'Himachal Pradesh': [
    'Bilaspur', 'Chamba', 'Hamirpur', 'Kangra', 'Kinnaur', 'Kullu',
    'Lahaul and Spiti', 'Mandi', 'Shimla', 'Sirmaur', 'Solan', 'Una'
  ],
  'Uttarakhand': [
    'Almora', 'Bageshwar', 'Chamoli', 'Champawat', 'Dehradun', 'Haridwar',
    'Nainital', 'Pauri Garhwal', 'Pithoragarh', 'Rudraprayag',
    'Tehri Garhwal', 'Udham Singh Nagar', 'Uttarkashi'
  ]
};

/**
 * Return available districts for a given state name.
 */
function getDistrictsForState(stateName) {
  if (!stateName || typeof stateName !== 'string') return [];
  const normalized = stateName.trim();
  const matchKey = Object.keys(STATE_DISTRICTS).find(
    k => k.toLowerCase() === normalized.toLowerCase()
  );
  return matchKey ? STATE_DISTRICTS[matchKey] : [];
}

/**
 * Find the Indian state that contains a given district.
 */
function findStateForDistrict(districtName) {
  if (!districtName || typeof districtName !== 'string') return null;
  const target = districtName.trim().toLowerCase();
  for (const [st, districts] of Object.entries(STATE_DISTRICTS)) {
    for (const d of districts) {
      if (d.toLowerCase() === target) {
        return st;
      }
    }
  }
  return null;
}

/**
 * Standard Indian agricultural states
 */
const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal'
];

/**
 * Check whether the data.gov.in API key is configured in the environment.
 */
function getStatus() {
  const apiKey = (process.env.DATA_GOV_IN_API_KEY || '').trim();
  return {
    configured: Boolean(apiKey),
    provider: 'Open Government Data Platform India / AGMARKNET',
    resource_id: DATA_GOV_IN_RESOURCE_ID,
    source: 'data.gov.in',
    portal_url: 'https://data.gov.in',
    unit: '₹/Quintal (1 Quintal = 100 kg)',
    requires_key: true,
    message: apiKey
      ? 'data.gov.in AGMARKNET integration active and ready.'
      : 'DATA_GOV_IN_API_KEY is not configured in backend environment. Please set DATA_GOV_IN_API_KEY from https://data.gov.in to fetch live AGMARKNET mandi prices.'
  };
}

/**
 * Normalize an AGMARKNET raw record into standardized format.
 */
function normalizeRecord(r) {
  const minPrice = r.min_price !== undefined && r.min_price !== null && r.min_price !== '' ? Number(r.min_price) : null;
  const maxPrice = r.max_price !== undefined && r.max_price !== null && r.max_price !== '' ? Number(r.max_price) : null;
  const modalPrice = r.modal_price !== undefined && r.modal_price !== null && r.modal_price !== '' ? Number(r.modal_price) : null;

  let displayPrice = '--';
  if (modalPrice !== null && !isNaN(modalPrice)) {
    displayPrice = `₹${modalPrice.toLocaleString('en-IN')}`;
  } else if (minPrice !== null && !isNaN(minPrice)) {
    displayPrice = `₹${minPrice.toLocaleString('en-IN')}`;
  }

  return {
    commodity: r.commodity || 'Unknown',
    crop: r.commodity || 'Unknown',
    variety: r.variety || 'FAQ',
    grade: r.grade || 'FAQ',
    market: r.market || 'Regional Mandi',
    district: r.district || '',
    state: r.state || '',
    min_price: minPrice,
    max_price: maxPrice,
    modal_price: modalPrice,
    price: displayPrice,
    unit: 'per quintal',
    unit_symbol: '₹/Quintal',
    arrival_date: r.arrival_date || '',
    updatedAt: r.arrival_date || 'Live Mandi Report'
  };
}

/**
 * Fetch live Mandi prices from data.gov.in AGMARKNET resource.
 *
 * @param {object} params
 * @param {string} [params.state] - State filter (e.g. Maharashtra)
 * @param {string} [params.district] - District filter (e.g. Pune)
 * @param {string} [params.market] - Specific market filter
 * @param {string} [params.commodity] - Commodity filter (e.g. Tomato)
 * @param {string} [params.arrival_date] - Arrival date filter (e.g. 21/11/2026)
 * @param {number|string} [params.limit=50] - Result limit
 * @param {number|string} [params.offset=0] - Result offset
 * @returns {Promise<object>} normalized mandi prices response
 */
async function getMandiPrices({ state, district, market, commodity, arrival_date, limit = 50, offset = 0 } = {}) {
  const apiKey = (process.env.DATA_GOV_IN_API_KEY || '').trim();

  // If API key is not configured, reject with clear actionable reason
  if (!apiKey) {
    const error = new Error('DATA_GOV_IN_API_KEY is not configured in backend environment. Please set DATA_GOV_IN_API_KEY from https://data.gov.in to fetch live AGMARKNET mandi prices.');
    error.code = 'API_KEY_MISSING';
    error.statusCode = 503;
    error.resource_id = DATA_GOV_IN_RESOURCE_ID;
    error.portal_url = 'https://data.gov.in';
    throw error;
  }

  // Auto-resolve state from district if not explicitly provided
  if (district && !state) {
    state = findStateForDistrict(district) || state;
  }

  const parsedLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const parsedOffset = Math.max(Number(offset) || 0, 0);

  // Construct deterministic cache key
  const cacheKeyParts = [
    'mandi',
    (state || 'all').trim().toLowerCase().replace(/\s+/g, '_'),
    (district || 'all').trim().toLowerCase().replace(/\s+/g, '_'),
    (market || 'all').trim().toLowerCase().replace(/\s+/g, '_'),
    (commodity || 'all').trim().toLowerCase().replace(/\s+/g, '_'),
    (arrival_date || 'latest').trim().replace(/[\/\s]/g, '_'),
    parsedLimit,
    parsedOffset
  ];
  const cacheKey = cacheKeyParts.join(':');

  // Check cache — only return if it has actual records
  const cached = await cacheService.get(cacheKey);
  if (cached && Array.isArray(cached.records) && cached.records.length > 0) {
    return { ...cached, cached: true };
  }

  // Build query URL
  const url = new URL(DATA_GOV_IN_BASE_URL);
  url.searchParams.set('api-key', apiKey);
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', String(parsedLimit));
  url.searchParams.set('offset', String(parsedOffset));

  if (state && state.trim()) url.searchParams.set('filters[state]', state.trim());
  if (district && district.trim()) url.searchParams.set('filters[district]', district.trim());
  if (market && market.trim()) url.searchParams.set('filters[market]', market.trim());
  if (commodity && commodity.trim()) url.searchParams.set('filters[commodity]', commodity.trim());
  if (arrival_date && arrival_date.trim()) url.searchParams.set('filters[arrival_date]', arrival_date.trim());

  const res = await fetch(url.toString());
  if (!res.ok) {
    const errorBody = await res.text().catch(() => '');
    const err = new Error(`data.gov.in AGMARKNET API returned status ${res.status}: ${errorBody || res.statusText}`);
    err.statusCode = res.status === 401 || res.status === 403 ? 502 : res.status;
    throw err;
  }

  const data = await res.json();
  const rawRecords = Array.isArray(data.records) ? data.records : [];
  const normalizedRecords = rawRecords.map(normalizeRecord);

  // If live feed returns records, cache and return
  if (normalizedRecords.length > 0) {
    const responsePayload = {
      configured: true,
      total: typeof data.total === 'number' ? data.total : (data.count || normalizedRecords.length),
      count: normalizedRecords.length,
      limit: parsedLimit,
      offset: parsedOffset,
      records: normalizedRecords,
      items: normalizedRecords,
      filters: {
        state: state || null,
        district: district || null,
        market: market || null,
        commodity: commodity || null,
        arrival_date: arrival_date || null
      },
      source: 'data.gov.in / AGMARKNET',
      resource_id: DATA_GOV_IN_RESOURCE_ID,
      attribution: 'Data source: Open Government Data (OGD) Platform India / AGMARKNET (data.gov.in)',
      fetched_at: new Date().toISOString(),
      cached: false
    };

    // Cache for 2 hours
    await cacheService.set(cacheKey, responsePayload, CACHE_TTL_MINUTES);
    return responsePayload;
  }

  // Fallback: If 0 records returned by data.gov.in for today (e.g. weekend, APMC closure, roll-over),
  // search cache entries for recent reported arrivals for this commodity and district.
  const recentRecords = await cacheService.findRecentMandiRecords({ state, district, commodity });
  if (recentRecords && recentRecords.length > 0) {
    return {
      configured: true,
      total: recentRecords.length,
      count: Math.min(recentRecords.length, parsedLimit),
      limit: parsedLimit,
      offset: parsedOffset,
      records: recentRecords.slice(0, parsedLimit),
      items: recentRecords.slice(0, parsedLimit),
      filters: {
        state: state || null,
        district: district || null,
        market: market || null,
        commodity: commodity || null,
        arrival_date: arrival_date || null
      },
      source: 'data.gov.in / AGMARKNET',
      resource_id: DATA_GOV_IN_RESOURCE_ID,
      attribution: 'Data source: Open Government Data (OGD) Platform India / AGMARKNET (data.gov.in)',
      fetched_at: new Date().toISOString(),
      cached: true,
      isRecentArrivals: true,
      note: 'Latest reported arrivals from AGMARKNET on record'
    };
  }

  // No records available
  return {
    configured: true,
    total: 0,
    count: 0,
    limit: parsedLimit,
    offset: parsedOffset,
    records: [],
    items: [],
    filters: {
      state: state || null,
      district: district || null,
      market: market || null,
      commodity: commodity || null,
      arrival_date: arrival_date || null
    },
    message: `No mandi arrivals were reported for ${commodity || 'this commodity'} in ${district || state || 'the selected region'} on AGMARKNET.`,
    source: 'data.gov.in / AGMARKNET',
    resource_id: DATA_GOV_IN_RESOURCE_ID,
    attribution: 'Data source: Open Government Data (OGD) Platform India / AGMARKNET (data.gov.in)',
    fetched_at: new Date().toISOString(),
    cached: false
  };
}

module.exports = {
  getStatus,
  getMandiPrices,
  normalizeRecord,
  STANDARD_COMMODITIES,
  INDIAN_STATES,
  STATE_DISTRICTS,
  getDistrictsForState,
  findStateForDistrict,
  DATA_GOV_IN_RESOURCE_ID
};
