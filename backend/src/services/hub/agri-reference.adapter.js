/**
 * FarmSphere AI — Trusted Agricultural Reference Adapter
 *
 * Provides structured, source-backed agricultural guidance for topics that do not
 * have a live sensor/market feed (Diseases & Pests, Soil & Fertilizer, Irrigation,
 * Farming Practices, Harvesting & Storage).
 *
 * Rules:
 * - Every factual section carries explicit institutional source attribution.
 * - Never fabricates pesticide dosages, soil test measurements, or water availability.
 * - Clearly distinguishes missing farmer data from reference guidance.
 * - Recommends KVK / verified agronomist consultation when diagnostic certainty is low.
 */

const OFFICIAL_SOURCES = {
  icar: {
    name: 'ICAR (Indian Council of Agricultural Research)',
    url: 'https://icar.org.in',
    type: 'institutional_reference',
  },
  farmersPortal: {
    name: "Farmers' Portal — Ministry of Agriculture & Farmers Welfare",
    url: 'https://farmer.gov.in',
    type: 'government_reference',
  },
  soilHealthCard: {
    name: 'Soil Health Card Portal (DAC&FW)',
    url: 'https://soilhealth.dac.gov.in',
    type: 'government_reference',
  },
  kvk: {
    name: 'Krishi Vigyan Kendra (KVK) Network',
    url: 'https://kvk.icar.gov.in',
    type: 'extension_service',
  },
  ciphet: {
    name: 'ICAR-CIPHET (Post-Harvest Engineering & Technology)',
    url: 'https://ciphet.icar.gov.in',
    type: 'institutional_reference',
  },
  pmksy: {
    name: 'Pradhan Mantri Krishi Sinchayee Yojana (PMKSY)',
    url: 'https://pmksy.gov.in',
    type: 'government_reference',
  },
};

function getDiseaseGuidance({ crop, growthStage, district, state, symptoms }) {
  const cleanCrop = (crop || '').trim();
  const cleanSymptoms = (symptoms || '').trim();
  const lowerSymptoms = cleanSymptoms.toLowerCase();
  const locationLabel = [district, state].filter(Boolean).join(', ') || 'your region';

  const possibleIssues = [];
  if (lowerSymptoms.includes('curl') || lowerSymptoms.includes('whitefly') || lowerSymptoms.includes('mosaic')) {
    possibleIssues.push({
      name: 'Viral Leaf Curl / Sucking Pest Vector Complex',
      indicators: 'Upward/downward leaf curling, stunted new shoots, or whitefly/aphid presence under leaves.',
      prevention: 'Use yellow sticky traps for monitoring, remove severely infected plants early, and maintain weed-free field borders.',
    });
  }
  if (lowerSymptoms.includes('spot') || lowerSymptoms.includes('blight') || lowerSymptoms.includes('brown') || lowerSymptoms.includes('fung')) {
    possibleIssues.push({
      name: 'Fungal or Bacterial Leaf Spot / Blight',
      indicators: 'Water-soaked or concentric brown/black lesions on older or lower leaves, especially in humid weather.',
      prevention: 'Avoid overhead irrigation late in the day, improve plant spacing/airflow, and remove heavily blighted lower foliage.',
    });
  }
  if (lowerSymptoms.includes('yellow') || lowerSymptoms.includes('wilt') || lowerSymptoms.includes('droop')) {
    possibleIssues.push({
      name: 'Vascular Wilt, Root Stress, or Nutrient Deficiency',
      indicators: 'Yellowing or daytime wilting despite adequate soil moisture, or uniform chlorosis.',
      prevention: 'Check root zone drainage and stem base for discoloration before applying any foliar spray.',
    });
  }
  if (lowerSymptoms.includes('borer') || lowerSymptoms.includes('hole') || lowerSymptoms.includes('caterpillar') || lowerSymptoms.includes('worm')) {
    possibleIssues.push({
      name: 'Chewing Pest / Fruit or Stem Borer Activity',
      indicators: 'Visible holes in leaves, stems, or fruits, or frass near entry points.',
      prevention: 'Install pheromone traps for monitoring, hand-pick damaged fruits/shoots, and encourage natural predators.',
    });
  }

  if (possibleIssues.length === 0) {
    possibleIssues.push({
      name: 'Unclassified Crop Stress / Pest Symptom',
      indicators: `Reported symptoms in ${cleanCrop || 'crop'} (${growthStage || 'unspecified stage'}): "${cleanSymptoms || 'None specified'}".`,
      prevention: 'Inspect both upper and lower leaf surfaces, stem base, and root moisture across 5–10 plants in different parts of the field.',
    });
  }

  const missingData = [];
  if (!district && !state) missingData.push('District/State location not specified — regional pest alerts cannot be narrowed down.');
  if (!growthStage) missingData.push('Growth stage not specified.');

  return {
    title: `Crop Disease & Pest Guidance: ${cleanCrop || 'Selected Crop'}`,
    summary: `Symptom-based reference guidance for ${cleanCrop || 'your crop'} at the ${growthStage || 'current'} stage in ${locationLabel}. This is preliminary reference information, not a confirmed field or laboratory diagnosis.`,
    sections: [
      {
        heading: 'Possible Causes Based on Reported Symptoms',
        items: possibleIssues.map(
          (issue) => `${issue.name}: ${issue.indicators} Preventive action: ${issue.prevention}`
        ),
      },
      {
        heading: 'Safe Integrated Pest Management (IPM) Steps',
        items: [
          'Isolate and inspect affected patches before treating the entire field.',
          'Avoid mixing unverified chemical sprays; FarmSphere does not prescribe pesticide dosages without verified local diagnosis.',
          'Keep field bunds free of host weeds and avoid excess nitrogenous fertilizer during active infection.',
        ],
      },
      {
        heading: 'Recommended Next Action',
        items: [
          `Consult your nearest Krishi Vigyan Kendra (KVK) or a verified FarmSphere agronomist in ${locationLabel} with clear close-up photos of the leaf underside and stem.`,
        ],
      },
    ],
    cautions: [
      'Preliminary guidance only — visual or text symptom descriptions cannot confirm a specific pathogen or pest species.',
      'No chemical pesticide dosages are recommended here. Always follow CIB&RC label instructions and local KVK/SAU advisories.',
    ],
    assumptions: [
      `Crop: ${cleanCrop || 'Not specified'}`,
      `Growth stage: ${growthStage || 'Not specified'}`,
      `Location: ${locationLabel}`,
    ],
    missingData,
    sources: [
      { ...OFFICIAL_SOURCES.icar, status: 'reference', note: 'ICAR IPM & crop protection principles' },
      { ...OFFICIAL_SOURCES.kvk, status: 'reference', note: 'District-level diagnostic and extension support' },
    ],
  };
}

