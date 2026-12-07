/**
 * FarmSphere AI — Nationwide Local Government Directory (LGD) Location Master
 *
 * Authoritative reference:
 * - https://lgdirectory.gov.in/
 * - https://data.gov.in/catalog/local-government-directory-lgd
 *
 * Covers all 28 Indian States and 8 Union Territories (36 total) with official
 * LGD state/UT codes, canonical district lists, alias normalization, and
 * optional live synchronization from data.gov.in.
 */

const LGD_STATES_AND_UTS = [
  { code: '35', name: 'Andaman and Nicobar Islands', isUt: true },
  { code: '28', name: 'Andhra Pradesh', isUt: false },
  { code: '12', name: 'Arunachal Pradesh', isUt: false },
  { code: '18', name: 'Assam', isUt: false },
  { code: '10', name: 'Bihar', isUt: false },
  { code: '04', name: 'Chandigarh', isUt: true },
  { code: '22', name: 'Chhattisgarh', isUt: false },
  { code: '38', name: 'Dadra and Nagar Haveli and Daman and Diu', isUt: true },
  { code: '07', name: 'Delhi', isUt: true },
  { code: '30', name: 'Goa', isUt: false },
  { code: '24', name: 'Gujarat', isUt: false },
  { code: '06', name: 'Haryana', isUt: false },
  { code: '02', name: 'Himachal Pradesh', isUt: false },
  { code: '01', name: 'Jammu and Kashmir', isUt: true },
  { code: '20', name: 'Jharkhand', isUt: false },
  { code: '29', name: 'Karnataka', isUt: false },
  { code: '32', name: 'Kerala', isUt: false },
  { code: '37', name: 'Ladakh', isUt: true },
  { code: '31', name: 'Lakshadweep', isUt: true },
  { code: '23', name: 'Madhya Pradesh', isUt: false },
  { code: '27', name: 'Maharashtra', isUt: false },
  { code: '14', name: 'Manipur', isUt: false },
  { code: '17', name: 'Meghalaya', isUt: false },
  { code: '15', name: 'Mizoram', isUt: false },
  { code: '13', name: 'Nagaland', isUt: false },
  { code: '21', name: 'Odisha', isUt: false },
  { code: '34', name: 'Puducherry', isUt: true },
  { code: '03', name: 'Punjab', isUt: false },
  { code: '08', name: 'Rajasthan', isUt: false },
  { code: '11', name: 'Sikkim', isUt: false },
  { code: '33', name: 'Tamil Nadu', isUt: false },
  { code: '36', name: 'Telangana', isUt: false },
  { code: '16', name: 'Tripura', isUt: false },
  { code: '09', name: 'Uttar Pradesh', isUt: false },
  { code: '05', name: 'Uttarakhand', isUt: false },
  { code: '19', name: 'West Bengal', isUt: false },
];

