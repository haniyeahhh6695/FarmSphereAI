"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  CloudSun,
  Droplets,
  Wind,
  MapPin,
  AlertCircle,
  RefreshCw,
  Sun,
  Cloud,
  CloudRain,
  CloudLightning,
  Thermometer,
  Calendar,
  Clock,
  Sparkles,
  Search,
  Navigation,
  Sprout,
  ShieldCheck,
  Bookmark,
  Compass
} from "lucide-react";
import DashboardLayout from "../../../components/DashboardLayout";
import { supabase } from "../../../lib/supabase";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const LAST_LOCATION_STORAGE_KEY = "farmsphere_last_weather_location";

const QUICK_DISTRICTS = [
  "Pune",
  "Nashik",
  "Nagpur",
  "Kolhapur",
  "Chhatrapati Sambhajinagar",
  "Karnal",
  "Ludhiana",
  "Indore",
  "Bhopal",
  "Jaipur",
  "Bengaluru",
  "Lucknow",
  "Ahmedabad",
  "Patna",
  "Hyderabad"
];

type LocationMode = "current" | "farm" | "other";

type SavedWeatherLocation = {
  name: string;
  district: string;
  state: string;
  lat?: number;
  lon?: number;
  source: "farm" | "search";
  savedAt: string;
};

type CurrentWeather = {
  temperature: number;
  apparent_temperature: number;
  humidity: number;
  precipitation: number;
  wind_speed: number;
  wind_direction: number;
  weather_code: number;
  condition: string;
  condition_category: string;
  condition_icon: string;
  advisory: string;
  fetched_at: string;
};

type DailyForecastItem = {
  date: string;
  day: string;
  temp_max: number;
  temp_min: number;
  precipitation_sum: number;
  precipitation_probability: number;
  wind_speed_max: number;
  weather_code: number;
  condition: string;
  condition_category: string;
  condition_icon: string;
};

type HourlyForecastItem = {
  time: string;
  displayTime: string;
  temperature: number;
  humidity: number;
  precipitation_probability: number;
  precipitation: number;
  wind_speed: number;
  weather_code: number;
  condition: string;
  condition_icon: string;
};

type WeatherForecastResponse = {
  district: string;
  state: string;
  latitude: number;
  longitude: number;
  nearestDistrict?: string | null;
  distanceKm?: number | null;
  current: CurrentWeather;
  daily: DailyForecastItem[];
  hourly: HourlyForecastItem[];
  source: string;
  attribution: string;
  fetched_at: string;
  cached: boolean;
};

function getStoredLastLocation(): SavedWeatherLocation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.district === "string" && parsed.district.trim()) {
      return parsed;
    }
  } catch {
    // Ignore parse errors
  }
  return null;
}