function getSoilGuidance({ crop, soilType, soilPh, npkStatus, district, state }) {
  const cleanCrop = (crop || '').trim() || 'your crop';
  const cleanPh = (soilPh || '').trim();
  const cleanNpk = (npkStatus || '').trim();
  const locationLabel = [district, state].filter(Boolean).join(', ') || 'your region';

  const parsedPh = cleanPh ? Number(cleanPh) : NaN;
  const phAssessment = [];
  if (!Number.isNaN(parsedPh) && parsedPh > 0 && parsedPh <= 14) {
    if (parsedPh < 5.5) {
      phAssessment.push(`Measured pH ${parsedPh} is strongly acidic. Nutrient availability (especially phosphorus) may be reduced; agricultural lime amendments are typically evaluated via a Soil Health Card.`);
    } else if (parsedPh <= 7.5) {
      phAssessment.push(`Measured pH ${parsedPh} is in the near-neutral optimal range (5.5–7.5) for most Indian field and horticultural crops.`);
    } else if (parsedPh <= 8.5) {
      phAssessment.push(`Measured pH ${parsedPh} is mildly alkaline. Micronutrients (zinc, iron) and organic matter management are important.`);
    } else {
      phAssessment.push(`Measured pH ${parsedPh} is strongly alkaline/sodic. Gypsum requirement and drainage should be verified by a soil testing laboratory.`);
    }
  } else {
    phAssessment.push('Soil pH was not provided. Exact acid/alkaline amendment advice requires a laboratory soil test.');
  }

  const missingData = [];
  if (!cleanPh) missingData.push('Soil pH measurement not provided.');
  if (!cleanNpk) missingData.push('N-P-K / Organic Carbon soil test values not provided — exact fertilizer quantities (kg/acre) cannot be safely prescribed without a Soil Health Card.');

  return {
    title: `Soil Health & Nutrient Guidance: ${cleanCrop}`,
    summary: `Reference soil management guidance for ${cleanCrop} in ${locationLabel}. Exact fertilizer dosages depend on your Soil Health Card report and crop target yield.`,
    sections: [
      {
        heading: 'Soil pH & Test Interpretation',
        items: [
          ...phAssessment,
          cleanNpk
            ? `Reported N-P-K / Organic Carbon status: ${cleanNpk}. Match basal and top-dressing splits to your crop's vegetative and flowering demand.`
            : 'No N-P-K laboratory values supplied. Avoid blanket over-application of urea or DAP.',
        ],
      },
      {
        heading: 'General Soil Health Practices',
        items: [
          'Incorporate well-decomposed Farmyard Manure (FYM) or compost before sowing to improve organic carbon and moisture retention.',
          'Split nitrogen applications across basal, active vegetative, and pre-flowering stages rather than applying all at once.',
          'Collect composite soil samples (15 cm depth from 6–8 spots) every 2–3 years for your official Soil Health Card.',
        ],
      },
    ],
    cautions: [
      'FarmSphere does not fabricate soil test values or prescribe exact kg/acre fertilizer doses without verified soil test data.',
    ],
    assumptions: [
      `Soil type: ${soilType || 'Not specified'}`,
      `Region: ${locationLabel}`,
    ],
    missingData,
    sources: [
      { ...OFFICIAL_SOURCES.soilHealthCard, status: 'reference', note: 'Soil Health Card nutrient & pH interpretation framework' },
      { ...OFFICIAL_SOURCES.icar, status: 'reference', note: 'Integrated Nutrient Management (INM) practices' },
    ],
  };
}

