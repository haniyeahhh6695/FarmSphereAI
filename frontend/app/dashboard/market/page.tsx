"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  ShoppingBasket,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Calendar,
  MapPin,
  Info,
  ShieldCheck,
} from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import SearchableSelect from "../../../components/SearchableSelect";
import {
  AGRICULTURAL_CROPS,
  INDIAN_STATES,
  STATE_DISTRICTS,
  normalizeDistrictName,
} from "../../../lib/agri-options";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";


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
    STATE_DISTRICTS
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
        // Centralized STATE_DISTRICTS remains active
      }
    }
    loadFilterOptions();
  }, []);

  // Compute available districts for the currently selected state
  const currentDistricts = useMemo(() => {
    if (!selectedState) return [];
    return stateDistrictsMap[selectedState] || STATE_DISTRICTS[selectedState] || [];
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
        <div className="flex flex-col gap-4 rounded-2xl bg-[#16591B] p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9BE7A0]">
              <ShoppingBasket size={15} /> National Mandi Network
            </div>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight">Government Mandi Rates</h2>
            <p className="mt-1 text-xs sm:text-sm text-white/80">
              Daily wholesale agricultural produce prices from official APMC mandis via AGMARKNET.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/25 disabled:opacity-50"
            >
              <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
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
          className="relative z-30 rounded-2xl border border-[#16591B]/12 bg-white p-4 shadow-sm"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {/* Searchable Commodity Selector */}
            <SearchableSelect
              id="market-commodity"
              value={searchCommodity}
              onChange={setSearchCommodity}
              options={
                availableCommodities.length > 0
                  ? Array.from(new Set([...availableCommodities, ...AGRICULTURAL_CROPS])).sort()
                  : AGRICULTURAL_CROPS
              }
              allowOther
              otherPlaceholder="Enter custom crop name..."
              placeholder="All Crops (or search...)"
            />

            {/* Searchable State Selector */}
            <SearchableSelect
              id="market-state"
              value={selectedState}
              onChange={handleStateChange}
              options={
                availableStates.length > 0
                  ? Array.from(new Set([...INDIAN_STATES, ...availableStates])).sort()
                  : INDIAN_STATES
              }
              placeholder="All States"
            />

            {/* Searchable District Selector */}
            <SearchableSelect
              id="market-district"
              value={selectedDistrict}
              onChange={(val) => setSelectedDistrict(normalizeDistrictName(val))}
              options={currentDistricts}
              disabled={!selectedState}
              placeholder={selectedState ? "All Districts (or search...)" : "Select State First"}
              emptyMessage="No districts found for this state"
            />

            {/* Filter Action */}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="min-h-[42px] w-full rounded-xl bg-[#16591B] py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-[#124716]"
              >
                Search Mandis
              </button>
            </div>
          </div>
        </form>

        {/* Loading Spinner */}
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#16591B]/12 bg-white p-12 text-[#16591B] shadow-sm">
            <RefreshCw size={28} className="animate-spin text-[#16591B]" />
            <p className="mt-3 text-sm font-semibold">Querying live mandi records...</p>
            <p className="mt-1 text-xs text-[#52715A]">Connecting to Government of India AGMARKNET portal</p>
          </div>
        )}

        {/* Table Container for Live Records */}
        {!loading && isConfigured && (
          <div className="rounded-2xl border border-[#16591B]/12 bg-white p-6 shadow-sm">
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