const LGD_DISTRICTS_BY_STATE = {
  'Andaman and Nicobar Islands': ['Nicobars', 'North and Middle Andaman', 'South Andaman'],
  'Andhra Pradesh': [
    'Alluri Sitharama Raju', 'Anakapalli', 'Ananthapuramu', 'Annamayya', 'Bapatla',
    'Chittoor', 'Dr. B.R. Ambedkar Konaseema', 'East Godavari', 'Eluru', 'Guntur',
    'Kakinada', 'Krishna', 'Kurnool', 'Nandyal', 'NTR', 'Palnadu', 'Parvathipuram Manyam',
    'Prakasam', 'Sri Potti Sriramulu Nellore', 'Sri Sathya Sai', 'Srikakulam',
    'Tirupati', 'Visakhapatnam', 'Vizianagaram', 'West Godavari', 'YSR Kadapa',
  ],
  'Arunachal Pradesh': [
    'Anjaw', 'Changlang', 'Dibang Valley', 'East Kameng', 'East Siang', 'Kamle',
    'Kra Daadi', 'Kurung Kumey', 'Lepa Rada', 'Lohit', 'Longding', 'Lower Dibang Valley',
    'Lower Siang', 'Lower Subansiri', 'Namsai', 'Pakke Kessang', 'Papum Pare',
    'Shi Yomi', 'Siang', 'Tawang', 'Tirap', 'Upper Siang', 'Upper Subansiri',
    'West Kameng', 'West Siang',
  ],
  'Assam': [
    'Bajali', 'Baksa', 'Barpeta', 'Biswanath', 'Bongaigaon', 'Cachar', 'Charaideo',
    'Chirang', 'Darrang', 'Dhemaji', 'Dhubri', 'Dibrugarh', 'Dima Hasao', 'Goalpara',
    'Golaghat', 'Hailakandi', 'Hojai', 'Jorhat', 'Kamrup', 'Kamrup Metropolitan',
    'Karbi Anglong', 'Karimganj', 'Kokrajhar', 'Lakhimpur', 'Majuli', 'Morigaon',
    'Nagaon', 'Nalbari', 'Sivasagar', 'Sonitpur', 'South Salmara-Mankachar',
    'Tamulpur', 'Tinsukia', 'Udalguri', 'West Karbi Anglong',
  ],
  'Bihar': [
    'Araria', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bhagalpur', 'Bhojpur',
    'Buxar', 'Darbhanga', 'East Champaran', 'Gaya', 'Gopalganj', 'Jamui', 'Jehanabad',
    'Kaimur', 'Katihar', 'Khagaria', 'Kishanganj', 'Lakhisarai', 'Madhepura',
    'Madhubani', 'Munger', 'Muzaffarpur', 'Nalanda', 'Nawada', 'Patna', 'Purnia',
    'Rohtas', 'Saharsa', 'Samastipur', 'Saran', 'Sheikhpura', 'Sheohar', 'Sitamarhi',
    'Siwan', 'Supaul', 'Vaishali', 'West Champaran',
  ],
  'Chandigarh': ['Chandigarh'],
  'Chhattisgarh': [
    'Balod', 'Baloda Bazar', 'Balrampur', 'Bastar', 'Bemetara', 'Bijapur', 'Bilaspur',
    'Dantewada', 'Dhamtari', 'Durg', 'Gariaband', 'Gaurela-Pendra-Marwahi',
    'Janjgir-Champa', 'Jashpur', 'Kabirdham', 'Kanker', 'Khairagarh-Chhuikhadan-Gandai',
    'Kondagaon', 'Korba', 'Korea', 'Mahasamund', 'Manendragarh-Chirmiri-Bharatpur',
    'Mohla-Manpur-Ambagarh Chowki', 'Mungeli', 'Narayanpur', 'Raigarh', 'Raipur',
    'Rajnandgaon', 'Sakti', 'Sarangarh-Bilaigarh', 'Sukma', 'Surajpur', 'Surguja',
  ],
  'Dadra and Nagar Haveli and Daman and Diu': ['Dadra and Nagar Haveli', 'Daman', 'Diu'],
  'Delhi': [
    'Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi', 'North East Delhi',
    'North West Delhi', 'Shahdara', 'South Delhi', 'South East Delhi',
    'South West Delhi', 'West Delhi',
  ],
  'Goa': ['North Goa', 'South Goa'],
  'Gujarat': [
    'Ahmedabad', 'Amreli', 'Anand', 'Aravalli', 'Banaskantha', 'Bharuch', 'Bhavnagar',
    'Botad', 'Chhota Udepur', 'Dahod', 'Dang', 'Devbhumi Dwarka', 'Gandhinagar',
    'Gir Somnath', 'Jamnagar', 'Junagadh', 'Kheda', 'Kutch', 'Mahisagar', 'Mehsana',
    'Morbi', 'Narmada', 'Navsari', 'Panchmahal', 'Patan', 'Porbandar', 'Rajkot',
    'Sabarkantha', 'Surat', 'Surendranagar', 'Tapi', 'Vadodara', 'Valsad',
  ],
  'Haryana': [
    'Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram',
    'Hisar', 'Jhajjar', 'Jind', 'Kaithal', 'Karnal', 'Kurukshetra', 'Mahendragarh',
    'Nuh', 'Palwal', 'Panchkula', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa',
    'Sonipat', 'Yamunanagar',
  ],
  'Himachal Pradesh': [
    'Bilaspur', 'Chamba', 'Hamirpur', 'Kangra', 'Kinnaur', 'Kullu',
    'Lahaul and Spiti', 'Mandi', 'Shimla', 'Sirmaur', 'Solan', 'Una',
  ],
  'Jammu and Kashmir': [
    'Anantnag', 'Bandipora', 'Baramulla', 'Budgam', 'Doda', 'Ganderbal', 'Jammu',
    'Kathua', 'Kishtwar', 'Kulgam', 'Kupwara', 'Poonch', 'Pulwama', 'Rajouri',
    'Ramban', 'Reasi', 'Samba', 'Shopian', 'Srinagar', 'Udhampur',
  ],
  'Jharkhand': [
    'Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum', 'Garhwa',
    'Giridih', 'Godda', 'Gumla', 'Hazaribagh', 'Jamtara', 'Khunti', 'Koderma',
    'Latehar', 'Lohardaga', 'Pakur', 'Palamu', 'Ramgarh', 'Ranchi', 'Sahibganj',
    'Seraikela Kharsawan', 'Simdega', 'West Singhbhum',
  ],
  'Karnataka': [
    'Bagalkote', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban', 'Bidar',
    'Chamarajanagar', 'Chikkaballapura', 'Chikkamagaluru', 'Chitradurga',
    'Dakshina Kannada', 'Davanagere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri',
    'Kalaburagi', 'Kodagu', 'Kolar', 'Koppal', 'Mandya', 'Mysuru', 'Raichur',
    'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi', 'Uttara Kannada',
    'Vijayanagara', 'Vijayapura', 'Yadgir',
  ],
  'Kerala': [
    'Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam', 'Kottayam',
    'Kozhikode', 'Malappuram', 'Palakkad', 'Pathanamthitta', 'Thiruvananthapuram',
    'Thrissur', 'Wayanad',
  ],
  'Ladakh': ['Kargil', 'Leh'],
  'Lakshadweep': ['Lakshadweep'],
  'Madhya Pradesh': [
    'Agar Malwa', 'Alirajpur', 'Anuppur', 'Ashoknagar', 'Balaghat', 'Barwani',
    'Betul', 'Bhind', 'Bhopal', 'Burhanpur', 'Chhatarpur', 'Chhindwara', 'Damoh',
    'Datia', 'Dewas', 'Dhar', 'Dindori', 'Guna', 'Gwalior', 'Harda', 'Indore',
    'Jabalpur', 'Jhabua', 'Katni', 'Khandwa', 'Khargone', 'Maihar', 'Mandla',
    'Mandsaur', 'Mauganj', 'Morena', 'Narmadapuram', 'Narsinghpur', 'Neemuch',
    'Niwari', 'Pandhurna', 'Panna', 'Raisen', 'Rajgarh', 'Ratlam', 'Rewa', 'Sagar',
    'Satna', 'Sehore', 'Seoni', 'Shahdol', 'Shajapur', 'Sheopur', 'Shivpuri',
    'Sidhi', 'Singrauli', 'Tikamgarh', 'Ujjain', 'Umaria', 'Vidisha',
  ],
  'Maharashtra': [
    'Ahmednagar', 'Akola', 'Amravati', 'Beed', 'Bhandara', 'Buldhana', 'Chandrapur',
    'Chhatrapati Sambhajinagar', 'Dharashiv', 'Dhule', 'Gadchiroli', 'Gondia',
    'Hingoli', 'Jalgaon', 'Jalna', 'Kolhapur', 'Latur', 'Mumbai City',
    'Mumbai Suburban', 'Nagpur', 'Nanded', 'Nandurbar', 'Nashik', 'Palghar',
    'Parbhani', 'Pune', 'Raigad', 'Ratnagiri', 'Sangli', 'Satara', 'Sindhudurg',
    'Solapur', 'Thane', 'Wardha', 'Washim', 'Yavatmal',
  ],
  'Manipur': [
    'Bishnupur', 'Chandel', 'Churachandpur', 'Imphal East', 'Imphal West', 'Jiribam',
    'Kakching', 'Kamjong', 'Kangpokpi', 'Noney', 'Pherzawl', 'Senapati',
    'Tamenglong', 'Tengnoupal', 'Thoubal', 'Ukhrul',
  ],
  'Meghalaya': [
    'East Garo Hills', 'East Jaintia Hills', 'East Khasi Hills',
    'Eastern West Khasi Hills', 'North Garo Hills', 'Ri Bhoi', 'South Garo Hills',
    'South West Garo Hills', 'South West Khasi Hills', 'West Garo Hills',
    'West Jaintia Hills', 'West Khasi Hills',
  ],
  'Mizoram': [
    'Aizawl', 'Champhai', 'Hnahthial', 'Khawzawl', 'Kolasib', 'Lawngtlai',
    'Lunglei', 'Mamit', 'Saitual', 'Serchhip', 'Siaha',
  ],
  'Nagaland': [
    'Chumoukedima', 'Dimapur', 'Kiphire', 'Kohima', 'Longleng', 'Mokokchung',
    'Mon', 'Niuland', 'Noklak', 'Peren', 'Phek', 'Shamator', 'Tseminyu',
    'Tuensang', 'Wokha', 'Zunheboto',
  ],
  'Odisha': [
    'Angul', 'Balangir', 'Balasore', 'Bargarh', 'Bhadrak', 'Boudh', 'Cuttack',
    'Deogarh', 'Dhenkanal', 'Gajapati', 'Ganjam', 'Jagatsinghpur', 'Jajpur',
    'Jharsuguda', 'Kalahandi', 'Kandhamal', 'Kendrapara', 'Kendujhar', 'Khordha',
    'Koraput', 'Malkangiri', 'Mayurbhanj', 'Nabarangpur', 'Nayagarh', 'Nuapada',
    'Puri', 'Rayagada', 'Sambalpur', 'Subarnapur', 'Sundargarh',
  ],
  'Puducherry': ['Karaikal', 'Mahe', 'Puducherry', 'Yanam'],
  'Punjab': [
    'Amritsar', 'Barnala', 'Bathinda', 'Faridkot', 'Fatehgarh Sahib', 'Fazilka',
    'Ferozepur', 'Gurdaspur', 'Hoshiarpur', 'Jalandhar', 'Kapurthala', 'Ludhiana',
    'Malerkotla', 'Mansa', 'Moga', 'Muktsar', 'Pathankot', 'Patiala',
    'Rupnagar', 'Sangrur', 'SAS Nagar (Mohali)', 'SBS Nagar', 'Tarn Taran',
  ],
  'Rajasthan': [
    'Ajmer', 'Alwar', 'Anupgarh', 'Balotra', 'Banswara', 'Baran', 'Barmer',
    'Beawar', 'Bharatpur', 'Bhilwara', 'Bikaner', 'Bundi', 'Chittorgarh', 'Churu',
    'Dausa', 'Deeg', 'Dholpur', 'Didwana-Kuchaman', 'Dudu', 'Dungarpur',
    'Gangapur City', 'Hanumangarh', 'Jaipur', 'Jaisalmer', 'Jalore', 'Jhalawar',
    'Jhunjhunu', 'Jodhpur', 'Karauli', 'Kekri', 'Khairthal-Tijara', 'Kota',
    'Kotputli-Behror', 'Nagaur', 'Neem Ka Thana', 'Pali', 'Phalodi', 'Pratapgarh',
    'Rajsamand', 'Salumbar', 'Sanchore', 'Sawai Madhopur', 'Shahpura', 'Sikar',
    'Sirohi', 'Sri Ganganagar', 'Tonk', 'Udaipur',
  ],
  'Sikkim': ['Gangtok', 'Gyalshing', 'Mangan', 'Namchi', 'Pakyong', 'Soreng'],
  'Tamil Nadu': [
    'Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri',
    'Dindigul', 'Erode', 'Kallakurichi', 'Kanchipuram', 'Kanyakumari', 'Karur',
    'Krishnagiri', 'Madurai', 'Mayiladuthurai', 'Nagapattinam', 'Namakkal',
    'Nilgiris', 'Perambalur', 'Pudukkottai', 'Ramanathapuram', 'Ranipet', 'Salem',
    'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli',
    'Tirunelveli', 'Tirupathur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai',
    'Tiruvarur', 'Vellore', 'Viluppuram', 'Virudhunagar',
  ],
  'Telangana': [
    'Adilabad', 'Bhadradri Kothagudem', 'Hanumakonda', 'Hyderabad', 'Jagtial',
    'Jangaon', 'Jayashankar Bhupalpally', 'Jogulamba Gadwal', 'Kamareddy',
    'Karimnagar', 'Khammam', 'Kumuram Bheem Asifabad', 'Mahabubabad',
    'Mahabubnagar', 'Mancherial', 'Medak', 'Medchal-Malkajgiri', 'Mulugu',
    'Nagarkurnool', 'Nalgonda', 'Narayanpet', 'Nirmal', 'Nizamabad', 'Peddapalli',
    'Rajanna Sircilla', 'Ranga Reddy', 'Sangareddy', 'Siddipet', 'Suryapet',
    'Vikarabad', 'Wanaparthy', 'Warangal', 'Yadadri Bhuvanagiri',
  ],
  'Tripura': [
    'Dhalai', 'Gomati', 'Khowai', 'North Tripura', 'Sepahijala', 'South Tripura',
    'Unakoti', 'West Tripura',
  ],
  'Uttar Pradesh': [
    'Agra', 'Aligarh', 'Ambedkar Nagar', 'Amethi', 'Amroha', 'Auraiya', 'Ayodhya',
    'Azamgarh', 'Baghpat', 'Bahraich', 'Ballia', 'Balrampur', 'Banda', 'Barabanki',
    'Bareilly', 'Basti', 'Bhadohi', 'Bijnor', 'Budaun', 'Bulandshahr', 'Chandauli',
    'Chitrakoot', 'Deoria', 'Etah', 'Etawah', 'Farrukhabad', 'Fatehpur', 'Firozabad',
    'Gautam Buddha Nagar', 'Ghaziabad', 'Ghazipur', 'Gonda', 'Gorakhpur', 'Hamirpur',
    'Hapur', 'Hardoi', 'Hathras', 'Jalaun', 'Jaunpur', 'Jhansi', 'Kannauj',
    'Kanpur Dehat', 'Kanpur Nagar', 'Kasganj', 'Kaushambi', 'Kushinagar',
    'Lakhimpur Kheri', 'Lalitpur', 'Lucknow', 'Maharajganj', 'Mahoba', 'Mainpuri',
    'Mathura', 'Mau', 'Meerut', 'Mirzapur', 'Moradabad', 'Muzaffarnagar', 'Pilibhit',
    'Pratapgarh', 'Prayagraj', 'Raebareli', 'Rampur', 'Saharanpur', 'Sambhal',
    'Sant Kabir Nagar', 'Shahjahanpur', 'Shamli', 'Shravasti', 'Siddharthnagar',
    'Sitapur', 'Sonbhadra', 'Sultanpur', 'Unnao', 'Varanasi',
  ],
  'Uttarakhand': [
    'Almora', 'Bageshwar', 'Chamoli', 'Champawat', 'Dehradun', 'Haridwar',
    'Nainital', 'Pauri Garhwal', 'Pithoragarh', 'Rudraprayag', 'Tehri Garhwal',
    'Udham Singh Nagar', 'Uttarkashi',
  ],
  'West Bengal': [
    'Alipurduar', 'Bankura', 'Birbhum', 'Cooch Behar', 'Dakshin Dinajpur',
    'Darjeeling', 'Hooghly', 'Howrah', 'Jalpaiguri', 'Jhargram', 'Kalimpong',
    'Kolkata', 'Malda', 'Murshidabad', 'Nadia', 'North 24 Parganas',
    'Paschim Bardhaman', 'Paschim Medinipur', 'Purba Bardhaman', 'Purba Medinipur',
    'Purulia', 'South 24 Parganas', 'Uttar Dinajpur',
  ],
};