function persistLastLocation(loc: SavedWeatherLocation) {
  if (typeof window === "undefined") return;
  try {
    // Strict privacy: Only explicitly selected locations are persisted (never raw GPS coords without consent)
    localStorage.setItem(LAST_LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // Ignore storage quota errors
  }
}

function getWeatherIcon(iconName: string, className = "w-6 h-6") {
  switch (iconName) {
    case "sun":
      return <Sun className={`${className} text-amber-500`} />;
    case "cloud-sun":
      return <CloudSun className={`${className} text-amber-400`} />;
    case "cloud":
    case "cloud-fog":
      return <Cloud className={`${className} text-slate-400`} />;
    case "cloud-rain":
    case "cloud-drizzle":
    case "cloud-rain-wind":
      return <CloudRain className={`${className} text-blue-500`} />;
    case "cloud-lightning":
    case "cloud-hail":
      return <CloudLightning className={`${className} text-purple-500`} />;
    default:
      return <CloudSun className={`${className} text-emerald-600`} />;
  }
}

export default function WeatherPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Three Location Modes: 'current' (GPS), 'farm' (Saved Farm in Supabase), 'other' (Manual Search)
  const [mode, setMode] = useState<LocationMode>("current");

  // Fallback state when GPS fails
  const [isFallbackActive, setIsFallbackActive] = useState(false);
  const [fallbackLocationName, setFallbackLocationName] = useState<string>("");

  // GPS state
  const [gpsDetecting, setGpsDetecting] = useState(false);
  const [gpsPermissionState, setGpsPermissionState] = useState<"prompt" | "granted" | "denied" | "unavailable" | "timeout">("prompt");
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Saved farm location from Supabase profile
  const [farmLocation, setFarmLocation] = useState<{ district: string; state: string } | null>(null);

  // Custom/Other location state
  const [customDistrict, setCustomDistrict] = useState<string>("");
  const [searchInput, setSearchInput] = useState("");

  // Weather forecast response
  const [weatherData, setWeatherData] = useState<WeatherForecastResponse | null>(null);

  const initialGpsAttempted = useRef(false);

  // Fetch forecast by coordinates (used for GPS Current Location)
  const fetchWeatherByCoords = useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setError(null);
    try {
      const url = new URL(`${API_URL}/api/weather/forecast`);
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lon", String(lon));

      const res = await fetch(url.toString());
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(data?.message || data?.error || `Weather request failed with status ${res.status}`);
      }

      setWeatherData(data);
      setIsFallbackActive(false);
      setFallbackLocationName("");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unable to fetch live weather data for coordinates";
      setError(message);
      setWeatherData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setGpsDetecting(false);
    }
  }, []);

  // Fetch forecast by district and state name (used for My Farm & Other Locations)
  const fetchWeatherByDistrict = useCallback(
    async (
      targetDistrict: string,
      targetState?: string,
      shouldPersist = false,
      isFarm = false,
      asFallback = false,
      fallbackName?: string
    ) => {
      if (!targetDistrict || !targetDistrict.trim()) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const url = new URL(`${API_URL}/api/weather/forecast`);
        url.searchParams.set("district", targetDistrict.trim());
        if (targetState && targetState.trim()) {
          url.searchParams.set("state", targetState.trim());
        }

        const res = await fetch(url.toString());
        const data = await res.json().catch(() => null);

        if (!res.ok) {
          throw new Error(data?.message || data?.error || `Weather request failed with status ${res.status}`);
        }

        setWeatherData(data);

        if (asFallback) {
          setIsFallbackActive(true);
          setFallbackLocationName(fallbackName || `${data.district}, ${data.state}`);
        } else {
          setIsFallbackActive(false);
          setFallbackLocationName("");
        }

        // Persist only explicit selections by the farmer (never raw GPS coordinates)
        if (shouldPersist && !asFallback) {
          const locationDisplayName = `${data.district}${data.state ? `, ${data.state}` : ""}`;
          persistLastLocation({
            name: locationDisplayName,
            district: data.district,
            state: data.state || "",
            lat: data.latitude,
            lon: data.longitude,
            source: isFarm ? "farm" : "search",
            savedAt: new Date().toISOString()
          });
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Unable to fetch live weather data";
        setError(message);
        setWeatherData(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  // Trigger fallback logic following strict priority:
  // 1. Last explicitly saved/selected location in localStorage
  // 2. Saved farm location from Supabase profile
  // 3. Manual location prompt (never Pune or another arbitrary city)
  const applyLocationFallback = useCallback(
    (reasonMsg: string, savedFarmParam?: { district: string; state: string } | null) => {
      setGpsDetecting(false);
      const effectiveFarm = savedFarmParam !== undefined ? savedFarmParam : farmLocation;
      const lastStored = getStoredLastLocation();

      if (lastStored && lastStored.district) {
        // Priority 2: Last explicitly selected/saved location
        const targetName = lastStored.name || `${lastStored.district}${lastStored.state ? `, ${lastStored.state}` : ""}`;
        setMode(lastStored.source === "farm" ? "farm" : "other");
        if (lastStored.source === "search") {
          setCustomDistrict(lastStored.district);
        }
        fetchWeatherByDistrict(lastStored.district, lastStored.state, false, lastStored.source === "farm", true, targetName);
      } else if (effectiveFarm?.district) {
        // Priority 3: Saved farm location from Supabase profile
        const farmName = `${effectiveFarm.district}, ${effectiveFarm.state}`;
        setMode("farm");
        fetchWeatherByDistrict(effectiveFarm.district, effectiveFarm.state, false, true, true, farmName);
      } else {
        // Priority 4: Manual location selection workflow
        setIsFallbackActive(false);
        setFallbackLocationName("");
        setMode("other");
        setWeatherData(null);
        setLoading(false);
      }
    },
    [farmLocation, fetchWeatherByDistrict]
  );

  // Trigger browser GPS location request (single-shot, privacy-preserving)
  const detectGpsLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setGpsPermissionState("unavailable");
      setGpsError("Browser does not support GPS geolocation.");
      applyLocationFallback("Browser does not support GPS geolocation.");
      return;
    }

    setGpsDetecting(true);
    setGpsError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setGpsCoords({ lat: latitude, lon: longitude });
        setGpsPermissionState("granted");
        setMode("current");
        setIsFallbackActive(false);
        setFallbackLocationName("");
        fetchWeatherByCoords(latitude, longitude);
      },
      (geoError) => {
        setGpsDetecting(false);
        let errorMsg = "Device location unavailable.";
        if (geoError.code === geoError.PERMISSION_DENIED) {
          setGpsPermissionState("denied");
          errorMsg = "Location access was denied in browser.";
        } else if (geoError.code === geoError.POSITION_UNAVAILABLE) {
          setGpsPermissionState("unavailable");
          errorMsg = "Device GPS position is currently unavailable.";
        } else if (geoError.code === geoError.TIMEOUT) {
          setGpsPermissionState("timeout");
          errorMsg = "GPS position request timed out.";
        } else {
          setGpsPermissionState("unavailable");
          errorMsg = geoError.message || "Failed to detect device location.";
        }
        setGpsError(errorMsg);
        applyLocationFallback(errorMsg);
      },
      {
        enableHighAccuracy: false, // battery-efficient, adequate for weather resolution
        timeout: 10000,           // 10 seconds timeout
        maximumAge: 300000         // 5 minutes position cache
      }
    );
  }, [applyLocationFallback, fetchWeatherByCoords]);

  // Initial load: Fetch saved farm profile from Supabase and attempt automatic GPS
  useEffect(() => {
    let active = true;

    async function initWeatherDashboard() {
      let savedFarm: { district: string; state: string } | null = null;

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.user && active) {
          const { data: profile } = await supabase
            .from("farmer_profiles")
            .select("district, state")
            .eq("user_id", session.user.id)
            .maybeSingle();

          if (profile?.district && profile.district.trim()) {
            savedFarm = {
              district: profile.district.trim(),
              state: profile.state?.trim() || "India"
            };
            if (active) setFarmLocation(savedFarm);
          }
        }
      } catch {
        // Fall back gracefully
      }

      // Automatically attempt single-shot GPS detection once on mount
      if (active && !initialGpsAttempted.current) {
        initialGpsAttempted.current = true;
        if ("geolocation" in navigator) {
          setGpsDetecting(true);
          navigator.geolocation.getCurrentPosition(
            (position) => {
              if (!active) return;
              const { latitude, longitude } = position.coords;
              setGpsCoords({ lat: latitude, lon: longitude });
              setGpsPermissionState("granted");
              setMode("current");
              setIsFallbackActive(false);
              setFallbackLocationName("");
              fetchWeatherByCoords(latitude, longitude);
            },
            () => {
              if (!active) return;
              setGpsDetecting(false);
              setGpsPermissionState("denied");
              setGpsError("Device GPS unavailable or permission denied.");
              applyLocationFallback("GPS permission denied", savedFarm);
            },
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
          );
        } else {
          setGpsPermissionState("unavailable");
          applyLocationFallback("GPS unsupported", savedFarm);
        }
      }
    }

    initWeatherDashboard();

    return () => {
      active = false;
    };
  }, [applyLocationFallback, fetchWeatherByCoords]);

  // Mode switcher handler
  const handleSwitchMode = (targetMode: LocationMode) => {
    setMode(targetMode);
    setError(null);
    setIsFallbackActive(false);

    if (targetMode === "current") {
      if (gpsCoords) {
        fetchWeatherByCoords(gpsCoords.lat, gpsCoords.lon);
      } else {
        detectGpsLocation();
      }
    } else if (targetMode === "farm") {
      if (farmLocation?.district) {
        fetchWeatherByDistrict(farmLocation.district, farmLocation.state, true, true);
      } else {
        setWeatherData(null);
        setLoading(false);
      }
    } else if (targetMode === "other") {
      if (customDistrict) {
        fetchWeatherByDistrict(customDistrict, undefined, true, false);
      } else {
        const stored = getStoredLastLocation();
        if (stored && stored.source === "search" && stored.district) {
          setCustomDistrict(stored.district);
          fetchWeatherByDistrict(stored.district, stored.state, true, false);
        } else {
          setWeatherData(null);
          setLoading(false);
        }
      }
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    if (isFallbackActive && fallbackLocationName) {
      const stored = getStoredLastLocation();
      if (stored && stored.district) {
        fetchWeatherByDistrict(stored.district, stored.state, false, stored.source === "farm", true, fallbackLocationName);
      } else if (farmLocation?.district) {
        fetchWeatherByDistrict(farmLocation.district, farmLocation.state, false, true, true, fallbackLocationName);
      } else {
        setRefreshing(false);
      }
    } else if (mode === "current") {
      detectGpsLocation();
    } else if (mode === "farm" && farmLocation?.district) {
      fetchWeatherByDistrict(farmLocation.district, farmLocation.state, true, true);
    } else if (mode === "other" && customDistrict) {
      fetchWeatherByDistrict(customDistrict, undefined, true, false);
    } else {
      setRefreshing(false);
    }
  };

  const handleLocationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchInput.trim()) {
      const target = searchInput.trim();
      setCustomDistrict(target);
      setSearchInput("");
      setMode("other");
      setIsFallbackActive(false);
      fetchWeatherByDistrict(target, undefined, true, false);
    }
  };

  const handleQuickSelect = (dist: string) => {
    setCustomDistrict(dist);
    setMode("other");
    setIsFallbackActive(false);
    fetchWeatherByDistrict(dist, undefined, true, false);
  };

  // Determine badge text
  const getLocationBadgeText = () => {
    if (isFallbackActive) return "Last Saved Location";
    if (mode === "current") return "Current Device Location";
    if (mode === "farm") return "Saved Farm Location";
    return "Regional Micro-Climate";
  };

  const getLocationTitle = () => {
    if (isFallbackActive) {
      return fallbackLocationName || (weatherData ? `${weatherData.district}, ${weatherData.state}` : "Last Saved Location");
    }
    if (mode === "current") {
      if (weatherData?.nearestDistrict) {
        return `Current Location (${weatherData.nearestDistrict}, ${weatherData.state})`;
      }
      return "Current Device Location";
    }
    if (mode === "farm") {
      return farmLocation?.district ? `My Farm (${farmLocation.district}, ${farmLocation.state})` : "My Farm";
    }
    return customDistrict || weatherData?.district || "Other Locations";
  };

  return (
    <DashboardLayout pageTitle="Live Weather & Agro-Advisory">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Banner Hero */}
        <div className="flex flex-col gap-4 rounded-[2rem] bg-gradient-to-r from-[#12351A] via-[#16591B] to-[#1c6822] p-6 text-white shadow-xl sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1DE527]">
              <CloudSun size={14} /> Micro-Climate Intelligence
            </div>
            <h2 className="mt-1 text-2xl font-bold">
              {weatherData ? getLocationTitle() : "Farm Weather & Advisory"}
            </h2>
            <p className="mt-1 text-xs text-white/75">
              Live meteorological observations and localized agricultural advisories powered by Open-Meteo.
            </p>
          </div>

          {weatherData && (
            <div className="flex items-center gap-2">
              <button
                onClick={handleRefresh}
                disabled={loading || refreshing || gpsDetecting}
                className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/20 active:scale-95 disabled:opacity-50"
              >
                <RefreshCw size={14} className={refreshing || gpsDetecting ? "animate-spin" : ""} />
                {refreshing || gpsDetecting ? "Updating..." : "Refresh Live"}
              </button>
            </div>
          )}
        </div>

        {/* Informational Fallback Banner (Shown when GPS is denied/failed and a last saved location is displayed) */}
        {isFallbackActive && fallbackLocationName && (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50/95 p-4 text-xs text-amber-900 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold text-amber-950">
                  We couldn&apos;t access your current location. Showing weather for your last saved location:{" "}
                  <span className="font-bold underline text-[#16591B]">{fallbackLocationName}</span>. This may not reflect your current location.
                </p>
                <p className="mt-0.5 text-amber-800 text-[11px]">
                  You can retry GPS detection or choose another location below.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={detectGpsLocation}
                disabled={gpsDetecting}
                className="flex items-center gap-1.5 rounded-xl bg-[#16591B] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#12351A] active:scale-95 disabled:opacity-50"
              >
                <Navigation size={13} className={gpsDetecting ? "animate-spin" : ""} />
                {gpsDetecting ? "Locating..." : "Retry GPS Access"}
              </button>
            </div>
          </div>
        )}

        {/* Location Mode Tabs: Current Location (GPS) | My Farm | Other Locations */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/70 bg-white/65 p-2 shadow-sm backdrop-blur-xl">
          <button
            onClick={() => handleSwitchMode("current")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              mode === "current" && !isFallbackActive
                ? "bg-[#16591B] text-white shadow-sm"
                : "text-[#52715A] hover:bg-white/80 hover:text-[#12351A]"
            }`}
          >
            <Navigation size={14} className={gpsDetecting ? "animate-spin text-[#1DE527]" : ""} />
            <span>Current Location (GPS)</span>
            {gpsCoords && <span className="h-1.5 w-1.5 rounded-full bg-[#1DE527]" />}
          </button>

          <button
            onClick={() => handleSwitchMode("farm")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              mode === "farm" && !isFallbackActive
                ? "bg-[#16591B] text-white shadow-sm"
                : "text-[#52715A] hover:bg-white/80 hover:text-[#12351A]"
            }`}
          >
            <Sprout size={14} />
            <span>My Farm</span>
            {farmLocation?.district && (
              <span className="text-[10px] opacity-80">({farmLocation.district})</span>
            )}
          </button>

          <button
            onClick={() => handleSwitchMode("other")}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              mode === "other" && !isFallbackActive
                ? "bg-[#16591B] text-white shadow-sm"
                : "text-[#52715A] hover:bg-white/80 hover:text-[#12351A]"
            }`}
          >
            <Search size={14} />
            <span>Other Locations</span>
            {customDistrict && mode === "other" && (
              <span className="text-[10px] opacity-80">({customDistrict})</span>
            )}
          </button>
        </div>

        {/* Search Bar & Quick Chips (Visible under 'other' mode) */}
        {mode === "other" && (
          <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-4 shadow-sm backdrop-blur-xl">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <form onSubmit={handleLocationSubmit} className="flex flex-1 items-center gap-2">
                <div className="flex flex-1 items-center gap-2 rounded-xl border border-[#16591B]/15 bg-white/80 px-3 py-2 text-sm shadow-inner">
                  <Search size={16} className="text-[#52715A]" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Enter Indian city or district name (e.g. Nashik, Karnal, Indore)..."
                    className="w-full bg-transparent text-xs text-[#12351A] outline-none placeholder:text-[#52715A]/60"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#16591B] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#12351A]"
                >
                  Search
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-medium text-[#52715A]">Popular:</span>
                {QUICK_DISTRICTS.slice(0, 6).map((dist) => (
                  <button
                    key={dist}
                    onClick={() => handleQuickSelect(dist)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      customDistrict.toLowerCase() === dist.toLowerCase()
                        ? "bg-[#16591B] text-white"
                        : "bg-[#F2F2E7] text-[#12351A] hover:bg-[#e4e4d6]"
                    }`}
                  >
                    {dist}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Informative state when 'My Farm' has no saved district */}
        {mode === "farm" && !farmLocation?.district && !loading && (
          <div className="space-y-4 rounded-[2rem] border border-[#16591B]/20 bg-white/80 p-8 text-center shadow-lg backdrop-blur-xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16591B]/10 text-[#16591B]">
              <Sprout size={28} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#12351A]">No Farm Location Configured</h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#52715A]">
                Your profile does not yet have a designated farm district. Set up your farm location in profile settings to automatically link micro-climate forecasts to your farm.
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={() => handleSwitchMode("current")}
                className="flex items-center gap-1.5 rounded-xl bg-[#16591B] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#12351A]"
              >
                <Navigation size={13} /> Detect via GPS
              </button>
              <button
                onClick={() => handleSwitchMode("other")}
                className="flex items-center gap-1.5 rounded-xl border border-[#16591B]/20 bg-[#F2F2E7] px-4 py-2 text-xs font-semibold text-[#12351A] hover:bg-white"
              >
                <Search size={13} /> Search Other District
              </button>
            </div>
          </div>
        )}

        {/* Manual Location Selection Workflow when NO saved location exists anywhere */}
        {!loading && !weatherData && !error && !isFallbackActive && (
          <div className="space-y-4 rounded-[2rem] border border-[#16591B]/20 bg-white/80 p-8 text-center shadow-lg backdrop-blur-xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#16591B]/10 text-[#16591B]">
              <Compass size={28} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[#12351A]">Select Your Weather Location</h3>
              <p className="mx-auto mt-1.5 max-w-lg text-xs text-[#52715A]">
                No previous weather location was found. Please search for your district or select from popular farming regions below to view live micro-climate forecasts:
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {QUICK_DISTRICTS.map((dist) => (
                <button
                  key={dist}
                  onClick={() => handleQuickSelect(dist)}
                  className="rounded-xl border border-[#16591B]/20 bg-[#F2F2E7] px-4 py-2 text-xs font-semibold text-[#12351A] transition hover:bg-[#16591B] hover:text-white"
                >
                  {dist}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex flex-col items-center justify-center rounded-[2rem] border border-white/70 bg-white/65 p-12 text-[#16591B] shadow-lg backdrop-blur-xl">
            <RefreshCw size={28} className="animate-spin text-[#16591B]" />
            <p className="mt-3 text-sm font-semibold">
              {gpsDetecting
                ? "Requesting device GPS coordinates..."
                : isFallbackActive
                ? `Loading weather for last saved location (${fallbackLocationName})...`
                : "Connecting to Open-Meteo live weather feed..."}
            </p>
            <p className="mt-1 text-xs text-[#52715A]">
              {mode === "current" && !isFallbackActive
                ? "Resolving micro-climate for your current position"
                : isFallbackActive
                ? "Retrieving actual meteorological forecast for your previous location"
                : mode === "farm"
                ? `Resolving forecast for your saved farm in ${farmLocation?.district || "India"}`
                : "Fetching localized agricultural weather"}
            </p>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="space-y-4 rounded-[2rem] border border-red-200 bg-red-50/80 p-8 text-center shadow-lg backdrop-blur-xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
              <AlertCircle size={28} />
            </div>
            <div>
              <h3 className="text-base font-bold text-red-900">Weather Location Error</h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-red-700">{error}</p>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <button
                onClick={handleRefresh}
                className="rounded-xl bg-red-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-red-700"
              >
                Retry
              </button>
              <button
                onClick={() => handleSwitchMode("other")}
                className="rounded-xl border border-red-300 bg-white px-4 py-2 text-xs font-semibold text-red-800 hover:bg-red-50"
              >
                Search Another District
              </button>
            </div>
          </div>
        )}

        {/* Live Weather Content */}
        {!loading && !error && weatherData && (
          <div className="space-y-6">
            {/* Current Conditions Card */}
            <div className="rounded-[2rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl sm:p-8">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#52715A]">
                    {isFallbackActive ? (
                      <Bookmark size={14} className="text-amber-700" />
                    ) : mode === "current" ? (
                      <Navigation size={14} className="text-[#16591B]" />
                    ) : mode === "farm" ? (
                      <Sprout size={14} className="text-[#16591B]" />
                    ) : (
                      <MapPin size={14} className="text-[#16591B]" />
                    )}
                    <span className="font-semibold text-[#12351A]">
                      {weatherData.district}, {weatherData.state}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isFallbackActive
                          ? "bg-amber-100 text-amber-800 border border-amber-300"
                          : "bg-[#1DE527]/20 text-[#16591B]"
                      }`}
                    >
                      {getLocationBadgeText()}
                    </span>
                    {weatherData.cached && (
                      <span className="text-[10px] text-[#52715A]">(cached)</span>
                    )}
                  </div>

                  <div className="mt-3 flex items-baseline gap-3">
                    <span className="text-6xl font-extrabold tracking-tight text-[#12351A]">
                      {Math.round(weatherData.current.temperature)}°C
                    </span>
                    <span className="text-sm font-medium text-[#52715A]">
                      Feels like {Math.round(weatherData.current.apparent_temperature)}°C
                    </span>
                  </div>

                  <p className="mt-1 text-base font-semibold text-[#16591B]">
                    {weatherData.current.condition}
                  </p>
                </div>

                <div className="flex items-center justify-center rounded-3xl bg-gradient-to-br from-amber-500/10 via-emerald-500/10 to-blue-500/10 p-6">
                  {getWeatherIcon(weatherData.current.condition_icon, "w-16 h-16")}
                </div>
              </div>

              {/* Weather Stats Grid */}
              <div className="mt-8 grid grid-cols-2 gap-4 border-t border-[#16591B]/10 pt-6 sm:grid-cols-4">
                <div className="flex items-center gap-3 rounded-2xl bg-[#F2F2E7]/80 p-4">
                  <Droplets className="shrink-0 text-blue-600" size={22} />
                  <div>
                    <p className="text-[11px] font-medium text-[#52715A]">Humidity</p>
                    <p className="text-base font-bold text-[#12351A]">{weatherData.current.humidity}%</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl bg-[#F2F2E7]/80 p-4">
                  <Wind className="shrink-0 text-teal-600" size={22} />
                  <div>
                    <p className="text-[11px] font-medium text-[#52715A]">Wind Speed</p>
                    <p className="text-base font-bold text-[#12351A]">{weatherData.current.wind_speed} km/h</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl bg-[#F2F2E7]/80 p-4">
                  <CloudRain className="shrink-0 text-indigo-600" size={22} />
                  <div>
                    <p className="text-[11px] font-medium text-[#52715A]">Precipitation</p>
                    <p className="text-base font-bold text-[#12351A]">{weatherData.current.precipitation} mm</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-2xl bg-[#F2F2E7]/80 p-4">
                  <Thermometer className="shrink-0 text-amber-600" size={22} />
                  <div>
                    <p className="text-[11px] font-medium text-[#52715A]">Apparent Temp</p>
                    <p className="text-base font-bold text-[#12351A]">
                      {Math.round(weatherData.current.apparent_temperature)}°C
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Dynamic Agricultural Advisory Banner */}
            {weatherData.current.advisory && (
              <div className="flex items-start gap-4 rounded-[1.5rem] border border-emerald-300/80 bg-gradient-to-r from-emerald-50 via-green-50 to-emerald-50/50 p-5 shadow-sm">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#16591B] text-white">
                  <Sparkles size={20} />
                </div>
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#16591B]">
                    Agronomic Weather Advisory
                  </h4>
                  <p className="mt-1 text-sm font-medium text-[#12351A]">
                    {weatherData.current.advisory}
                  </p>
                </div>
              </div>
            )}

            {/* 24-Hour Hourly Forecast Strip */}
            {weatherData.hourly && weatherData.hourly.length > 0 && (
              <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#12351A]">
                    <Clock size={16} className="text-[#16591B]" /> Next 24 Hours
                  </h3>
                  <span className="text-[11px] text-[#52715A]">Hourly trend</span>
                </div>

                <div className="flex gap-3 overflow-x-auto pb-2 pt-1 scrollbar-thin">
                  {weatherData.hourly.slice(0, 12).map((hour, idx) => (
                    <div
                      key={hour.time || idx}
                      className="flex min-w-[76px] flex-col items-center rounded-2xl bg-[#F2F2E7]/70 p-3 text-center transition hover:bg-white hover:shadow-sm"
                    >
                      <span className="text-[11px] font-semibold text-[#52715A]">
                        {hour.displayTime}
                      </span>
                      <div className="my-2">
                        {getWeatherIcon(hour.condition_icon, "w-6 h-6")}
                      </div>
                      <span className="text-sm font-bold text-[#12351A]">
                        {Math.round(hour.temperature)}°
                      </span>
                      {hour.precipitation_probability > 0 && (
                        <span className="mt-1 text-[10px] font-semibold text-blue-600">
                          {hour.precipitation_probability}% rain
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7-Day Daily Forecast */}
            {weatherData.daily && weatherData.daily.length > 0 && (
              <div className="rounded-[1.5rem] border border-white/70 bg-white/65 p-6 shadow-lg backdrop-blur-xl">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#12351A]">
                    <Calendar size={16} className="text-[#16591B]" /> 7-Day Agro-Meteorological Outlook
                  </h3>
                  <span className="text-[11px] text-[#52715A]">Daily outlook</span>
                </div>

                <div className="divide-y divide-[#16591B]/10">
                  {weatherData.daily.map((day, idx) => (
                    <div
                      key={day.date || idx}
                      className="grid grid-cols-3 items-center py-3 text-xs sm:grid-cols-4"
                    >
                      <div>
                        <span className="font-bold text-[#12351A]">{day.day}</span>
                        <span className="ml-2 text-[10px] text-[#52715A]">{day.date}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        {getWeatherIcon(day.condition_icon, "w-5 h-5")}
                        <span className="hidden font-medium text-[#12351A] sm:inline">
                          {day.condition}
                        </span>
                      </div>

                      <div className="text-center font-semibold text-[#52715A]">
                        {day.precipitation_probability > 0 ? (
                          <span className="text-blue-600">{day.precipitation_probability}% rain</span>
                        ) : (
                          <span className="text-[#52715A]/60">0% rain</span>
                        )}
                      </div>

                      <div className="text-right">
                        <span className="font-bold text-[#12351A]">{Math.round(day.temp_max)}°</span>
                        <span className="ml-2 font-medium text-[#52715A]">
                          {Math.round(day.temp_min)}°
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Source Attribution & Sync Timestamp Footer */}
            <div className="flex flex-col items-center justify-between gap-2 rounded-2xl bg-[#F2F2E7]/80 px-4 py-3 text-[11px] text-[#52715A] sm:flex-row">
              <div className="flex items-center gap-2">
                <span>Data source:</span>
                <a
                  href="https://open-meteo.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#16591B] underline hover:text-[#12351A]"
                >
                  Open-Meteo.com (CC BY 4.0)
                </a>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1">
                  <ShieldCheck size={12} className="text-[#16591B]" /> Device location not stored
                </span>
                <span>•</span>
                <span>Synced: </span>
                <span className="font-medium text-[#12351A]">
                  {new Date(weatherData.fetched_at).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true
                  })}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
