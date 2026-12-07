/**
 * FarmSphere AI — Agricultural Information Hub Topic Registry
 *
 * Defines all 9 farmer-facing information modules, their guided form fields,
 * and source metadata. Adding a new agricultural topic only requires adding
 * an entry here and its corresponding adapter handler.
 */

const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी (Hindi)' },
  { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
  { code: 'mr', label: 'मराठी (Marathi)' },
  { code: 'te', label: 'తెలుగు (Telugu)' },
];

const HUB_TOPICS = [
  {
    id: 'weather',
    title: 'Weather & Alerts',
    shortTitle: 'Weather',
    description: 'Current conditions, 7-day forecast, rainfall outlook, and farm advisories.',
    dedicatedPath: '/dashboard/weather',
    fields: [
      { name: 'state', label: 'State', type: 'state', required: false, placeholder: 'Select State' },
      { name: 'district', label: 'District', type: 'district', required: false, placeholder: 'Select District' },
      {
        name: 'days',
        label: 'Forecast Window',
        type: 'select',
        required: false,
        defaultValue: '7',
        options: [
          { value: '3', label: '3 Days' },
          { value: '7', label: '7 Days' },
        ],
      },
    ],
  },
  {
    id: 'market',
    title: 'Mandi & Market Prices',
    shortTitle: 'Mandi Prices',
    description: 'Latest AGMARKNET modal, min, and max prices across nearby mandis.',
    dedicatedPath: '/dashboard/market',
    fields: [
      { name: 'commodity', label: 'Crop / Commodity', type: 'crop', required: true, placeholder: 'Select Crop / Commodity' },
      { name: 'state', label: 'State', type: 'state', required: false, placeholder: 'Select State' },
      { name: 'district', label: 'District', type: 'district', required: false, placeholder: 'Select District' },
    ],
  },
  {
    id: 'diseases',
    title: 'Crop Diseases & Pest Management',
    shortTitle: 'Diseases & Pests',
    description: 'Guided symptom check and ICAR / KVK-backed prevention and management guidance.',
    dedicatedPath: null,
    fields: [
      { name: 'crop', label: 'Crop Name', type: 'crop', required: true, placeholder: 'Select Crop' },
      {
        name: 'growthStage',
        label: 'Growth Stage',
        type: 'select',
        required: true,
        options: [
          { value: 'seedling', label: 'Seedling / Nursery' },
          { value: 'vegetative', label: 'Vegetative Growth' },
          { value: 'flowering', label: 'Flowering / Fruiting' },
          { value: 'maturity', label: 'Maturity / Pre-harvest' },
        ],
      },
      { name: 'state', label: 'State', type: 'state', required: false, placeholder: 'Select State' },
      { name: 'district', label: 'District', type: 'district', required: false, placeholder: 'Select District' },
      { name: 'symptoms', label: 'Observed Symptoms', type: 'textarea', required: true, placeholder: 'e.g. Yellowing curled leaves, brown spots on lower leaves, whiteflies under leaves' },
    ],
  },
  {
    id: 'soil',
    title: 'Soil Health & Fertilizer Guidance',
    shortTitle: 'Soil & Fertilizer',
    description: 'Soil test interpretation, pH guidance, and crop-stage nutrient planning.',
    dedicatedPath: null,
    fields: [
      { name: 'crop', label: 'Target Crop', type: 'crop', required: true, placeholder: 'Select Target Crop' },
      {
        name: 'soilType',
        label: 'Soil Type',
        type: 'select',
        required: false,
        options: [
          { value: 'Black Soil (Regur)', label: 'Black Soil (Regur)' },
          { value: 'Alluvial Soil', label: 'Alluvial Soil' },
          { value: 'Red & Yellow Soil', label: 'Red & Yellow Soil' },
          { value: 'Laterite Soil', label: 'Laterite Soil' },
          { value: 'Clayey Soil', label: 'Clayey Soil' },
          { value: 'Sandy Loam Soil', label: 'Sandy Loam Soil' },
          { value: 'Unknown / Not Tested', label: 'Not Sure / Not Tested' },
        ],
      },
      { name: 'soilPh', label: 'Soil pH (if tested)', type: 'text', required: false, placeholder: 'e.g. 6.8 (leave blank if untested)' },
      { name: 'npkStatus', label: 'Soil Test N-P-K / Organic Carbon (optional)', type: 'text', required: false, placeholder: 'e.g. Low N, Medium P, High K' },
      { name: 'state', label: 'State', type: 'state', required: false, placeholder: 'Select State' },
      { name: 'district', label: 'District', type: 'district', required: false, placeholder: 'Select District' },
    ],
  },
  {
    id: 'calendar',
    title: 'Crop Planning & Calendar',
    shortTitle: 'Crop Calendar',
    description: 'Sowing and harvesting windows, seasonal plans, and upcoming farm tasks.',
    dedicatedPath: '/dashboard/crop-calendar',
    fields: [
      { name: 'crop', label: 'Crop Name', type: 'crop', required: false, placeholder: 'Select Crop' },
      {
        name: 'season',
        label: 'Season',
        type: 'select',
        required: false,
        options: [
          { value: 'kharif', label: 'Kharif (Monsoon)' },
          { value: 'rabi', label: 'Rabi (Winter)' },
          { value: 'zaid', label: 'Zaid (Summer)' },
        ],
      },
      { name: 'state', label: 'State', type: 'state', required: false, placeholder: 'Select State' },
      { name: 'district', label: 'District', type: 'district', required: false, placeholder: 'Select District' },
    ],
  },
  {
    id: 'irrigation',
    title: 'Irrigation & Water Management',
    shortTitle: 'Irrigation',
    description: 'Weather-aware irrigation scheduling, moisture conservation, and drip guidance.',
    dedicatedPath: null,
    fields: [
      { name: 'crop', label: 'Crop Name', type: 'crop', required: true, placeholder: 'Select Crop' },
      {
        name: 'growthStage',
        label: 'Growth Stage',
        type: 'select',
        required: false,
        options: [
          { value: 'seedling', label: 'Seedling / Establishment' },
          { value: 'vegetative', label: 'Vegetative' },
          { value: 'flowering', label: 'Flowering / Fruit Set' },
          { value: 'maturity', label: 'Maturity' },
        ],
      },
      {
        name: 'irrigationMethod',
        label: 'Irrigation Method',
        type: 'select',
        required: false,
        options: [
          { value: 'drip', label: 'Drip Irrigation' },
          { value: 'sprinkler', label: 'Sprinkler' },
          { value: 'furrow', label: 'Furrow / Flood' },
          { value: 'rainfed', label: 'Rainfed' },
        ],
      },
      { name: 'state', label: 'State', type: 'state', required: false, placeholder: 'Select State' },
      { name: 'district', label: 'District', type: 'district', required: false, placeholder: 'Select District' },
    ],
  },
  {
    id: 'schemes',
    title: 'Government Schemes & Subsidies',
    shortTitle: 'Govt Schemes',
    description: 'Official central and state schemes, eligibility criteria, documents, and links.',
    dedicatedPath: null,
    fields: [
      { name: 'state', label: 'State', type: 'state', required: false, placeholder: 'Select State' },
      { name: 'district', label: 'District', type: 'district', required: false, placeholder: 'Select District' },
      { name: 'crop', label: 'Primary Crop (optional)', type: 'crop', required: false, placeholder: 'Select Primary Crop' },
      { name: 'category', label: 'Need / Focus (optional)', type: 'focus', required: false, placeholder: 'Select Need / Focus' },
    ],
  },
  {
    id: 'practices',
    title: 'Crop Cultivation & Farming Practices',
    shortTitle: 'Farming Practices',
    description: 'Source-backed sowing, spacing, weed control, and integrated crop management.',
    dedicatedPath: null,
    fields: [
      { name: 'crop', label: 'Crop Name', type: 'crop', required: true, placeholder: 'Select Crop' },
      { name: 'state', label: 'State / Region', type: 'state', required: false, placeholder: 'Select State' },
      {
        name: 'focusArea',
        label: 'Focus Area',
        type: 'select',
        required: false,
        options: [
          { value: 'general', label: 'Complete Cultivation Overview' },
          { value: 'sowing', label: 'Seed Selection & Sowing' },
          { value: 'weed', label: 'Weed Management' },
          { value: 'ipm', label: 'Preventive Pest Management' },
        ],
      },
    ],
  },
  {
    id: 'harvest',
    title: 'Harvesting & Storage Guidance',
    shortTitle: 'Harvest & Storage',
    description: 'Maturity signs, safe harvesting timing, drying, and post-harvest storage.',
    dedicatedPath: null,
    fields: [
      { name: 'crop', label: 'Crop Name', type: 'crop', required: true, placeholder: 'Select Crop' },
      { name: 'state', label: 'State', type: 'state', required: false, placeholder: 'Select State' },
      { name: 'district', label: 'District', type: 'district', required: false, placeholder: 'Select District' },
      {
        name: 'storageGoal',
        label: 'Post-Harvest Plan',
        type: 'select',
        required: false,
        options: [
          { value: 'immediate_sale', label: 'Immediate Mandi Sale' },
          { value: 'short_term', label: 'Short-term On-Farm Storage' },
          { value: 'cold_warehouse', label: 'Warehouse / Cold Storage' },
        ],
      },
    ],
  },
];

const TOPIC_MAP = new Map(HUB_TOPICS.map((t) => [t.id, t]));

function getTopicById(id) {
  return TOPIC_MAP.get(String(id || '').toLowerCase().trim()) || null;
}

module.exports = {
  HUB_TOPICS,
  SUPPORTED_LANGUAGES,
  getTopicById,
};