function getIrrigationGuidance({ crop, growthStage, irrigationMethod, district, state, weatherData }) {
  const cleanCrop = (crop || '').trim() || 'your crop';
  const locationLabel = [district, state].filter(Boolean).join(', ') || 'your region';
  const weatherItems = [];
  const missingData = [];

  if (weatherData && weatherData.available) {
    const rainProb = weatherData.daily?.[0]?.precipitation_probability;
    const rainSum = weatherData.daily?.[0]?.precipitation_sum;
    weatherItems.push(
      `Current weather in ${weatherData.location || locationLabel}: ${weatherData.temperature ?? '--'}°C, ${weatherData.condition || 'N/A'}, humidity ${weatherData.humidity ?? '--'}%.`
    );
    if (rainSum !== undefined && rainSum >= 5) {
      weatherItems.push(`Significant rainfall (${rainSum} mm) is forecast — consider delaying irrigation and checking field drainage.`);
    } else if (rainProb !== undefined) {
      weatherItems.push(`Today's precipitation probability: ${rainProb}%.`);
    }
  } else {
    missingData.push('Live local weather forecast was unavailable or location was not specified; schedule based on local soil moisture.');
  }

  return {
    title: `Irrigation & Water Management: ${cleanCrop}`,
    summary: `Practical water management guidance for ${cleanCrop} (${growthStage || 'general stage'}) using ${irrigationMethod || 'standard'} irrigation in ${locationLabel}.`,
    sections: [
      ...(weatherItems.length > 0 ? [{ heading: 'Weather & Rainfall Context', items: weatherItems }] : []),
      {
        heading: 'Practical Irrigation Guidance',
        items: [
          'Check soil moisture 10–15 cm below the surface before irrigating; irrigate only when the root zone begins to dry.',
          'Irrigate during early morning or late afternoon to minimize evaporation losses.',
          growthStage === 'flowering'
            ? 'Flowering and fruit-set is a moisture-sensitive stage — avoid severe water stress while preventing waterlogging.'
            : 'Avoid standing water in the root zone, especially in heavy clay or black cotton soils.',
        ],
      },
    ],
    cautions: [
      'No groundwater or canal availability sensors are connected; always verify actual water supply and soil moisture in your field.',
    ],
    assumptions: [
      `Crop: ${cleanCrop}`,
      `Growth stage: ${growthStage || 'Not specified'}`,
      `Irrigation method: ${irrigationMethod || 'Not specified'}`,
    ],
    missingData,
    sources: [
      ...(weatherData?.available
        ? [{ name: 'Open-Meteo Weather API', url: 'https://open-meteo.com', type: 'live_weather', status: 'live', fetchedAt: weatherData.fetched_at }]
        : []),
      { ...OFFICIAL_SOURCES.pmksy, status: 'reference', note: 'Micro-irrigation & water-use efficiency guidelines' },
    ],
  };
}

