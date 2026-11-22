"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShoppingBasket,
  Search,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Calendar,
  MapPin,
  Info,
  ShieldCheck,
  Filter,
  ChevronDown,
  X,
  Check
} from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

/**
 * Official Indian State-to-Districts fallback mapping
 * Ensures instant, reliable district combobox options under all network conditions.
 */
const STATE_DISTRICTS_FALLBACK: Record<string, string[]> = {
  Karnataka: [
    "Bagalkote", "Ballari", "Belagavi", "Bengaluru Rural", "Bengaluru Urban",
    "Bidar", "Chamarajanagar", "Chikkaballapura", "Chikkamagaluru", "Chitradurga",
    "Dakshina Kannada", "Davanagere", "Dharwad", "Gadag", "Hassan",
    "Haveri", "Kalaburagi", "Kodagu", "Kolar", "Koppal",
    "Mandya", "Mysuru", "Raichur", "Ramanagara", "Shivamogga",
    "Tumakuru", "Udupi", "Uttara Kannada", "Vijayanagara", "Vijayapura", "Yadgir"
  ],
  Maharashtra: [
    "Ahmednagar", "Akola", "Amravati", "Beed", "Bhandara", "Buldhana",
    "Chandrapur", "Chhatrapati Sambhajinagar", "Dhule", "Gadchiroli", "Gondia",
    "Hingoli", "Jalgaon", "Jalna", "Kolhapur", "Latur", "Mumbai City",
    "Mumbai Suburban", "Nagpur", "Nanded", "Nandurbar", "Nashik", "Dharashiv",
    "Palghar", "Parbhani", "Pune", "Raigad", "Ratnagiri", "Sangli", "Satara",
    "Sindhudurg", "Solapur", "Thane", "Wardha", "Washim", "Yavatmal"
  ],
  Gujarat: [
    "Ahmedabad", "Amreli", "Anand", "Aravalli", "Banaskantha", "Bharuch",
    "Bhavnagar", "Botad", "Chhota Udepur", "Dahod", "Dang", "Devbhumi Dwarka",
    "Gandhinagar", "Gir Somnath", "Jamnagar", "Junagadh", "Kheda", "Kutch",
    "Mahisagar", "Mehsana", "Morbi", "Narmada", "Navsari", "Panchmahal",
    "Patan", "Porbandar", "Rajkot", "Sabarkantha", "Surat", "Surendranagar",
    "Tapi", "Vadodara", "Valsad"
  ],
  Punjab: [
    "Amritsar", "Barnala", "Bathinda", "Faridkot", "Fatehgarh Sahib", "Fazilka",
    "Ferozepur", "Gurdaspur", "Hoshiarpur", "Jalandhar", "Kapurthala", "Ludhiana",
    "Malerkotla", "Mansa", "Moga", "Muktsar", "Pathankot", "Patiala",
    "Rupnagar", "SAS Nagar (Mohali)", "Sangrur", "SBS Nagar", "Tarn Taran"
  ],
  Haryana: [
    "Ambala", "Bhiwani", "Charkhi Dadri", "Faridabad", "Fatehabad", "Gurugram",
    "Hisar", "Jhajjar", "Jind", "Kaithal", "Karnal", "Kurukshetra", "Mahendragarh",
    "Nuh", "Palwal", "Panchkula", "Panipat", "Rewari", "Rohtak", "Sirsa",
    "Sonipat", "Yamunanagar"
  ],
  "Uttar Pradesh": [
    "Agra", "Aligarh", "Ambedkar Nagar", "Amethi", "Amroha", "Auraiya", "Ayodhya",
    "Azamgarh", "Baghpat", "Bahraich", "Ballia", "Balrampur", "Banda", "Barabanki",
    "Bareilly", "Basti", "Bhadohi", "Bijnor", "Budaun", "Bulandshahr", "Chandauli",
    "Chitrakoot", "Deoria", "Etah", "Etawah", "Farrukhabad", "Fatehpur", "Firozabad",
    "Gautam Buddha Nagar", "Ghaziabad", "Ghazipur", "Gonda", "Gorakhpur", "Hamirpur",
    "Hapur", "Hardoi", "Hathras", "Jalaun", "Jaunpur", "Jhansi", "Kannauj",
    "Kanpur Dehat", "Kanpur Nagar", "Kasganj", "Kaushambi", "Kushinagar", "Lakhimpur Kheri",
    "Lalitpur", "Lucknow", "Maharajganj", "Mahoba", "Mainpuri", "Mathura", "Mau",
    "Meerut", "Mirzapur", "Moradabad", "Muzaffarnagar", "Pilibhit", "Pratapgarh",
    "Prayagraj", "Raebareli", "Rampur", "Saharanpur", "Sambhal", "Sant Kabir Nagar",
    "Shahjahanpur", "Shamli", "Shravasti", "Siddharthnagar", "Sitapur", "Sonbhadra",
    "Sultanpur", "Unnao", "Varanasi"
  ],
  "Madhya Pradesh": [
    "Agar Malwa", "Alirajpur", "Anuppur", "Ashoknagar", "Balaghat", "Barwani",
    "Betul", "Bhind", "Bhopal", "Burhanpur", "Chhatarpur", "Chhindwara",
    "Damoh", "Datia", "Dewas", "Dhar", "Dindori", "Guna", "Gwalior", "Harda",
    "Indore", "Jabalpur", "Jhabua", "Katni", "Khandwa", "Khargone", "Mandla",
    "Mandsaur", "Morena", "Narsinghpur", "Neemuch", "Niwari", "Narmadapuram",
    "Panna", "Raisen", "Rajgarh", "Ratlam", "Rewa", "Sagar", "Satna",
    "Sehore", "Seoni", "Shahdol", "Shajapur", "Sheopur", "Shivpuri",
    "Sidhi", "Singrauli", "Tikamgarh", "Ujjain", "Umaria", "Vidisha"
  ],
  Rajasthan: [
    "Ajmer", "Alwar", "Banswara", "Baran", "Barmer", "Bharatpur", "Bhilwara",
    "Bikaner", "Bundi", "Chittorgarh", "Churu", "Dausa", "Dholpur", "Dungarpur",
    "Hanumangarh", "Jaipur", "Jaisalmer", "Jalore", "Jhalawar", "Jhunjhunu",
    "Jodhpur", "Karauli", "Kota", "Nagaur", "Pali", "Pratapgarh", "Rajsamand",
    "Sawai Madhopur", "Sikar", "Sirohi", "Sri Ganganagar", "Tonk", "Udaipur"
  ],
  "Andhra Pradesh": [
    "Anakapalli", "Ananthapuramu", "Annamayya", "Bapatla", "Chittoor",
    "East Godavari", "Eluru", "Guntur", "Kakinada", "Krishna", "Kurnool",
    "Nandyal", "NTR", "Palnadu", "Prakasam", "Srikakulam", "Nellore",
    "Tirupati", "Visakhapatnam", "Vizianagaram", "West Godavari", "YSR Kadapa"
  ],
  Telangana: [
    "Adilabad", "Bhadradri Kothagudem", "Hyderabad", "Jagtial", "Jangaon",
    "Jayashankar Bhupalpally", "Jogulamba Gadwal", "Kamareddy", "Karimnagar",
    "Khammam", "Mahabubabad", "Mahabubnagar", "Mancherial", "Medak",
    "Medchal-Malkajgiri", "Nalgonda", "Nizamabad", "Peddapalli", "Rajanna Sircilla",
    "Ranga Reddy", "Sangareddy", "Siddipet", "Suryapet", "Vikarabad", "Warangal"
  ],
  "Tamil Nadu": [
    "Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore",
    "Dharmapuri", "Dindigul", "Erode", "Kallakurichi", "Kanchipuram",
    "Kanyakumari", "Karur", "Krishnagiri", "Madurai", "Nagapattinam",
    "Namakkal", "Nilgiris", "Perambalur", "Pudukkottai", "Ramanathapuram",
    "Ranipet", "Salem", "Sivaganga", "Tenkasi", "Thanjavur", "Theni",
    "Thoothukudi", "Tiruchirappalli", "Tirunelveli", "Tirupathur", "Tiruppur",
    "Tiruvallur", "Tiruvannamalai", "Tiruvarur", "Vellore", "Viluppuram", "Virudhunagar"
  ],
  Bihar: [
    "Araria", "Arwal", "Aurangabad", "Banka", "Begusarai", "Bhagalpur",
    "Bhojpur", "Buxar", "Darbhanga", "East Champaran", "Gaya", "Gopalganj",
    "Jamui", "Jehanabad", "Kaimur", "Katihar", "Khagaria", "Kishanganj",
    "Lakhisarai", "Madhepura", "Madhubani", "Munger", "Muzaffarpur",
    "Nalanda", "Nawada", "Patna", "Purnia", "Rohtas", "Saharsa",
    "Samastipur", "Saran", "Sheikhpura", "Sheohar", "Sitamarhi",
    "Siwan", "Supaul", "Vaishali", "West Champaran"
  ],
  "West Bengal": [
    "Alipurduar", "Bankura", "Birbhum", "Cooch Behar", "Dakshin Dinajpur",
    "Darjeeling", "Hooghly", "Howrah", "Jalpaiguri", "Jhargram", "Kalimpong",
    "Kolkata", "Malda", "Murshidabad", "Nadia", "North 24 Parganas",
    "Paschim Bardhaman", "Paschim Medinipur", "Purba Bardhaman",
    "Purba Medinipur", "Purulia", "South 24 Parganas", "Uttar Dinajpur"
  ],
  Odisha: [
    "Angul", "Balangir", "Balasore", "Bargarh", "Bhadrak", "Boudh",
    "Cuttack", "Deogarh", "Dhenkanal", "Gajapati", "Ganjam", "Jagatsinghpur",
    "Jajpur", "Jharsuguda", "Kalahandi", "Kandhamal", "Kendrapara",
    "Kendujhar", "Khordha", "Koraput", "Malkangiri", "Mayurbhanj",
    "Nabarangpur", "Nayagarh", "Nuapada", "Puri", "Rayagada",
    "Sambalpur", "Subarnapur", "Sundargarh"
  ],
  Kerala: [
    "Alappuzha", "Ernakulam", "Idukki", "Kannur", "Kasaragod", "Kollam",
    "Kottayam", "Kozhikode", "Malappuram", "Palakkad", "Pathanamthitta",
    "Thiruvananthapuram", "Thrissur", "Wayanad"
  ],
  Assam: [
    "Baksa", "Barpeta", "Bongaigaon", "Cachar", "Charaideo", "Chirang",
    "Darrang", "Dhemaji", "Dhubri", "Dibrugarh", "Dima Hasao", "Goalpara",
    "Golaghat", "Hailakandi", "Hojai", "Jorhat", "Kamrup", "Kamrup Metropolitan",
    "Karbi Anglong", "Karimganj", "Kokrajhar", "Lakhimpur", "Majuli",
    "Morigaon", "Nagaon", "Nalbari", "Sivasagar", "Sonitpur", "Tinsukia"
  ],
  Chhattisgarh: [
    "Balod", "Baloda Bazar", "Balrampur", "Bastar", "Bemetara", "Bijapur",
    "Bilaspur", "Dantewada", "Dhamtari", "Durg", "Gariaband", "Janjgir-Champa",
    "Jashpur", "Kabirdham", "Kanker", "Kondagaon", "Korba", "Koriya",
    "Mahasamund", "Mungeli", "Narayanpur", "Raigarh", "Raipur", "Rajnandgaon",
    "Sukma", "Surajpur", "Surguja"
  ],
  Jharkhand: [
    "Bokaro", "Chatra", "Deoghar", "Dhanbad", "Dumka", "East Singhbhum",
    "Garhwa", "Giridih", "Godda", "Gumla", "Hazaribagh", "Jamtara",
    "Khunti", "Koderma", "Latehar", "Lohardaga", "Pakur", "Palamu",
    "Ramgarh", "Ranchi", "Sahebganj", "Seraikela Kharsawan", "Simdega", "West Singhbhum"
  ],
  "Himachal Pradesh": [
    "Bilaspur", "Chamba", "Hamirpur", "Kangra", "Kinnaur", "Kullu",
    "Lahaul and Spiti", "Mandi", "Shimla", "Sirmaur", "Solan", "Una"
  ],
  Uttarakhand: [
    "Almora", "Bageshwar", "Chamoli", "Champawat", "Dehradun", "Haridwar",
    "Nainital", "Pauri Garhwal", "Pithoragarh", "Rudraprayag",
    "Tehri Garhwal", "Udham Singh Nagar", "Uttarkashi"
  ]
};