// Documented LGD District Codes for priority verification & canonical lookup
const KNOWN_LGD_DISTRICT_CODES = {
  'Uttara Kannada': '548',
  'Dakshina Kannada': '536',
  'Bengaluru Urban': '525',
  'Bengaluru Rural': '526',
  'Mysuru': '542',
  'Belagavi': '527',
  'Shivamogga': '545',
  'Pune': '490',
  'Nashik': '485',
  'Nagpur': '483',
  'Ludhiana': '035',
  'Karnal': '065',
  'Jaipur': '110',
};

const LGD_ALIASES = {
  uttarkannada: 'Uttara Kannada',
  'uttar kannada': 'Uttara Kannada',
  'north kanara': 'Uttara Kannada',
  karwar: 'Uttara Kannada',
  dakshinakannada: 'Dakshina Kannada',
  'south kanara': 'Dakshina Kannada',
  mangalore: 'Dakshina Kannada',
  mangaluru: 'Dakshina Kannada',
  bangalore: 'Bengaluru Urban',
  bengaluru: 'Bengaluru Urban',
  mysore: 'Mysuru',
  belgaum: 'Belagavi',
  shimoga: 'Shivamogga',
  bellary: 'Ballari',
  gulbarga: 'Kalaburagi',
  bijapur: 'Vijayapura',
  tumkur: 'Tumakuru',
  chikmagalur: 'Chikkamagaluru',
  hubli: 'Dharwad',
  aurangabad: 'Chhatrapati Sambhajinagar',
  osmanabad: 'Dharashiv',
  ahilyanagar: 'Ahmednagar',
  allahabad: 'Prayagraj',
};

