/**
 * FarmSphere AI — State-Wise Data Coverage & Provenance Matrix
 *
 * Tracks honest availability status per State/UT across all 9 modules.
 * Never marks a state as covered merely because it appears in the dropdown.
 */

const { LGD_STATES_AND_UTS } = require('../location/lgd-master.service');
const { VERIFIED_SCHEMES_DATASET } = require('./schemes.dataset');
const { DOCUMENTED_CROPS } = require('./pan-india-knowledge.service');
const weatherService = require('../weather.service');

const COVERAGE_STATUS = {
  LIVE: 'live_available',
  OFFICIAL_REF: 'official_reference_available',
  VERIFIED_MANUAL: 'verified_manually',
  AWAITING: 'awaiting_verification',
  NOT_AVAILABLE: 'not_available',
  TEMP_UNAVAILABLE: 'temporarily_unavailable',
};

function hasWeatherDictionaryCoverage(stateName) {
  return Object.values(weatherService.INDIAN_DISTRICT_COORDINATES).some(
    (entry) => entry.state.toLowerCase() === stateName.toLowerCase()
  );
}

function hasStateSpecificScheme(stateName) {
  return VERIFIED_SCHEMES_DATASET.some(
    (s) =>
      s.jurisdiction_type === 'state' &&
      Array.isArray(s.applicable_states) &&
      s.applicable_states.some((st) => st.toLowerCase() === stateName.toLowerCase())
  );
}

function hasStateCropKnowledge(stateName) {
  return DOCUMENTED_CROPS.some((c) =>
    c.regions.some((r) => r.state.toLowerCase() === stateName.toLowerCase())
  );
}

function getStateCoverage(stateName) {
  const mandiConfigured = Boolean(process.env.DATA_GOV_IN_API_KEY);
  const hasWeatherCoords = hasWeatherDictionaryCoverage(stateName);
  const hasStateSchemes = hasStateSpecificScheme(stateName);
  const hasCropDocs = hasStateCropKnowledge(stateName);

  return {
    state: stateName,
    modules: {
      weather: hasWeatherCoords ? COVERAGE_STATUS.LIVE : COVERAGE_STATUS.OFFICIAL_REF,
      mandi: mandiConfigured ? COVERAGE_STATUS.LIVE : COVERAGE_STATUS.AWAITING,
      crops: hasCropDocs ? COVERAGE_STATUS.OFFICIAL_REF : COVERAGE_STATUS.AWAITING,
      diseases: COVERAGE_STATUS.OFFICIAL_REF,
      soil: COVERAGE_STATUS.OFFICIAL_REF,
      calendar: hasCropDocs ? COVERAGE_STATUS.OFFICIAL_REF : COVERAGE_STATUS.AWAITING,
      schemes: hasStateSchemes ? COVERAGE_STATUS.VERIFIED_MANUAL : COVERAGE_STATUS.AWAITING,
      kcc: COVERAGE_STATUS.NOT_AVAILABLE,
      consultants: COVERAGE_STATUS.AWAITING,
    },
    hasStateSpecificSchemes: hasStateSchemes,
    hasDocumentedCropProfiles: hasCropDocs,
  };
}

function getNationwideCoverageMatrix() {
  return {
    generatedAt: new Date().toISOString(),
    totalStatesAndUts: LGD_STATES_AND_UTS.length,
    states: LGD_STATES_AND_UTS.map((s) => ({
      code: s.code,
      isUt: s.isUt,
      ...getStateCoverage(s.name),
    })),
  };
}

module.exports = {
  COVERAGE_STATUS,
  getStateCoverage,
  getNationwideCoverageMatrix,
};
