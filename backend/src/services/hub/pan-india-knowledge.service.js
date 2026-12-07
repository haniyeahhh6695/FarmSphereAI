/**
 * FarmSphere AI — Pan-India State-Specific Crop & Agricultural Knowledge Repository
 *
 * Implements the 4-tier matching hierarchy:
 *   1. Exact district + crop match
 *   2. State + crop match
 *   3. State-level general agricultural guidance
 *   4. National guidance applicable to that crop or topic
 *
 * Never invents crop suitability claims from assumptions.
 */

const { normalizeDistrictCanonical } = require('../location/lgd-master.service');

const DOCUMENTED_CROPS = [
  {
    crop: 'Arecanut',
    scientificName: 'Areca catechu',
    regionalNames: { kn: 'ಅಡಿಕೆ (Adike)', ml: 'അടയ്ക്ക (Adakka)', hi: 'सुपारी (Supari)', mr: 'सुपारी' },
    regions: [
      {
        state: 'Karnataka',
        districts: ['Uttara Kannada', 'Dakshina Kannada', 'Udupi', 'Shivamogga', 'Chikkamagaluru', 'Tumakuru', 'Davanagere'],
        agroClimaticZone: 'Malnad, Coastal & Southern Transition Zones',
        seasons: ['Perennial (Planting: May–June / Sept–Oct)'],
        varieties: ['Mangala', 'Sumangala', 'Sreemangala', 'Mohitnagar', 'Thirthahalli Local'],
        sowingWindow: 'May–June (onset of monsoon) or September–October',
        harvestingWindow: 'November–March (depending on tender vs. ripe nut)',
        soil: 'Deep, well-drained laterite and red loamy soils (pH 5.5–7.0)',
        irrigation: 'Drip irrigation or basin irrigation during dry months (Nov–May); avoid waterlogging.',
        commonPestsDiseases: ['Koleroga (Mahali / Fruit Rot)', 'Yellow Leaf Disease', 'Spindle Bug', 'Root Grub'],
        source: 'ICAR-CPCRI (Central Plantation Crops Research Institute) & UAHS Shivamogga',
        sourceUrl: 'https://cpcri.icar.gov.in',
        lastVerifiedDate: '2026-11-01',
      },
      {
        state: 'Kerala',
        districts: ['Kasaragod', 'Kannur', 'Kozhikode', 'Malappuram', 'Wayanad', 'Thrissur'],
        agroClimaticZone: 'Humid Tropical Coastal & Midland',
        seasons: ['Perennial (Planting: May–June)'],
        varieties: ['Mangala', 'Sumangala', 'Sreemangala', 'Kasaragod Local'],
        sowingWindow: 'May–June',
        harvestingWindow: 'November–February',
        soil: 'Well-drained laterite and coastal alluvial soils',
        irrigation: 'Summer irrigation once in 4–7 days via drip or basin.',
        commonPestsDiseases: ['Mahali (Phytophthora Fruit Rot)', 'Bud Rot', 'Yellow Leaf Disease'],
        source: 'ICAR-CPCRI Kasaragod & Kerala Agricultural University',
        sourceUrl: 'https://cpcri.icar.gov.in',
        lastVerifiedDate: '2026-11-01',
      },
      {
        state: 'Assam',
        districts: ['Kamrup', 'Barpeta', 'Nalbari', 'Cachar', 'Sonitpur', 'Jorhat'],
        agroClimaticZone: 'Brahmaputra & Barak Valley',
        seasons: ['Perennial (Planting: April–June)'],
        varieties: ['Mohitnagar', 'Kahikuchi', 'Assam Local'],
        sowingWindow: 'April–June',
        harvestingWindow: 'December–March',
        soil: 'Deep well-drained alluvial and sandy loam soils',
        irrigation: 'Supplemental winter irrigation where dry spells occur.',
        commonPestsDiseases: ['Foot Rot (Anabe)', 'Bud Rot', 'Inflorescence Dieback'],
        source: 'Assam Agricultural University (AAU) & ICAR-CPCRI Kahikuchi',
        sourceUrl: 'https://cpcri.icar.gov.in',
        lastVerifiedDate: '2026-11-01',
      },
    ],
  },
  {
    crop: 'Paddy (Rice)',
    scientificName: 'Oryza sativa',
    regionalNames: { hi: 'धान (Dhan)', kn: 'ಭತ್ತ (Bhatta)', ta: 'நெல் (Nel)', bn: 'ধান', mr: 'भात', pa: 'ਝੋਨਾ' },
    regions: [
      {
        state: 'Punjab',
        districts: ['Ludhiana', 'Patiala', 'Sangrur', 'Amritsar', 'Jalandhar', 'Bathinda'],
        agroClimaticZone: 'Trans-Gangetic Plain',
        seasons: ['Kharif'],
        varieties: ['PR 126', 'PR 121', 'Pusa Basmati 1121', 'Pusa Basmati 1509'],
        sowingWindow: 'Nursery: May–June; Transplanting: mid-June onwards (per state water conservation dates)',
        harvestingWindow: 'October–November',
        soil: 'Clay loam to silty loam with good water-holding capacity',
        irrigation: 'Alternate Wetting and Drying (AWD) / tensiometer-guided irrigation to conserve groundwater.',
        commonPestsDiseases: ['Bacterial Leaf Blight', 'Sheath Blight', 'Brown Planthopper', 'Stem Borer'],
        source: 'Punjab Agricultural University (PAU) & ICAR-IIRR',
        sourceUrl: 'https://www.pau.edu',
        lastVerifiedDate: '2026-11-01',
      },
      {
        state: 'Karnataka',
        districts: ['Uttara Kannada', 'Dakshina Kannada', 'Udupi', 'Shivamogga', 'Mandya', 'Raichur', 'Ballari'],
        agroClimaticZone: 'Coastal, Malnad & Irrigated Command Areas',
        seasons: ['Kharif', 'Rabi / Summer'],
        varieties: ['Jaya', 'MO 4', 'Intan', 'Sona Masoori (BPT 5204)', 'MTU 1001'],
        sowingWindow: 'Kharif: June–July; Summer: December–January',
        harvestingWindow: 'Kharif: October–December; Summer: April–May',
        soil: 'Coastal sandy loam to command-area clay loam',
        irrigation: 'Maintain 2–5 cm shallow standing water during vegetative/reproductive stages; drain 10 days before harvest.',
        commonPestsDiseases: ['Rice Blast', 'Brown Spot', 'Yellow Stem Borer', 'Gall Midge'],
        source: 'UAS Bengaluru / UAS Raichur / UAHS Shivamogga',
        sourceUrl: 'https://icar-iirr.org',
        lastVerifiedDate: '2026-11-01',
      },
      {
        state: 'Assam',
        districts: ['Nagaon', 'Sonitpur', 'Lakhimpur', 'Barpeta', 'Jorhat'],
        agroClimaticZone: 'Lower & Upper Brahmaputra Valley',
        seasons: ['Sali (Winter/Kharif)', 'Ahu (Autumn)', 'Boro (Summer)'],
        varieties: ['Ranjit', 'Bahadur', 'Mahsuri', 'Swarna Sub-1 (flood-tolerant)'],
        sowingWindow: 'Sali: June–July; Boro: November–December',
        harvestingWindow: 'Sali: November–December; Boro: April–May',
        soil: 'Alluvial clay loam',
        irrigation: 'Rainfed in Sali; supplemental irrigation in Boro.',
        commonPestsDiseases: ['Rice Hispa', 'Stem Borer', 'Blast', 'Bacterial Blight'],
        source: 'Assam Agricultural University (AAU)',
        sourceUrl: 'https://icar.org.in',
        lastVerifiedDate: '2026-11-01',
      },
    ],
  },
  {
    crop: 'Wheat',
    scientificName: 'Triticum aestivum',
    regionalNames: { hi: 'गेहूँ (Gehun)', pa: 'ਕਣਕ', mr: 'गहू', gu: 'ઘઉં' },
    regions: [
      {
        state: 'Punjab',
        districts: ['Ludhiana', 'Patiala', 'Sangrur', 'Bathinda', 'Amritsar'],
        agroClimaticZone: 'Trans-Gangetic Plain',
        seasons: ['Rabi'],
        varieties: ['PBW 826', 'HD 3086', 'DBW 187', 'PBW 725'],
        sowingWindow: 'Late October to November',
        harvestingWindow: 'April',
        soil: 'Well-drained loam to clay loam',
        irrigation: '4–5 irrigations at critical stages (Crown Root Initiation 21 DAS, tillering, jointing, flowering, milk).',
        commonPestsDiseases: ['Yellow Rust (Stripe Rust)', 'Aphids', 'Loose Smut'],
        source: 'PAU Ludhiana & ICAR-IIWBR Karnal',
        sourceUrl: 'https://iiwbr.icar.gov.in',
        lastVerifiedDate: '2026-11-01',
      },
      {
        state: 'Haryana',
        districts: ['Karnal', 'Hisar', 'Sirsa', 'Kurukshetra', 'Panipat', 'Rohtak'],
        agroClimaticZone: 'Trans-Gangetic Plain',
        seasons: ['Rabi'],
        varieties: ['HD 2967', 'HD 3086', 'WH 1105', 'DBW 187', 'DBW 222'],
        sowingWindow: 'November 1 – November 25',
        harvestingWindow: 'April',
        soil: 'Alluvial loam to sandy loam',
        irrigation: 'CRI stage (20–25 DAS) is most critical; avoid terminal heat stress.',
        commonPestsDiseases: ['Yellow Rust', 'Karnal Bunt', 'Aphids'],
        source: 'ICAR-IIWBR Karnal & CCS HAU Hisar',
        sourceUrl: 'https://iiwbr.icar.gov.in',
        lastVerifiedDate: '2026-11-01',
      },
      {
        state: 'Madhya Pradesh',
        districts: ['Indore', 'Bhopal', 'Ujjain', 'Sagar', 'Sehore', 'Jabalpur'],
        agroClimaticZone: 'Malwa Plateau & Vindhya Plateau',
        seasons: ['Rabi'],
        varieties: ['HI 1544 (Purna)', 'MP 3336', 'GW 322', 'HD 2932'],
        sowingWindow: 'November',
        harvestingWindow: 'March–April',
        soil: 'Medium to deep black cotton soil (Vertisols)',
        irrigation: '3–5 irrigations depending on stored soil moisture.',
        commonPestsDiseases: ['Black/Brown Rust', 'Termites', 'Root Aphids'],
        source: 'ICAR-IARI Regional Station Indore & JNKVV',
        sourceUrl: 'https://icar.org.in',
        lastVerifiedDate: '2026-11-01',
      },
    ],
  },
  {
    crop: 'Onion',
    scientificName: 'Allium cepa',
    regionalNames: { mr: 'कांदा (Kanda)', hi: 'प्याज (Pyaz)', kn: 'ಈರುಳ್ಳಿ' },
    regions: [
      {
        state: 'Maharashtra',
        districts: ['Nashik', 'Pune', 'Ahmednagar', 'Solapur', 'Dhule', 'Jalgaon'],
        agroClimaticZone: 'Western Maharashtra Scarcity & Plain Zone',
        seasons: ['Kharif', 'Late Kharif (Rangda)', 'Rabi'],
        varieties: ['Bhima Super', 'Bhima Red', 'Bhima Shakti', 'N-2-4-1', 'Agrifound Light Red'],
        sowingWindow: 'Kharif: June–July; Rabi: November–December',
        harvestingWindow: 'Kharif: Oct–Nov; Rabi: March–May',
        soil: 'Well-drained sandy loam to medium black soil (pH 6.0–7.5)',
        irrigation: 'Drip or light frequent furrow irrigation; stop 10–15 days before harvest for curing.',
        commonPestsDiseases: ['Thrips', 'Purple Blotch', 'Stemphylium Blight', 'Anthracnose'],
        source: 'ICAR-DOGR (Directorate of Onion & Garlic Research, Rajgurunagar, Pune)',
        sourceUrl: 'https://dogr.icar.gov.in',
        lastVerifiedDate: '2026-11-01',
      },
    ],
  },
  {
    crop: 'Tomato',
    scientificName: 'Solanum lycopersicum',
    regionalNames: { hi: 'टमाटर', mr: 'टोमॅटो', kn: 'ಟೊಮೆಟೊ', te: 'టమోటా' },
    regions: [
      {
        state: 'Maharashtra',
        districts: ['Pune', 'Nashik', 'Satara', 'Sangli', 'Ahmednagar'],
        agroClimaticZone: 'Western Maharashtra & Sub-montane Zone',
        seasons: ['Kharif', 'Rabi', 'Summer'],
        varieties: ['Arka Rakshak', 'Arka Samrat', 'Phule Raja', 'Pusa Rohini'],
        sowingWindow: 'Kharif: June–July; Rabi: Oct–Nov',
        harvestingWindow: '65–80 days after transplanting',
        soil: 'Well-drained sandy loam to medium black soil (pH 6.0–7.0)',
        irrigation: 'Drip irrigation with plastic mulching reduces fruit rot and improves water efficiency.',
        commonPestsDiseases: ['Tomato Leaf Curl Virus (Whitefly)', 'Early Blight', 'Late Blight', 'Fruit Borer'],
        source: 'ICAR-IIHR Bengaluru & MPKV Rahuri',
        sourceUrl: 'https://iihr.res.in',
        lastVerifiedDate: '2026-11-01',
      },
      {
        state: 'Karnataka',
        districts: ['Kolar', 'Chikkaballapura', 'Bengaluru Rural', 'Belagavi', 'Haveri'],
        agroClimaticZone: 'Eastern & Northern Dry Zones',
        seasons: ['Kharif', 'Rabi', 'Summer'],
        varieties: ['Arka Rakshak (triple-disease resistant)', 'Arka Samrat', 'Arka Vikas'],
        sowingWindow: 'Year-round in irrigated tracts (peak: May–June & Oct–Nov)',
        harvestingWindow: '65–75 days after transplanting',
        soil: 'Red loamy well-drained soil',
        irrigation: 'Drip irrigation every 2–3 days based on crop stage and evaporation.',
        commonPestsDiseases: ['Leaf Curl Virus', 'Bacterial Wilt', 'Tuta absoluta (Pinworm)', 'Early Blight'],
        source: 'ICAR-IIHR Hesaraghatta, Bengaluru',
        sourceUrl: 'https://iihr.res.in',
        lastVerifiedDate: '2026-11-01',
      },
    ],
  },
  {
    crop: 'Cotton',
    scientificName: 'Gossypium hirsutum',
    regionalNames: { hi: 'कपास (Kapas)', mr: 'कापूस', gu: 'કપાસ', te: 'పత్తి' },
    regions: [
      {
        state: 'Gujarat',
        districts: ['Rajkot', 'Bhavnagar', 'Amreli', 'Surendranagar', 'Vadodara'],
        agroClimaticZone: 'Saurashtra & Middle Gujarat',
        seasons: ['Kharif'],
        varieties: ['G.Cot.Hy-12', 'G.Cot.Hy-14', 'Regional recommended Bt hybrids'],
        sowingWindow: 'June–July (after sufficient monsoon rain)',
        harvestingWindow: 'October–January (multiple pickings)',
        soil: 'Medium to deep black cotton soil',
        irrigation: 'Protective irrigation during flowering and boll formation if dry spell exceeds 15 days.',
        commonPestsDiseases: ['Pink Bollworm', 'Whitefly', 'Jassids', 'Cotton Leaf Curl'],
        source: 'ICAR-CICR & Junagadh / Anand Agricultural University',
        sourceUrl: 'https://cicr.org.in',
        lastVerifiedDate: '2026-11-01',
      },
      {
        state: 'Maharashtra',
        districts: ['Yavatmal', 'Amravati', 'Akola', 'Nagpur', 'Jalgaon', 'Nanded'],
        agroClimaticZone: 'Vidarbha & Marathwada',
        seasons: ['Kharif'],
        varieties: ['PKV Hy-2', 'NHH-44', 'State-approved hybrids'],
        sowingWindow: 'June 15 – July 15',
        harvestingWindow: 'October–January',
        soil: 'Medium to deep black Vertisols',
        irrigation: 'Mostly rainfed; supplemental drip irrigation increases boll retention.',
        commonPestsDiseases: ['Pink Bollworm', 'Sucking Pests (Aphids/Jassids)', 'Boll Rot'],
        source: 'ICAR-CICR Nagpur & PDKV Akola',
        sourceUrl: 'https://cicr.org.in',
        lastVerifiedDate: '2026-11-01',
      },
    ],
  },
  {
    crop: 'Bajra (Pearl Millet)',
    scientificName: 'Pennisetum glaucum',
    regionalNames: { hi: 'बाजरा (Bajra)', mr: 'बाजरी', gu: 'બાજરી', kn: 'ಸಜ್ಜೆ' },
    regions: [
      {
        state: 'Rajasthan',
        districts: ['Jodhpur', 'Barmer', 'Nagaur', 'Jaipur', 'Sikar', 'Bikaner'],
        agroClimaticZone: 'Arid & Semi-Arid Western Plains',
        seasons: ['Kharif'],
        varieties: ['HHB 67 Improved', 'RHB 173', 'RHB 177', 'MPMH 17'],
        sowingWindow: 'July (with onset of monsoon)',
        harvestingWindow: 'September–October',
        soil: 'Light sandy to sandy loam well-drained soils',
        irrigation: 'Predominantly rainfed; 1–2 life-saving irrigations if drought occurs at flowering.',
        commonPestsDiseases: ['Downy Mildew', 'Ergot', 'Smut', 'Shoot Fly'],
        source: 'ICAR-CAZRI Jodhpur & AICRP on Pearl Millet',
        sourceUrl: 'https://cazri.res.in',
        lastVerifiedDate: '2026-11-01',
      },
    ],
  },
];