type MandiPriceRecord = {
  commodity: string;
  crop: string;
  variety: string;
  grade: string;
  market: string;
  district: string;
  state: string;
  min_price: number | null;
  max_price: number | null;
  modal_price: number | null;
  price: string;
  unit: string;
  unit_symbol: string;
  arrival_date: string;
  updatedAt: string;
};

type MarketApiResponse = {
  configured: boolean;
  total: number;
  count: number;
  limit: number;
  offset: number;
  records: MandiPriceRecord[];
  items?: MandiPriceRecord[];
  filters?: {
    state: string | null;
    district: string | null;
    market: string | null;
    commodity: string | null;
    arrival_date: string | null;
  };
  source: string;
  resource_id: string;
  attribution: string;
  fetched_at: string;
  cached?: boolean;
};

interface DistrictComboboxProps {
  selectedState: string;
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
  availableDistricts: string[];
}

/**
 * Expandable, searchable Combobox dropdown for APMC District selection.
 * Supports outside-click closing, keyboard navigation (ArrowUp, ArrowDown, Enter, Escape),
 * live filtering, clear button, and smooth Framer Motion transitions.
 */
function DistrictCombobox({
  selectedState,
  selectedDistrict,
  onSelectDistrict,
  availableDistricts
}: DistrictComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Filter districts based on search query
  const filteredDistricts = useMemo(() => {
    if (!searchQuery.trim()) return availableDistricts;
    const q = searchQuery.toLowerCase().trim();
    return availableDistricts.filter((d) => d.toLowerCase().includes(q));
  }, [availableDistricts, searchQuery]);

  // When opening, autofocus the search input and reset highlighted index
  useEffect(() => {
    if (isOpen) {
      setHighlightedIndex(0);
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    } else {
      setSearchQuery("");
      setHighlightedIndex(-1);
    }
  }, [isOpen]);

  // Combined options: index 0 is "All Districts", followed by filteredDistricts
  const allOptions = useMemo(() => {
    if (!selectedState) return [];
    return ["", ...filteredDistricts]; // "" represents All Districts
  }, [selectedState, filteredDistricts]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev < allOptions.length - 1 ? prev + 1 : 0
        );
        break;
      case "ArrowUp":
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev > 0 ? prev - 1 : allOptions.length - 1
        );
        break;
      case "Enter":
        e.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < allOptions.length) {
          const selected = allOptions[highlightedIndex];
          onSelectDistrict(selected);
          setIsOpen(false);
        }
        break;
      case "Escape":
        e.preventDefault();
        setIsOpen(false);
        break;
      case "Tab":
        setIsOpen(false);
        break;
    }
  };

  // Scroll highlighted item into view
  useEffect(() => {
    if (isOpen && listRef.current && highlightedIndex >= 0) {
      const highlightedEl = listRef.current.children[highlightedIndex] as HTMLElement;
      if (highlightedEl) {
        highlightedEl.scrollIntoView({ block: "nearest" });
      }
    }
  }, [highlightedIndex, isOpen]);

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectDistrict("");
    setSearchQuery("");
  };

  return (
    <div ref={containerRef} className="relative w-full" onKeyDown={handleKeyDown}>
      {/* Combobox Trigger Field */}
      <div
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        tabIndex={0}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border bg-white/80 px-3 py-2 text-xs shadow-inner transition hover:border-[#16591B]/40 focus:border-[#16591B]/60 focus:outline-none focus:ring-2 focus:ring-[#1DE527]/20 ${
          isOpen ? "border-[#16591B]/50 ring-2 ring-[#1DE527]/20" : "border-[#16591B]/15"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <MapPin
            size={16}
            className={`shrink-0 ${
              selectedDistrict ? "text-[#16591B]" : "text-[#52715A]"
            }`}
          />
          <span
            className={`truncate ${
              selectedDistrict
                ? "font-semibold text-[#12351A]"
                : "text-[#52715A]/70"
            }`}
          >
            {selectedDistrict
              ? selectedDistrict
              : selectedState
              ? "All Districts (or Search)"
              : "Select State First"}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 text-[#52715A]">
          {selectedDistrict && (
            <button
              type="button"
              onClick={handleClear}
              title="Clear district filter"
              className="rounded-full p-0.5 transition hover:bg-black/5 hover:text-[#12351A]"
            >
              <X size={13} />
            </button>
          )}
          <ChevronDown
            size={14}
            className={`transition-transform duration-200 ${
              isOpen ? "rotate-180 text-[#16591B]" : ""
            }`}
          />
        </div>
      </div>

      {/* Dropdown Floating Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="absolute left-0 right-0 top-full mt-1.5 z-50 flex flex-col overflow-hidden rounded-2xl border border-white/80 bg-white/95 p-2 shadow-2xl backdrop-blur-2xl"
          >
            {!selectedState ? (
              <div className="p-3 text-center text-xs text-[#52715A]">
                <MapPin size={20} className="mx-auto mb-1.5 text-[#52715A]/60" />
                <p className="font-semibold text-[#12351A]">Select a State First</p>
                <p className="mt-0.5 text-[11px] text-[#52715A]">
                  Choose a state in the filter to view its official APMC agricultural districts.
                </p>
              </div>
            ) : (
              <>
                {/* Search Box Header */}
                <div className="relative mb-2 flex items-center rounded-lg border border-[#16591B]/20 bg-white/90 px-2.5 py-1.5 shadow-inner">
                  <Search size={14} className="mr-1.5 shrink-0 text-[#52715A]" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${availableDistricts.length} districts in ${selectedState}...`}
                    className="w-full bg-transparent text-xs text-[#12351A] outline-none placeholder:text-[#52715A]/60"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="text-[#52715A] hover:text-[#12351A]"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* District Options List */}
                <div
                  ref={listRef}
                  role="listbox"
                  className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5 text-xs"
                >
                  {/* Option: All Districts */}
                  <div
                    role="option"
                    aria-selected={selectedDistrict === ""}
                    onClick={() => {
                      onSelectDistrict("");
                      setIsOpen(false);
                    }}
                    className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 transition ${
                      highlightedIndex === 0
                        ? "bg-[#1DE527]/20 font-semibold text-[#16591B]"
                        : "text-[#12351A] hover:bg-[#16591B]/5"
                    }`}
                  >
                    <span>All Districts</span>
                    {selectedDistrict === "" && (
                      <Check size={14} className="text-[#16591B]" />
                    )}
                  </div>

                  {filteredDistricts.length === 0 ? (
                    <div className="p-3 text-center text-xs text-[#52715A]">
                      <p>No districts match &ldquo;{searchQuery}&rdquo;</p>
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="mt-1 font-semibold text-[#16591B] underline hover:text-[#12351A]"
                      >
                        Clear search
                      </button>
                    </div>
                  ) : (
                    filteredDistricts.map((district, idx) => {
                      const optionIndex = idx + 1; // offset because index 0 is "All Districts"
                      const isSelected = selectedDistrict === district;
                      const isHighlighted = highlightedIndex === optionIndex;

                      return (
                        <div
                          key={district}
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => setHighlightedIndex(optionIndex)}
                          onClick={() => {
                            onSelectDistrict(district);
                            setIsOpen(false);
                          }}
                          className={`flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 transition ${
                            isHighlighted
                              ? "bg-[#1DE527]/20 font-semibold text-[#16591B]"
                              : isSelected
                              ? "bg-[#16591B]/10 font-bold text-[#16591B]"
                              : "text-[#12351A] hover:bg-[#16591B]/5"
                          }`}
                        >
                          <span>{district}</span>
                          {isSelected && (
                            <Check size={14} className="text-[#16591B]" />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function MarketPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);
  const [configMessage, setConfigMessage] = useState<string>("");
  const [records, setRecords] = useState<MandiPriceRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [attribution, setAttribution] = useState<string>(
    "Data source: Open Government Data (OGD) Platform India / AGMARKNET (data.gov.in)"
  );
  const [lastFetched, setLastFetched] = useState<string | null>(null);

  // Filters
  const [searchCommodity, setSearchCommodity] = useState("");
  const [selectedState, setSelectedState] = useState("");
  const [selectedDistrict, setSelectedDistrict] = useState("");
  const [availableCommodities, setAvailableCommodities] = useState<string[]>([]);
  const [availableStates, setAvailableStates] = useState<string[]>([]);
  const [stateDistrictsMap, setStateDistrictsMap] = useState<Record<string, string[]>>(
    STATE_DISTRICTS_FALLBACK
  );

  // Load available commodities, states, and state-district mapping
  useEffect(() => {
    async function loadFilterOptions() {
      try {
        const res = await fetch(`${API_URL}/api/market/commodities`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.commodities)) setAvailableCommodities(data.commodities);
          if (Array.isArray(data.states)) setAvailableStates(data.states);
          if (data.stateDistricts && typeof data.stateDistricts === "object") {
            setStateDistrictsMap((prev) => ({ ...prev, ...data.stateDistricts }));
          }
        }
      } catch {
        // Fallback filter list remains active from STATE_DISTRICTS_FALLBACK
      }
    }
    loadFilterOptions();
  }, []);

  // Compute available districts for the currently selected state
  const currentDistricts = useMemo(() => {
    if (!selectedState) return [];
    return stateDistrictsMap[selectedState] || STATE_DISTRICTS_FALLBACK[selectedState] || [];
  }, [selectedState, stateDistrictsMap]);

  // Handle state change: update state and clear selected district
  const handleStateChange = (newState: string) => {
    setSelectedState(newState);
    setSelectedDistrict(""); // Reset district filter when state changes
  };

  // Fetch prices from backend
  const fetchMarketPrices = useCallback(async () => {
    try {
      const url = new URL(`${API_URL}/api/market`);
      if (searchCommodity.trim()) url.searchParams.set("commodity", searchCommodity.trim());
      if (selectedState.trim()) url.searchParams.set("state", selectedState.trim());
      if (selectedDistrict.trim()) url.searchParams.set("district", selectedDistrict.trim());

      const res = await fetch(url.toString());
      const data = await res.json();

      if (res.status === 503 || data.configured === false) {
        setIsConfigured(false);
        setConfigMessage(
          data.error ||
            "DATA_GOV_IN_API_KEY is not configured in backend environment. Please set DATA_GOV_IN_API_KEY from https://data.gov.in to fetch live AGMARKNET mandi prices."
        );
        setRecords([]);
      } else if (res.ok) {
        const responseData = data as MarketApiResponse;
        setIsConfigured(true);
        setRecords(responseData.records || responseData.items || []);
        setTotalCount(responseData.total || (responseData.records || []).length);
        if (responseData.attribution) setAttribution(responseData.attribution);
        if (responseData.fetched_at) setLastFetched(responseData.fetched_at);
      } else {
        setIsConfigured(false);
        setConfigMessage(data.error || data.details || "Failed to load market data.");
        setRecords([]);
      }
    } catch {
      setIsConfigured(false);
      setConfigMessage("Backend market price service is unreachable.");
      setRecords([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [searchCommodity, selectedState, selectedDistrict]);

  useEffect(() => {
    setLoading(true);
    fetchMarketPrices();
  }, [fetchMarketPrices]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchMarketPrices();
  };

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    fetchMarketPrices();
  };

  return (
    <DashboardLayout pageTitle="Mandi Prices & Market Trends">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header Hero */}
        <div className="flex flex-col gap-4 rounded-[2rem] bg-gradient-to-r from-[#12351A] via-[#16591B] to-[#1c6822] p-6 text-white shadow-xl sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1DE527]">
              <ShoppingBasket size={14} /> National Mandi Network
            </div>
            <h2 className="mt-1 text-2xl font-bold">Government Mandi Rates</h2>
            <p className="mt-1 text-xs text-white/75">
              Daily wholesale agricultural produce prices from official APMC mandis via AGMARKNET.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/20 active:scale-95 disabled:opacity-50"
            >
              <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
              {refreshing ? "Updating..." : "Refresh Prices"}
            </button>
          </div>
        </div>

        {/* Integration Status Notice when API Key is missing */}
        {!loading && isConfigured === false && (
          <div className="space-y-4 rounded-[2rem] border border-amber-300/80 bg-amber-50/90 p-6 shadow-md backdrop-blur-xl sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-200/80 text-amber-800">
                <AlertCircle size={26} />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-amber-900">
                    Live AGMARKNET Mandi Integration
                  </h3>
                  <span className="rounded-full bg-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                    API KEY REQUIRED
                  </span>
                </div>
                <p className="text-xs font-medium text-amber-800">
                  {configMessage ||
                    "DATA_GOV_IN_API_KEY is not configured in the backend environment. FarmSphereAI enforces genuine data-driven reporting and never generates synthetic or hardcoded prices."}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-white/70 p-4 text-xs text-[#12351A] space-y-2.5">
              <p className="font-semibold text-[#16591B] flex items-center gap-1.5">
                <ShieldCheck size={16} /> Government Data Resource Details:
              </p>
              <ul className="list-inside list-disc space-y-1 text-[#52715A]">
                <li>
                  <span className="font-medium text-[#12351A]">Platform:</span> Open Government Data (OGD) Platform India (data.gov.in)
                </li>
                <li>
                  <span className="font-medium text-[#12351A]">Resource:</span> Current Daily Price of Various Commodities from Various Markets (Mandi)
                </li>
                <li>
                  <span className="font-medium text-[#12351A]">Resource ID:</span>{" "}
                  <code className="rounded bg-amber-100/80 px-1.5 py-0.5 font-mono text-[11px] text-amber-900">
                    9ef84268-d588-465a-a308-a864a43d0070
                  </code>
                </li>
                <li>
                  <span className="font-medium text-[#12351A]">Pricing Standard:</span> Indian Rupees per Quintal (₹/Quintal, 1 Quintal = 100 kg)
                </li>
              </ul>
              <div className="pt-2">
                <a
                  href="https://data.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#16591B] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#12351A]"
                >
                  Get API Key from data.gov.in <ExternalLink size={13} />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Filter & Search Bar with Searchable Combobox */}
        <form
          onSubmit={handleFilterSubmit}
          className="relative z-30 rounded-[1.5rem] border border-white/70 bg-white/65 p-4 shadow-sm backdrop-blur-xl"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {/* Commodity Search / Input */}
            <div className="flex items-center gap-2 rounded-xl border border-[#16591B]/15 bg-white/80 px-3 py-2 text-sm shadow-inner">
              <Search size={16} className="text-[#52715A]" />
              <input
                type="text"
                value={searchCommodity}
                onChange={(e) => setSearchCommodity(e.target.value)}
                placeholder="Crop (e.g. Onion, Tomato)..."
                className="w-full bg-transparent text-xs text-[#12351A] outline-none placeholder:text-[#52715A]/60"
              />
            </div>

            {/* State Selector */}
            <div className="flex items-center gap-2 rounded-xl border border-[#16591B]/15 bg-white/80 px-3 py-2 text-sm shadow-inner">
              <Filter size={16} className="text-[#52715A]" />
              <select
                value={selectedState}
                onChange={(e) => handleStateChange(e.target.value)}
                className="w-full bg-transparent text-xs text-[#12351A] outline-none"
              >
                <option value="">All States</option>
                {(availableStates.length > 0 ? availableStates : Object.keys(STATE_DISTRICTS_FALLBACK)).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {/* Searchable District Combobox */}
            <div className="relative z-40">
              <DistrictCombobox
                selectedState={selectedState}
                selectedDistrict={selectedDistrict}
                onSelectDistrict={(district) => setSelectedDistrict(district)}
                availableDistricts={currentDistricts}
              />
            </div>

            {/* Filter Action */}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="w-full rounded-xl bg-[#16591B] py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#12351A]"
              >
                Search Mandis
              </button>
            </div>
          </div>
        </form>

        {/* Loading Spinner */}
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-[2rem] border border-white/70 bg-white/65 p-12 text-[#16591B] shadow-lg backdrop-blur-xl">
            <RefreshCw size={28} className="animate-spin text-[#16591B]" />
            <p className="mt-3 text-sm font-semibold">Querying live mandi records...</p>
            <p className="mt-1 text-xs text-[#52715A]">Connecting to Government of India AGMARKNET portal</p>
          </div>
        )}

        {/* Table Container for Live Records */}
        {!loading && isConfigured && (
          <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-[#12351A]">
                  Daily Mandi Wholesale Prices
                </h3>
                <p className="text-xs text-[#52715A]">
                  Showing {records.length} of {totalCount} reported mandi arrivals
                </p>
              </div>

              <span className="rounded-full bg-[#1DE527]/15 px-3 py-1 text-xs font-bold text-[#16591B]">
                Official AGMARKNET Feed
              </span>
            </div>

            {records.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#52715A]">
                No mandi price records match the selected filters. Try broadening the search criteria.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-white/60">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F2F2E7] text-[10px] font-bold uppercase tracking-wider text-[#52715A]">
                    <tr>
                      <th className="px-4 py-3">Commodity & Variety</th>
                      <th className="px-4 py-3">Mandi / Market</th>
                      <th className="px-4 py-3">District & State</th>
                      <th className="px-4 py-3 text-right">Modal Price (₹/Q)</th>
                      <th className="px-4 py-3 text-right">Min / Max Range</th>
                      <th className="px-4 py-3 text-center">Reported Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#16591B]/5 bg-white/40">
                    {records.map((r, idx) => (
                      <tr
                        key={`${r.commodity}-${r.market}-${r.arrival_date}-${idx}`}
                        className="transition hover:bg-white/60"
                      >
                        <td className="px-4 py-3.5">
                          <span className="font-bold text-[#12351A]">{r.commodity}</span>
                          <span className="block text-[11px] text-[#52715A]">
                            {r.variety} {r.grade && r.grade !== "FAQ" ? `(${r.grade})` : ""}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-[#12351A]">
                          {r.market}
                        </td>
                        <td className="px-4 py-3.5 text-[#52715A]">
                          <span>{r.district}</span>
                          <span className="block text-[10px] text-[#52715A]/75">{r.state}</span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-[#16591B]">
                          {r.modal_price !== null ? `₹${r.modal_price.toLocaleString("en-IN")}` : r.price}
                          <span className="block text-[10px] font-normal text-[#52715A]">
                            per quintal
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right text-[#52715A]">
                          {r.min_price !== null && r.max_price !== null ? (
                            <span>
                              ₹{r.min_price.toLocaleString("en-IN")} – ₹{r.max_price.toLocaleString("en-IN")}
                            </span>
                          ) : (
                            <span>--</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-center text-[#52715A]">
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#F2F2E7] px-2 py-0.5 text-[11px] font-medium text-[#12351A]">
                            <Calendar size={12} className="text-[#16591B]" />
                            {r.arrival_date}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Source Attribution & Data Policy Footer */}
        <div className="flex flex-col items-center justify-between gap-2 rounded-2xl bg-[#F2F2E7]/80 px-4 py-3 text-[11px] text-[#52715A] sm:flex-row">
          <div className="flex items-center gap-2">
            <Info size={14} className="text-[#16591B]" />
            <span>{attribution}</span>
          </div>
          <div>
            <span>Resource: </span>
            <code className="font-mono text-[10px] text-[#12351A]">9ef84268-d588-465a-a308-a864a43d0070</code>
            {lastFetched && (
              <span className="ml-2">
                • Synced:{" "}
                {new Date(lastFetched).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true
                })}
              </span>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