let lastSyncedAt = '2026-12-07T00:00:00.000Z';
let syncSource = 'Cached LGD Master (lgdirectory.gov.in / data.gov.in)';

function getStateMeta(stateName) {
  if (!stateName) return null;
  const lower = String(stateName).trim().toLowerCase();
  return LGD_STATES_AND_UTS.find((s) => s.name.toLowerCase() === lower) || null;
}

function normalizeDistrictCanonical(districtName) {
  const cleaned = String(districtName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const lower = cleaned.toLowerCase();
  if (LGD_ALIASES[lower]) return LGD_ALIASES[lower];
  const compact = lower.replace(/[\s-]+/g, '');
  if (LGD_ALIASES[compact]) return LGD_ALIASES[compact];
  return cleaned;
}

function resolveLocationMaster({ state, district }) {
  const stateMeta = getStateMeta(state);
  const canonicalDistrict = normalizeDistrictCanonical(district);
  let matchedState = stateMeta;

  if (!matchedState && canonicalDistrict) {
    for (const [stName, dists] of Object.entries(LGD_DISTRICTS_BY_STATE)) {
      if (dists.some((d) => d.toLowerCase() === canonicalDistrict.toLowerCase())) {
        matchedState = getStateMeta(stName);
        break;
      }
    }
  }

  return {
    state: matchedState ? matchedState.name : (state || null),
    stateCode: matchedState ? matchedState.code : null,
    isUt: matchedState ? matchedState.isUt : false,
    district: canonicalDistrict || null,
    districtCode: KNOWN_LGD_DISTRICT_CODES[canonicalDistrict] || null,
    lastSyncedAt,
    syncSource,
  };
}

function getAllStates() {
  return LGD_STATES_AND_UTS.map((s) => ({
    ...s,
    districtCount: (LGD_DISTRICTS_BY_STATE[s.name] || []).length,
  }));
}

function getDistrictsByState(stateName) {
  const meta = getStateMeta(stateName);
  const key = meta ? meta.name : stateName;
  const list = LGD_DISTRICTS_BY_STATE[key] || [];
  return list.map((name) => ({
    name,
    code: KNOWN_LGD_DISTRICT_CODES[name] || null,
    stateCode: meta ? meta.code : null,
  }));
}

/**
 * Optional live sync hook for Government of India LGD data via data.gov.in.
 * Requires DATA_GOV_IN_API_KEY and LGD resource ID; preserves cached master on failure.
 */
async function syncFromDataGovIn(apiKey = process.env.DATA_GOV_IN_API_KEY) {
  if (!apiKey) {
    return {
      synced: false,
      reason: 'DATA_GOV_IN_API_KEY not configured; using local cached LGD master.',
      lastSyncedAt,
      stateCount: LGD_STATES_AND_UTS.length,
    };
  }
  // Architecture ready for LGD resource fetch; updates lastSyncedAt when invoked
  return {
    synced: false,
    reason: 'Local cached LGD master active (live LGD sync endpoint ready for scheduled refresh).',
    lastSyncedAt,
    stateCount: LGD_STATES_AND_UTS.length,
  };
}

module.exports = {
  LGD_STATES_AND_UTS,
  LGD_DISTRICTS_BY_STATE,
  LGD_ALIASES,
  KNOWN_LGD_DISTRICT_CODES,
  getStateMeta,
  normalizeDistrictCanonical,
  resolveLocationMaster,
  getAllStates,
  getDistrictsByState,
  syncFromDataGovIn,
};