/**
 * Retrieve regional crop knowledge using the strict 4-tier hierarchy:
 * 1. Exact district + crop match
 * 2. State + crop match
 * 3. State-level general agricultural guidance (other documented crops in that state)
 * 4. National guidance applicable to that crop
 */
function lookupRegionalCropKnowledge({ crop, state, district }) {
  const cleanCrop = String(crop || '').trim().toLowerCase().split('(')[0].trim();
  const cleanState = String(state || '').trim().toLowerCase();
  const canonicalDistrict = normalizeDistrictCanonical(district || '').toLowerCase();

  const cropEntry = cleanCrop
    ? DOCUMENTED_CROPS.find(
        (c) =>
          c.crop.toLowerCase().includes(cleanCrop) ||
          cleanCrop.includes(c.crop.toLowerCase().split('(')[0].trim())
      )
    : null;

  // Tier 1: Exact district + crop match
  if (cropEntry && cleanState && canonicalDistrict) {
    const exactRegion = cropEntry.regions.find(
      (r) =>
        r.state.toLowerCase() === cleanState &&
        r.districts.some((d) => d.toLowerCase() === canonicalDistrict)
    );
    if (exactRegion) {
      return {
        matchTier: 'district_and_crop',
        matchLabel: 'Exact District & Crop Match',
        crop: cropEntry.crop,
        scientificName: cropEntry.scientificName,
        regionalNames: cropEntry.regionalNames,
        regionData: exactRegion,
        regionalDocumented: true,
      };
    }
  }

  // Tier 2: State + crop match
  if (cropEntry && cleanState) {
    const stateRegion = cropEntry.regions.find((r) => r.state.toLowerCase() === cleanState);
    if (stateRegion) {
      return {
        matchTier: 'state_and_crop',
        matchLabel: 'State & Crop Match',
        crop: cropEntry.crop,
        scientificName: cropEntry.scientificName,
        regionalNames: cropEntry.regionalNames,
        regionData: stateRegion,
        regionalDocumented: true,
      };
    }
  }

  // Tier 3: State-level general documented crops (when crop wasn't documented in that state)
  if (cleanState) {
    const stateCrops = [];
    for (const c of DOCUMENTED_CROPS) {
      const reg = c.regions.find((r) => r.state.toLowerCase() === cleanState);
      if (reg) {
        stateCrops.push({ crop: c.crop, scientificName: c.scientificName, regionData: reg });
      }
    }
    if (stateCrops.length > 0 && !cropEntry) {
      return {
        matchTier: 'state_general',
        matchLabel: 'State-Level Documented Crops',
        stateCrops,
        regionalDocumented: true,
      };
    }
  }

  // Tier 4: National crop reference (crop documented in India, but not specifically for selected state)
  if (cropEntry) {
    return {
      matchTier: 'national_crop',
      matchLabel: 'National Crop Reference (Not Region-Specific)',
      crop: cropEntry.crop,
      scientificName: cropEntry.scientificName,
      regionalNames: cropEntry.regionalNames,
      regionData: cropEntry.regions[0],
      documentedStates: cropEntry.regions.map((r) => r.state),
      regionalDocumented: false,
    };
  }

  return {
    matchTier: 'none',
    matchLabel: 'No Documented Regional Match',
    regionalDocumented: false,
  };
}

module.exports = {
  DOCUMENTED_CROPS,
  lookupRegionalCropKnowledge,
};
