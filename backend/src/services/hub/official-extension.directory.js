/**
 * Official Agricultural Extension, KVK & State Agricultural University Support Directory
 *
 * Distinct from FarmSphere-verified individual consultants.
 * Contains only verifiable government extension portals, ICAR KVK network,
 * Kisan Call Centre, and State Agricultural Universities (SAUs).
 */

const NATIONAL_OFFICIAL_SUPPORT = [
  {
    id: 'ext-kcc',
    name: 'Kisan Call Centre (Government of India)',
    type: 'National Toll-Free Helpline',
    scope: 'All India',
    contact: '1800-180-1551 (Toll-Free, 6:00 AM – 10:00 PM)',
    url: 'https://mkisan.gov.in',
    description: 'Immediate agricultural advisory in regional languages across all Indian states.',
  },
  {
    id: 'ext-kvk',
    name: 'ICAR Krishi Vigyan Kendra (KVK) Network',
    type: 'District Agricultural Science Centre',
    scope: 'District-level across India',
    contact: 'Find your district KVK via official ICAR portal',
    url: 'https://kvk.icar.gov.in',
    description: 'District-level ICAR diagnostic, soil testing, and crop protection support.',
  },
];

const STATE_EXTENSION_SUPPORT = {
  Karnataka: [
    {
      id: 'ext-ka-raitamitra',
      name: 'Karnataka State Department of Agriculture (Raitha Samparka Kendra / Raita Mitra)',
      type: 'State Agriculture Department',
      scope: 'Karnataka (Hobli & Taluk RSKs)',
      contact: 'Official portal & local Raitha Samparka Kendra',
      url: 'https://raitamitra.karnataka.gov.in',
      description: 'District and hobli-level agricultural extension, seed/input advisories, and FRUITS support.',
    },
    {
      id: 'ext-ka-uahs',
      name: 'University of Agricultural & Horticultural Sciences (UAHS Shivamogga) / UAS Dharwad / UAS Bengaluru',
      type: 'State Agricultural University',
      scope: 'Karnataka',
      contact: 'Official SAU extension directorates',
      url: 'https://uahs.edu.in',
      description: 'Malnad, coastal (Uttara Kannada), and dry-zone crop research and KVK advisory network.',
    },
  ],
  Maharashtra: [
    {
      id: 'ext-mh-krishi',
      name: 'Department of Agriculture, Government of Maharashtra',
      type: 'State Agriculture Department',
      scope: 'Maharashtra',
      contact: 'Taluk Krishi Adhikari / MahaDBT Portal',
      url: 'https://krishi.maharashtra.gov.in',
      description: 'State crop advisories, pest surveillance, and MahaDBT extension support.',
    },
    {
      id: 'ext-mh-mpkv',
      name: 'Mahatma Phule Krishi Vidyapeeth (MPKV Rahuri) / Dr. PDKV Akola',
      type: 'State Agricultural University',
      scope: 'Maharashtra',
      contact: 'SAU Directorate of Extension Education',
      url: 'https://mpkv.ac.in',
      description: 'Regional crop management, horticulture, and plant protection guidance.',
    },
  ],
  Kerala: [
    {
      id: 'ext-kl-kau',
      name: 'Kerala Agricultural University (KAU) & Krishi Bhavan Network',
      type: 'State Agricultural University & Extension',
      scope: 'Kerala',
      contact: 'Local Panchayat Krishi Bhavan',
      url: 'https://kau.in',
      description: 'Plantation crops, paddy, and tropical pest management extension.',
    },
  ],
  Punjab: [
    {
      id: 'ext-pb-pau',
      name: 'Punjab Agricultural University (PAU Ludhiana)',
      type: 'State Agricultural University',
      scope: 'Punjab',
      contact: 'PAU Directorate of Extension Education / KVKs',
      url: 'https://www.pau.edu',
      description: 'Wheat, paddy, cotton, and soil/water conservation advisories.',
    },
  ],
  Haryana: [
    {
      id: 'ext-hr-hau',
      name: 'CCS Haryana Agricultural University (Hisar) & Haryana Agriculture Dept.',
      type: 'State Agricultural University & Extension',
      scope: 'Haryana',
      contact: 'District KVK / Agri Haryana Portal',
      url: 'https://agriharyana.gov.in',
      description: 'Rabi/Kharif crop protection and soil health extension services.',
    },
  ],
  Rajasthan: [
    {
      id: 'ext-rj-agri',
      name: 'Department of Agriculture, Government of Rajasthan & SKNAU Jobner',
      type: 'State Agriculture Department',
      scope: 'Rajasthan',
      contact: 'RajKisan Saathi / District Agriculture Office',
      url: 'https://agriculture.rajasthan.gov.in',
      description: 'Arid and semi-arid crop, water conservation, and pest advisories.',
    },
  ],
  'Tamil Nadu': [
    {
      id: 'ext-tn-tnau',
      name: 'Tamil Nadu Agricultural University (TNAU Coimbatore) Agritech Portal',
      type: 'State Agricultural University',
      scope: 'Tamil Nadu',
      contact: 'Local Agricultural Extension Centre / TNAU KVKs',
      url: 'https://agritech.tnau.ac.in',
      description: 'Crop production, IPM, and horticulture extension across Tamil Nadu.',
    },
  ],
  Assam: [
    {
      id: 'ext-as-aau',
      name: 'Assam Agricultural University (AAU Jorhat)',
      type: 'State Agricultural University',
      scope: 'Assam',
      contact: 'AAU Directorate of Extension Education / KVKs',
      url: 'https://www.aau.ac.in',
      description: 'Rice, plantation, and flood-resilient farming advisories.',
    },
  ],
  Gujarat: [
    {
      id: 'ext-gj-agri',
      name: 'Department of Agriculture, Gujarat (iKhedut) & Anand / Junagadh AUs',
      type: 'State Agriculture Department',
      scope: 'Gujarat',
      contact: 'iKhedut Portal / District KVKs',
      url: 'https://ikhedut.gujarat.gov.in',
      description: 'Cotton, groundnut, horticulture, and micro-irrigation extension.',
    },
  ],
};

function getOfficialExtensionSupport({ state, district } = {}) {
  const cleanState = String(state || '').trim();
  const matchedKey = Object.keys(STATE_EXTENSION_SUPPORT).find(
    (k) => k.toLowerCase() === cleanState.toLowerCase()
  );
  const stateContacts = matchedKey ? STATE_EXTENSION_SUPPORT[matchedKey] : [];

  return {
    districtNote: district
      ? `For district-level diagnostic help in ${district}${cleanState ? `, ${cleanState}` : ''}, contact your district Krishi Vigyan Kendra (KVK) via the ICAR portal.`
      : 'Contact your nearest district Krishi Vigyan Kendra (KVK) via the ICAR portal.',
    stateSupport: stateContacts,
    nationalSupport: NATIONAL_OFFICIAL_SUPPORT,
  };
}

module.exports = {
  NATIONAL_OFFICIAL_SUPPORT,
  STATE_EXTENSION_SUPPORT,
  getOfficialExtensionSupport,
};
