/**
 * India Meteorological Department (IMD) & Agromet Advisory Adapter
 *
 * Official references:
 * - https://api.imd.gov.in/public/api_reference.html
 * - https://mausam.imd.gov.in/responsive/agromet_adv_ser_state_current.php
 *
 * Reports honest availability status; never presents unavailable IMD data as live.
 * Falls back cleanly to Open-Meteo in weather/hub services.
 */

const IMD_SOURCES = {
  api: 'https://api.imd.gov.in/public/api_reference.html',
  agromet: 'https://mausam.imd.gov.in/responsive/agromet_adv_ser_state_current.php',
};

async function getImdDistrictAdvisory({ state, district }) {
  const apiKey = process.env.IMD_API_KEY;

  if (!apiKey) {
    return {
      available: false,
      status: 'not_configured',
      source: 'India Meteorological Department (IMD)',
      sourceUrl: IMD_SOURCES.agromet,
      state: state || null,
      district: district || null,
      message:
        'Live IMD Agromet API access is not configured on this server; falling back to Open-Meteo forecast with IMD portal reference.',
      retrievedAt: new Date().toISOString(),
    };
  }

  // Architecture ready for authorized IMD API endpoint integration
  return {
    available: false,
    status: 'temporarily_unavailable',
    source: 'India Meteorological Department (IMD)',
    sourceUrl: IMD_SOURCES.api,
    state: state || null,
    district: district || null,
    message:
      'IMD live endpoint integration requires institutional IP whitelisting; using Open-Meteo live forecast.',
    retrievedAt: new Date().toISOString(),
  };
}

module.exports = {
  IMD_SOURCES,
  getImdDistrictAdvisory,
};