function getPracticesGuidance({ crop, state, focusArea }) {
  const cleanCrop = (crop || '').trim() || 'your crop';
  const region = state ? `${state}` : 'your region';
  const focus = focusArea || 'general';

  const sections = [
    {
      heading: 'Seed & Field Preparation',
      items: [
        `Select certified, disease-tolerant varieties recommended by the State Agricultural University (SAU) for ${region}.`,
        'Ensure well-levelled seedbed with good drainage channels prior to sowing or transplanting.',
      ],
    },
    {
      heading: 'Weed & Preventive Crop Management',
      items: [
        'Keep the crop weed-free during the critical first 25–45 days after sowing/transplanting through timely inter-cultivation or mulching.',
        'Practice crop rotation with legumes or non-host crops to break soil-borne pest and disease cycles.',
      ],
    },
  ];

  if (focus === 'ipm') {
    sections.push({
      heading: 'Preventive Pest Management',
      items: [
        'Scout 10–15 plants per acre twice weekly for early signs of sucking pests or leaf spots.',
        'Use border crops and sticky/pheromone traps for early monitoring before considering interventions.',
      ],
    });
  }

  return {
    title: `Cultivation & Farming Practices: ${cleanCrop}`,
    summary: `Source-backed cultivation overview for ${cleanCrop} in ${region} (focus: ${focus}).`,
    sections,
    cautions: [
      'Exact seed rates, spacing, and sowing dates vary by variety and agro-climatic zone; verify with your district KVK package of practices.',
    ],
    assumptions: [`Crop: ${cleanCrop}`, `Region: ${region}`, `Focus: ${focus}`],
    missingData: state ? [] : ['State/region not specified — guidance reflects general ICAR principles rather than zone-specific varieties.'],
    sources: [
      { ...OFFICIAL_SOURCES.farmersPortal, status: 'reference', note: 'Package of Practices for Indian crops' },
      { ...OFFICIAL_SOURCES.icar, status: 'reference', note: 'ICAR crop production & IPM guidelines' },
    ],
  };
}

function getHarvestGuidance({ crop, district, state, storageGoal }) {
  const cleanCrop = (crop || '').trim() || 'your crop';
  const locationLabel = [district, state].filter(Boolean).join(', ') || 'your region';
  const goal = storageGoal || 'short_term';

  return {
    title: `Harvesting & Post-Harvest Storage: ${cleanCrop}`,
    summary: `Post-harvest handling and storage checklist for ${cleanCrop} in ${locationLabel}.`,
    sections: [
      {
        heading: 'Harvesting Readiness & Handling',
        items: [
          'Harvest at physiological maturity during cool morning hours to reduce field heat and post-harvest spoilage.',
          'Sort and grade produce immediately after harvest; separate damaged, bruised, or diseased units to prevent rot spread.',
        ],
      },
      {
        heading: goal === 'immediate_sale' ? 'Mandi Preparation' : 'Storage & Moisture Safety',
        items:
          goal === 'immediate_sale'
            ? [
                'Use clean, ventilated crates or gunny bags to avoid crushing produce during transport.',
                'Check latest AGMARKNET mandi rates in nearby markets before dispatching.',
              ]
            : [
                'For grains/pulses, sun-dry to safe storage moisture levels (typically 10–12%) before bagging; never store damp grain in airtight containers.',
                'Store bags on wooden pallets away from damp walls and inspect periodically for storage pests or moisture buildup.',
              ],
      },
    ],
    cautions: [
      'Safe storage duration depends on crop perishability, ambient humidity, and cold-chain access.',
    ],
    assumptions: [`Crop: ${cleanCrop}`, `Location: ${locationLabel}`, `Plan: ${goal}`],
    missingData: [],
    sources: [
      { ...OFFICIAL_SOURCES.ciphet, status: 'reference', note: 'ICAR-CIPHET post-harvest handling and safe storage practices' },
      { ...OFFICIAL_SOURCES.farmersPortal, status: 'reference', note: 'Post-harvest grading and market readiness' },
    ],
  };
}

module.exports = {
  OFFICIAL_SOURCES,
  getDiseaseGuidance,
  getSoilGuidance,
  getIrrigationGuidance,
  getPracticesGuidance,
  getHarvestGuidance,
};
