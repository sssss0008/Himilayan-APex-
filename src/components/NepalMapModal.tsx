import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Car,
  CloudRain,
  Compass,
  ExternalLink,
  Flag,
  MapPin,
  Mountain,
  Navigation,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Wind,
  X,
} from 'lucide-react';
import {
  CITY_BY_ID,
  CURATED_STAGES,
  NEPAL_CITIES,
  WEATHER_OVERRIDE_OPTIONS,
  buildStageFromCities,
  type LiveCityWeather,
  type NepalCity,
  type RaceMode,
  type RaceStage,
  type RouteElevationPoint,
  type RouteLatLng,
  type RouteMetrics,
  type StageRecord,
  type TerrainBiome,
  type WeatherOverride,
} from '../data/nepalCities';
import { LiveSatelliteNepalMap } from './LiveSatelliteNepalMap';

interface CityIntelResponse {
  cityId: string;
  summary: string;
  places: Array<{ name?: string; url: string }>;
}

interface PlayerGpsLocation {
  lat: number;
  lng: number;
  headingDeg: number;
  onFoot?: boolean;
}

interface NepalMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  weatherMap: Record<string, LiveCityWeather>;
  weatherSource: string;
  weatherFetchedAt: string | null;
  weatherLoading: boolean;
  onRefreshWeather: () => void;
  currentStage: RaceStage;
  onSelectStage: (stage: RaceStage, startNow: boolean, routeMetrics?: RouteMetrics | null) => void;
  records: Record<string, StageRecord>;
  weatherOverride: WeatherOverride;
  onChangeWeatherOverride: (ov: WeatherOverride) => void;
  playerGps?: PlayerGpsLocation | null;
  onTeleportToGps?: (lat: number, lng: number, label?: string) => void;
}

const ROUTE_CACHE_KEY = 'himalaya-apex-route-cache-v2';
const ROUTE_CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30-day caching limit per Google Maps Service Specific Terms

type CachedRouteEntry = RouteMetrics & { cachedAt?: number };

function loadCachedRoutes(): Record<string, RouteMetrics> {
  try {
    const raw = localStorage.getItem(ROUTE_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedRouteEntry>;
    const now = Date.now();
    const valid: Record<string, RouteMetrics> = {};
    for (const [k, entry] of Object.entries(parsed)) {
      if (!entry.cachedAt || now - entry.cachedAt < ROUTE_CACHE_MAX_AGE_MS) {
        valid[k] = entry;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function saveCachedRoute(key: string, metrics: RouteMetrics) {
  try {
    const all = loadCachedRoutes() as Record<string, CachedRouteEntry>;
    all[key] = { ...metrics, cachedAt: Date.now() };
    localStorage.setItem(ROUTE_CACHE_KEY, JSON.stringify(all));
  } catch {
    // Ignore quota errors
  }
}

interface PolylineLike {
  setMap: (map: unknown) => void;
  getMap: () => unknown;
  setOptions: (opts: { strokeColor: string; strokeOpacity: number; strokeWeight: number }) => void;
}

interface LatLngPointLike {
  lat: number | (() => number);
  lng: number | (() => number);
}

interface RouteResultLike {
  distanceMeters?: number;
  durationMillis?: number;
  viewport?: unknown;
  path?: LatLngPointLike[];
  createPolylines: () => PolylineLike[];
}

type ComputeRoutesPromise = Promise<{ routes?: RouteResultLike[] }>;

function extractSampledPath(rawPath?: LatLngPointLike[]): RouteLatLng[] {
  if (!Array.isArray(rawPath) || rawPath.length < 2) return [];
  const maxPts = 48;
  const out: RouteLatLng[] = [];
  const step = rawPath.length <= maxPts ? 1 : (rawPath.length - 1) / (maxPts - 1);
  const count = rawPath.length <= maxPts ? rawPath.length : maxPts;
  for (let i = 0; i < count; i++) {
    const idx = Math.min(rawPath.length - 1, Math.round(i * step));
    const pt = rawPath[idx];
    const lat = typeof pt.lat === 'function' ? pt.lat() : Number(pt.lat);
    const lng = typeof pt.lng === 'function' ? pt.lng() : Number(pt.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      out.push({ lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) });
    }
  }
  return out;
}

interface RouteOverlayProps {
  origin: NepalCity;
  destination: NepalCity;
  computeToken: number;
  onRouteMetrics: (metrics: RouteMetrics | null, error: string | null) => void;
}

// Modern Routes library (no legacy DirectionsService):
// https://developers.google.com/maps/documentation/javascript/routes?utm_campaign=gmp_mcp_codeassist_v1_aistudio
/** Computes & draws the real highway route using the modern Routes library (no legacy DirectionsService). */
function RouteOverlay({
  origin,
  destination,
  computeToken,
  onRouteMetrics,
}: RouteOverlayProps) {
  const map = useMap('nepal-atlas-google-map');
  const routesLib = useMapsLibrary('routes') as unknown as {
    Route: {
      computeRoutes: (req: {
        origin: { lat: number; lng: number };
        destination: { lat: number; lng: number };
        travelMode: string;
        fields: string[];
      }) => ComputeRoutesPromise;
    };
  } | null;
  const polylinesRef = useRef<PolylineLike[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onMetricsRef = useRef(onRouteMetrics);

  useEffect(() => {
    onMetricsRef.current = onRouteMetrics;
  });

  const requestKey = `${origin.id}->${destination.id}#${computeToken}`;

  useEffect(() => {
    if (!map || !routesLib || origin.id === destination.id || computeToken === 0) {
      return;
    }

    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      activePromise = routesLib.Route.computeRoutes({
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: destination.lat, lng: destination.lng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      });
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then((res: { routes?: RouteResultLike[] }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const primaryRoute = res?.routes?.[0];
        if (!primaryRoute) {
          onMetricsRef.current(null, 'No road route available between these mountain cities.');
          return;
        }
        const lines = primaryRoute.createPolylines?.() ?? [];
        lines.forEach((poly: PolylineLike) => {
          poly.setOptions({
            strokeColor: '#d49428',
            strokeOpacity: 0.94,
            strokeWeight: 4.5,
          });
          poly.setMap(map);
        });
        polylinesRef.current = lines;
        if (primaryRoute.viewport) {
          (map as unknown as { fitBounds: (bounds: unknown, padding?: number) => void }).fitBounds(
            primaryRoute.viewport,
            48
          );
        }
        const sampledPath = extractSampledPath(primaryRoute.path);
        const metrics: RouteMetrics = {
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          originId: origin.id,
          destinationId: destination.id,
          path: sampledPath.length >= 2 ? sampledPath : undefined,
        };
        saveCachedRoute(`${origin.id}->${destination.id}`, metrics);
        onMetricsRef.current(metrics, null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const msg = err instanceof Error ? err.message : 'Unable to compute route.';
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onMetricsRef.current(null, 'Road route unavailable — direct terrain profile loaded.');
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, origin.id, origin.lat, origin.lng, destination.id, destination.lat, destination.lng, computeToken, requestKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

/** Provides quick live GPS recenter and full-Nepal overview controls inside the Google Map. */
function MapCameraControls({
  playerGps,
  focusToken,
  resetToken,
  showTraffic,
}: {
  playerGps?: PlayerGpsLocation | null;
  focusToken: number;
  resetToken: number;
  showTraffic: boolean;
}) {
  const map = useMap('nepal-atlas-google-map');
  const mapsLib = useMapsLibrary('maps') as unknown as {
    TrafficLayer?: new () => { setMap: (m: unknown) => void };
  } | null;
  const trafficRef = useRef<{ setMap: (m: unknown) => void } | null>(null);

  useEffect(() => {
    if (!map || !mapsLib?.TrafficLayer) return;
    if (showTraffic) {
      if (!trafficRef.current) {
        trafficRef.current = new mapsLib.TrafficLayer();
      }
      trafficRef.current.setMap(map);
    } else if (trafficRef.current) {
      trafficRef.current.setMap(null);
    }
    return () => {
      trafficRef.current?.setMap(null);
    };
  }, [map, mapsLib, showTraffic]);

  useEffect(() => {
    if (!map || !playerGps || focusToken === 0) return;
    map.panTo({ lat: playerGps.lat, lng: playerGps.lng });
    map.setZoom(14);
  }, [map, playerGps, focusToken]);

  useEffect(() => {
    if (!map || resetToken === 0) return;
    map.panTo({ lat: 28.15, lng: 84.15 });
    map.setZoom(7);
  }, [map, resetToken]);

  return null;
}

function getBiomeStyle(biome: TerrainBiome) {
  if (biome === 'himalaya') {
    return {
      label: 'Himalaya',
      dot: '#7eb2c9',
      badge: 'border-[#405d6e] bg-[#1a2830] text-[#b4d4e3]',
    };
  }
  if (biome === 'terai') {
    return {
      label: 'Terai',
      dot: '#6a9668',
      badge: 'border-[#3d543c] bg-[#1a241a] text-[#aec9ad]',
    };
  }
  return {
    label: 'Mid-Hills',
    dot: '#d49428',
    badge: 'border-[#5e4822] bg-[#241d12] text-[#e3be76]',
  };
}

function formatDuration(ms: number) {
  const mins = Math.round(ms / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function buildElevationSvg(profile: RouteElevationPoint[]) {
  if (profile.length < 2) return null;
  const w = 260;
  const h = 68;
  const padX = 4;
  const padY = 8;
  const elevs = profile.map((p) => p.elevationM);
  const minE = Math.min(...elevs);
  const maxE = Math.max(...elevs);
  const spanE = Math.max(80, maxE - minE);
  const maxD = Math.max(0.1, profile[profile.length - 1].distKm);

  let gain = 0;
  for (let i = 1; i < profile.length; i++) {
    const diff = profile[i].elevationM - profile[i - 1].elevationM;
    if (diff > 0) gain += diff;
  }

  const pts = profile.map((p) => {
    const x = padX + (p.distKm / maxD) * (w - padX * 2);
    const y = h - padY - ((p.elevationM - minE) / spanE) * (h - padY * 2);
    return { x, y };
  });

  const linePath = pts
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${h - 2} L ${pts[0].x.toFixed(1)} ${h - 2} Z`;

  return { linePath, areaPath, minE, maxE, gain: Math.round(gain), w, h };
}

export function NepalMapModal({
  isOpen,
  onClose,
  weatherMap,
  weatherSource,
  weatherFetchedAt,
  weatherLoading,
  onRefreshWeather,
  currentStage,
  onSelectStage,
  records,
  weatherOverride,
  onChangeWeatherOverride,
  playerGps,
  onTeleportToGps,
}: NepalMapModalProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const [originId, setOriginId] = useState<string>(currentStage.originId);
  const [destId, setDestId] = useState<string>(currentStage.destinationId);
  const [selectedCityId, setSelectedCityId] = useState<string>(currentStage.originId);
  const [raceMode, setRaceMode] = useState<RaceMode>(currentStage.mode ?? 'circuit');
  const [biomeFilter, setBiomeFilter] = useState<'all' | TerrainBiome>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(() => {
    const cached = loadCachedRoutes();
    return cached[`${currentStage.originId}->${currentStage.destinationId}`] ?? null;
  });
  const [routeError, setRouteError] = useState<string | null>(null);
  const [elevLoading, setElevLoading] = useState(false);
  const [computeToken, setComputeToken] = useState(0);
  const [focusGpsToken, setFocusGpsToken] = useState(0);
  const [resetViewToken, setResetViewToken] = useState(0);
  const [showTraffic, setShowTraffic] = useState(true);
  const [clickedPin, setClickedPin] = useState<{ lat: number; lng: number } | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);
  const [intelByCity, setIntelByCity] = useState<Record<string, CityIntelResponse>>({});
  const elevFetchKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setOriginId(currentStage.originId);
      setDestId(currentStage.destinationId);
      setSelectedCityId(currentStage.originId);
      setRaceMode(currentStage.mode ?? 'circuit');
    }
  }, [isOpen, currentStage.originId, currentStage.destinationId, currentStage.mode]);

  useEffect(() => {
    const cached = loadCachedRoutes();
    const hit = cached[`${originId}->${destId}`] ?? null;
    setRouteMetrics(hit);
    setRouteError(null);
    elevFetchKeyRef.current = null;
    // Auto-plot uncached highway curves when map is open and two different cities are selected
    if (isOpen && apiKey && !hit && originId !== destId) {
      setComputeToken((n) => n + 1);
    }
  }, [originId, destId, isOpen, apiKey]);

  // Fetch free Open-Meteo elevation profile for the active route path (or straight corridor fallback)
  useEffect(() => {
    if (!isOpen || originId === destId) return;
    const key = `${originId}->${destId}`;
    if (routeMetrics?.elevationProfile && routeMetrics.elevationProfile.length >= 2) return;
    if (elevFetchKeyRef.current === key + (routeMetrics?.path?.length ?? 0)) return;

    const orig = CITY_BY_ID[originId];
    const dest = CITY_BY_ID[destId];
    if (!orig || !dest) return;

    const points: RouteLatLng[] =
      routeMetrics?.path && routeMetrics.path.length >= 2
        ? routeMetrics.path
        : Array.from({ length: 10 }, (_, i) => {
            const t = i / 9;
            return {
              lat: Number((orig.lat + (dest.lat - orig.lat) * t).toFixed(4)),
              lng: Number((orig.lng + (dest.lng - orig.lng) * t).toFixed(4)),
            };
          });

    const fetchKey = key + (routeMetrics?.path?.length ?? 0);
    elevFetchKeyRef.current = fetchKey;
    let cancelled = false;
    setElevLoading(true);

    fetch('/api/route-elevation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ points }),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (cancelled || !Array.isArray(data?.profile) || data.profile.length < 2) return;
        const profile = data.profile as RouteElevationPoint[];
        setRouteMetrics((prev) => {
          const merged: RouteMetrics = prev
            ? { ...prev, elevationProfile: profile }
            : {
                distanceMeters: 0,
                durationMillis: 0,
                originId,
                destinationId: destId,
                elevationProfile: profile,
              };
          if (merged.distanceMeters > 0) {
            saveCachedRoute(key, merged);
          }
          return merged;
        });
      })
      .catch(() => {
        // Silent fallback if elevation service unavailable
      })
      .finally(() => {
        if (!cancelled) setElevLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, originId, destId, routeMetrics?.path, routeMetrics?.elevationProfile]);

  const filteredCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return NEPAL_CITIES.filter((c) => {
      if (biomeFilter !== 'all' && c.biome !== biomeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.province.toLowerCase().includes(q) ||
        c.nepaliName.includes(q)
      );
    });
  }, [biomeFilter, searchQuery]);

  if (!isOpen) return null;

  const originCity = CITY_BY_ID[originId] ?? NEPAL_CITIES[0];
  const destCity = CITY_BY_ID[destId] ?? NEPAL_CITIES[1];
  const selectedCity = CITY_BY_ID[selectedCityId] ?? originCity;
  const selectedWeather = weatherMap[selectedCity.id];
  const originWeather = weatherMap[originCity.id];
  const destWeather = weatherMap[destCity.id];
  const previewStage = buildStageFromCities(originCity, destCity, routeMetrics, raceMode);
  const selectedIntel = intelByCity[selectedCity.id];

  const elevSvg = routeMetrics?.elevationProfile
    ? buildElevationSvg(routeMetrics.elevationProfile)
    : null;

  const hazards: string[] = [];
  if (
    originWeather?.conditionGroup === 'rain' ||
    originWeather?.conditionGroup === 'storm' ||
    destWeather?.conditionGroup === 'rain' ||
    destWeather?.conditionGroup === 'storm'
  ) {
    hazards.push('Wet Asphalt');
  }
  if (
    (originWeather?.windSpeedKmh ?? 0) >= 18 ||
    (destWeather?.windSpeedKmh ?? 0) >= 18
  ) {
    hazards.push('High Crosswind');
  }
  if (
    (elevSvg?.maxE ?? Math.max(originCity.defaultElevationM, destCity.defaultElevationM)) >= 2200
  ) {
    hazards.push('High Pass >2.2km');
  }
  if (originWeather && !originWeather.isDay) {
    hazards.push('Night Pass');
  }

  const handleLoadIntel = async () => {
    if (intelByCity[selectedCity.id]) return;
    setIntelLoading(true);
    setIntelError(null);
    try {
      const res = await fetch('/api/city-intel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cityId: selectedCity.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not load city intel.');
      }
      setIntelByCity((prev) => ({ ...prev, [selectedCity.id]: data as CityIntelResponse }));
    } catch (err) {
      setIntelError(err instanceof Error ? err.message : 'Unable to reach live Maps intel.');
    } finally {
      setIntelLoading(false);
    }
  };

  const applyCuratedStage = (stage: RaceStage) => {
    setOriginId(stage.originId);
    setDestId(stage.destinationId);
    setSelectedCityId(stage.originId);
  };

  const handleLaunchRoute = () => {
    onSelectStage(previewStage, true, routeMetrics);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090c10]/94 p-2 sm:p-4">
      <div className="relative flex h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-lg border border-[#3a424f] bg-[#101318] shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2b323d] bg-[#161a22] px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded border border-[#c98b24]/50 bg-[#a92d22] text-[#f4d48c]">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-black tracking-[0.12em] text-[#f0f2f5] sm:text-base">
                  NEPAL RALLY ATLAS
                </h2>
                {apiKey && (
                  <span className="inline-flex items-center gap-1 rounded-sm border border-[#3d634a] bg-[#16291d] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#86efac]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80]" />
                    Google Maps Live
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#8f99a8]">
                {NEPAL_CITIES.length} Cities · Live Weather &amp; Elevation ·{' '}
                {weatherFetchedAt
                  ? `Updated ${new Date(weatherFetchedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : weatherSource || 'Syncing telemetry...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshWeather}
              disabled={weatherLoading}
              className="flex items-center gap-1.5 rounded border border-[#3a424f] bg-[#1e242e] px-3 py-1.5 text-xs font-semibold text-[#d2d7e0] transition hover:border-[#d49428] hover:text-[#e8c67a] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
              Refresh Live Data
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Nepal map"
              className="flex h-8 w-8 items-center justify-center rounded border border-[#3a424f] bg-[#1e242e] text-[#b4bcc8] transition hover:border-[#b93126] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main 3-column Atlas Content */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left: City Directory & Live Telemetry (24 Cities) */}
          <div className="flex w-full shrink-0 flex-col border-b border-[#2b323d] bg-[#0e1116] lg:w-76 lg:border-b-0 lg:border-r">
            <div className="space-y-2 border-b border-[#232933] p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737e8f]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 24 Nepal cities..."
                  className="w-full rounded border border-[#313844] bg-[#161a22] py-1.5 pl-8 pr-3 text-xs text-[#eceff4] placeholder-[#687385] focus:border-[#d49428] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'himalaya', 'hills', 'terai'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBiomeFilter(b)}
                    className={`rounded border px-2 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                      biomeFilter === b
                        ? 'border-[#d49428] bg-[#241d12] text-[#e5be6b]'
                        : 'border-[#2c333f] bg-[#151921] text-[#8a94a6] hover:text-[#cfd5de]'
                    }`}
                  >
                    {b === 'all' ? `All (${NEPAL_CITIES.length})` : b}
                  </button>
                ))}
              </div>
            </div>

            <div className="apex-scroll max-h-48 overflow-y-auto p-2 lg:max-h-none lg:flex-1">
              <div className="space-y-1">
                {filteredCities.map((city) => {
                  const w = weatherMap[city.id];
                  const isSel = city.id === selectedCityId;
                  const isOrig = city.id === originId;
                  const isDest = city.id === destId;
                  const bStyle = getBiomeStyle(city.biome);
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => setSelectedCityId(city.id)}
                      className={`w-full rounded border px-2.5 py-2 text-left transition ${
                        isSel
                          ? 'border-[#d49428] bg-[#1b2029]'
                          : 'border-[#222832] bg-[#13171e] hover:border-[#3b4452]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: bStyle.dot }}
                          />
                          <span className="truncate text-xs font-bold text-[#eceff4]">
                            {city.name}
                          </span>
                          <span className="truncate text-[10px] text-[#7c8696]">
                            {city.nepaliName}
                          </span>
                        </div>
                        <span className="shrink-0 text-xs font-bold tabular-nums text-[#e5be6b]">
                          {w ? `${Math.round(w.temperatureC)}°C` : '—'}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-[#838e9f]">
                        <span className="tabular-nums">
                          {w ? `${w.elevationM.toLocaleString()}m` : `${city.defaultElevationM.toLocaleString()}m`} ·{' '}
                          {w ? w.conditionLabel : city.province}
                        </span>
                        <div className="flex items-center gap-1">
                          {isOrig && (
                            <span className="rounded-sm border border-[#3d634a] bg-[#192c1f] px-1.5 py-0.5 text-[9px] font-bold text-[#8fd1a6]">
                              START
                            </span>
                          )}
                          {isDest && (
                            <span className="rounded-sm border border-[#75322c] bg-[#2e1715] px-1.5 py-0.5 text-[9px] font-bold text-[#f09e97]">
                              END
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Center: Interactive Live Google Map */}
          <div className="relative min-h-[300px] flex-1 bg-[#0b0e12]">
            {apiKey ? (
              <>
                <GoogleMap
                  id="nepal-atlas-google-map"
                  mapId="DEMO_MAP_ID"
                  defaultMapTypeId="hybrid"
                  defaultCenter={{ lat: 27.95, lng: 84.35 }}
                  defaultZoom={7}
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                  mapTypeControl={true}
                  streetViewControl={true}
                  fullscreenControl={false}
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                  onClick={(ev) => {
                    const ll = ev.detail?.latLng;
                    if (!ll) return;
                    setClickedPin({ lat: ll.lat, lng: ll.lng });
                  }}
                >
                  <MapCameraControls
                    playerGps={playerGps}
                    focusToken={focusGpsToken}
                    resetToken={resetViewToken}
                    showTraffic={showTraffic}
                  />
                  <RouteOverlay
                    origin={originCity}
                    destination={destCity}
                    computeToken={computeToken}
                    onRouteMetrics={(m, err) => {
                      setRouteMetrics(m);
                      setRouteError(err);
                    }}
                  />
                  {playerGps && (
                    <AdvancedMarker
                      position={{ lat: playerGps.lat, lng: playerGps.lng }}
                      title={`Your live location (${playerGps.lat.toFixed(4)}°N, ${playerGps.lng.toFixed(4)}°E)`}
                      zIndex={80}
                    >
                      <div className="flex items-center gap-1 rounded-full border-2 border-white bg-[#15803d] px-2 py-0.5 text-[10px] font-black text-white shadow-[0_0_16px_rgba(34,197,94,0.8)]">
                        <span
                          className="inline-block text-[9px] leading-none"
                          style={{ transform: `rotate(${playerGps.headingDeg}deg)` }}
                        >
                          ▲
                        </span>
                        <span>{playerGps.onFoot ? 'YOU (FOOT)' : 'YOU'}</span>
                      </div>
                    </AdvancedMarker>
                  )}
                  {clickedPin && (
                    <AdvancedMarker
                      position={clickedPin}
                      zIndex={95}
                      title="Custom Nepal Pin"
                    >
                      <div className="flex flex-col items-center">
                        <div className="rounded-sm border border-[#f0b43b] bg-[#161108]/95 px-2 py-0.5 text-[10px] font-black text-[#ffd978] shadow-xl">
                          {clickedPin.lat.toFixed(4)}°N, {clickedPin.lng.toFixed(4)}°E
                        </div>
                        <div className="mt-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#e6392e]" />
                      </div>
                    </AdvancedMarker>
                  )}
                  {NEPAL_CITIES.map((city) => {
                    const w = weatherMap[city.id];
                    const bStyle = getBiomeStyle(city.biome);
                    const isOrig = city.id === originId;
                    const isDest = city.id === destId;
                    const isSel = city.id === selectedCityId;
                    return (
                      <AdvancedMarker
                        key={city.id}
                        position={{ lat: city.lat, lng: city.lng }}
                        onClick={() => setSelectedCityId(city.id)}
                        title={`${city.name} (${city.province})`}
                        zIndex={isOrig || isDest ? 40 : isSel ? 30 : 10}
                      >
                        <div
                          className={`flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-bold shadow-md transition ${
                            isOrig
                              ? 'scale-110 border-[#79bd8f] bg-[#214f32] text-[#f0f7f2]'
                              : isDest
                              ? 'scale-110 border-[#df7c73] bg-[#8b261d] text-[#fdf2f1]'
                              : isSel
                              ? 'scale-105 border-[#d49428] bg-[#161a22] text-[#e5be6b]'
                              : 'border-[#4a5464] bg-[#12161d]/95 text-[#e4e8ee] hover:border-[#d49428]'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: isOrig ? '#8fd1a6' : isDest ? '#f09e97' : bStyle.dot }}
                          />
                          <span>{city.name}</span>
                          {w && (
                            <span className="tabular-nums text-[#e5be6b]">
                              {Math.round(w.temperatureC)}°
                            </span>
                          )}
                        </div>
                      </AdvancedMarker>
                    );
                  })}
                </GoogleMap>
                {/* Live Camera & Traffic Action Controls */}
                <div className="pointer-events-auto absolute right-3 top-14 z-10 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowTraffic((t) => !t)}
                    className={`flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[10px] font-bold shadow-lg transition ${
                      showTraffic
                        ? 'border-[#22c55e]/75 bg-[#0d2617]/94 text-[#86efac]'
                        : 'border-[#4a5464] bg-[#12161d]/92 text-[#d4d9e2] hover:border-[#22c55e]'
                    }`}
                  >
                    <Car className="h-3.5 w-3.5" />
                    {showTraffic ? 'Traffic ON' : 'Traffic OFF'}
                  </button>
                  {playerGps && (
                    <button
                      type="button"
                      onClick={() => setFocusGpsToken((n) => n + 1)}
                      className="flex items-center gap-1.5 rounded border border-[#4ade80]/70 bg-[#0d2417]/92 px-2.5 py-1.5 text-[10px] font-bold text-[#86efac] shadow-lg transition hover:bg-[#163824]"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      My Live GPS
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setResetViewToken((n) => n + 1)}
                    className="flex items-center gap-1.5 rounded border border-[#4a5464] bg-[#12161d]/92 px-2.5 py-1.5 text-[10px] font-bold text-[#d4d9e2] shadow-lg transition hover:border-[#d49428] hover:text-[#e8c67a]"
                  >
                    <Compass className="h-3.5 w-3.5" />
                    Fit Nepal
                  </button>
                </div>
                {/* Click-Anywhere Custom Teleport Prompt */}
                {clickedPin && onTeleportToGps && (
                  <div className="pointer-events-auto absolute bottom-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-sm border border-[#f0b43b] bg-[#141008]/96 px-3.5 py-2 shadow-2xl">
                    <MapPin className="h-4 w-4 text-[#f0b43b]" />
                    <div className="text-[11px] leading-tight">
                      <div className="font-extrabold text-white">Drive Directly Here on Google Maps</div>
                      <div className="font-mono-num text-[10px] text-[#cfd8e6]">
                        {clickedPin.lat.toFixed(4)}°N, {clickedPin.lng.toFixed(4)}°E
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onTeleportToGps(clickedPin.lat, clickedPin.lng);
                        setClickedPin(null);
                        onClose();
                      }}
                      className="rounded-sm bg-[#e6392e] px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-white hover:bg-[#f2473c]"
                    >
                      Drive Here
                    </button>
                    <button
                      type="button"
                      onClick={() => setClickedPin(null)}
                      className="rounded-sm border border-white/15 px-2 py-1 text-[10px] font-bold text-white/75 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </>
            ) : (
              <LiveSatelliteNepalMap
                cities={NEPAL_CITIES}
                origin={originCity}
                destination={destCity}
                selectedCityId={selectedCityId}
                weatherMap={weatherMap}
                onSelectCity={(id) => setSelectedCityId(id)}
              />
            )}

            {/* Quick Curated Stage Strip */}
            <div className="apex-scroll pointer-events-auto absolute bottom-3 left-3 right-3 flex gap-1.5 overflow-x-auto pb-1">
              {CURATED_STAGES.slice(0, 6).map((st) => {
                const active = originId === st.originId && destId === st.destinationId;
                const rec = records[st.id];
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => applyCuratedStage(st)}
                    className={`shrink-0 rounded border px-2.5 py-1.5 text-left text-[11px] shadow-md transition ${
                      active
                        ? 'border-[#d49428] bg-[#1c1a14] text-[#e8c67a]'
                        : 'border-[#3d4554] bg-[#12161d]/95 text-[#d4d9e2] hover:border-[#d49428]/70'
                    }`}
                  >
                    <div className="font-bold">{st.name}</div>
                    <div className="text-[10px] tabular-nums text-[#8e98a8]">
                      {st.approxDistanceKm} km · {st.biome.toUpperCase()}
                      {rec?.wins ? ` · ${rec.wins}W` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected City Live Data + Elevation Chart + Route Launcher + Intel */}
          <div className="apex-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-t border-[#2b323d] bg-[#0e1116] p-3.5 lg:w-80 lg:border-l lg:border-t-0">
            {/* Active Selected City Card */}
            <div className="rounded border border-[#2f3744] bg-[#151921] p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-black text-[#f0f2f5]">{selectedCity.name}</h3>
                    <span className="text-xs text-[#838e9f]">{selectedCity.nepaliName}</span>
                  </div>
                  <p className="text-[11px] text-[#838e9f]">
                    {selectedCity.province} · {selectedCity.highwayTag}
                  </p>
                </div>
                <span
                  className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    getBiomeStyle(selectedCity.biome).badge
                  }`}
                >
                  {getBiomeStyle(selectedCity.biome).label}
                </span>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-xs">
                <div className="rounded border border-[#262c36] bg-[#101318] p-2">
                  <div className="flex items-center gap-1 text-[10px] text-[#838e9f]">
                    {selectedWeather?.conditionGroup === 'rain' ? (
                      <CloudRain className="h-3 w-3 text-[#7eb2c9]" />
                    ) : (
                      <Sun className="h-3 w-3 text-[#d49428]" />
                    )}
                    Temp
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-[#f0f2f5]">
                    {selectedWeather ? `${selectedWeather.temperatureC.toFixed(1)}°C` : '—'}
                  </div>
                  <div className="text-[10px] text-[#7a8494]">
                    {selectedWeather ? selectedWeather.conditionLabel : 'Syncing...'}
                  </div>
                </div>
                <div className="rounded border border-[#262c36] bg-[#101318] p-2">
                  <div className="flex items-center gap-1 text-[10px] text-[#838e9f]">
                    <Mountain className="h-3 w-3 text-[#9eb6c7]" />
                    Elevation
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-[#f0f2f5]">
                    {(selectedWeather?.elevationM ?? selectedCity.defaultElevationM).toLocaleString()} m
                  </div>
                  <div className="text-[10px] text-[#7a8494]">
                    {selectedWeather
                      ? selectedWeather.isDay
                        ? 'Daylight'
                        : 'Night'
                      : `${selectedCity.lat.toFixed(2)}°N`}
                  </div>
                </div>
                <div className="rounded border border-[#262c36] bg-[#101318] p-2">
                  <div className="flex items-center gap-1 text-[10px] text-[#838e9f]">
                    <Wind className="h-3 w-3 text-[#8bb3ad]" />
                    Wind / Gusts
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-[#f0f2f5]">
                    {selectedWeather ? `${Math.round(selectedWeather.windSpeedKmh)} km/h` : '—'}
                  </div>
                  <div className="text-[10px] tabular-nums text-[#7a8494]">
                    Gusts {selectedWeather ? Math.round(selectedWeather.windGustsKmh) : '—'} km/h
                  </div>
                </div>
                <div className="rounded border border-[#262c36] bg-[#101318] p-2">
                  <div className="flex items-center gap-1 text-[10px] text-[#838e9f]">
                    <CloudRain className="h-3 w-3 text-[#879cb8]" />
                    Humidity
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-[#f0f2f5]">
                    {selectedWeather ? `${selectedWeather.humidityPct}%` : '—'}
                  </div>
                  <div className="text-[10px] tabular-nums text-[#7a8494]">
                    {selectedWeather ? `${selectedWeather.precipitationMm} mm` : '—'}
                  </div>
                </div>
              </div>

              <div className="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setOriginId(selectedCity.id)}
                  className="flex-1 rounded border border-[#3d634a] bg-[#18291e] py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9dd4b0] transition hover:bg-[#213a2a]"
                >
                  Set Start
                </button>
                <button
                  type="button"
                  onClick={() => setDestId(selectedCity.id)}
                  className="flex-1 rounded border border-[#75322c] bg-[#2a1715] py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#ed9e97] transition hover:bg-[#3b1f1c]"
                >
                  Set Finish
                </button>
              </div>
            </div>

            {/* Route Builder, Elevation Chart & Mode Toggle */}
            <div className="rounded border border-[#5e4822] bg-[#151921] p-3">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#e5be6b]">
                <span className="flex items-center gap-1.5">
                  <Navigation className="h-3.5 w-3.5" /> Stage Route
                </span>
                <span className="tabular-nums text-[10px] text-[#8f99a8]">
                  DIFF {previewStage.difficulty}/5
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between text-xs text-[#f0f2f5]">
                <span className="font-bold text-[#9dd4b0]">{originCity.name}</span>
                <span className="text-[#667285]">→</span>
                <span className="font-bold text-[#ed9e97]">{destCity.name}</span>
              </div>

              <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums text-[#96a0b0]">
                <span>
                  {routeMetrics && routeMetrics.distanceMeters > 0
                    ? `${(routeMetrics.distanceMeters / 1000).toFixed(1)} km road`
                    : `~${previewStage.approxDistanceKm} km est.`}
                </span>
                <span>
                  {routeMetrics && routeMetrics.durationMillis > 0
                    ? formatDuration(routeMetrics.durationMillis)
                    : previewStage.biome.toUpperCase()}
                </span>
              </div>

              {/* Live SVG Elevation Profile Chart */}
              <div className="mt-2.5 rounded border border-[#282f3a] bg-[#0f1217] p-2">
                <div className="mb-1 flex items-center justify-between text-[10px]">
                  <span className="font-bold uppercase tracking-wider text-[#8e98a8]">
                    Elevation Profile
                  </span>
                  {elevSvg ? (
                    <span className="tabular-nums text-[#d49428]">
                      +{elevSvg.gain.toLocaleString()}m climb
                    </span>
                  ) : elevLoading ? (
                    <span className="text-[#788396]">Loading...</span>
                  ) : null}
                </div>
                {elevSvg ? (
                  <>
                    <svg viewBox={`0 0 ${elevSvg.w} ${elevSvg.h}`} className="h-14 w-full">
                      <defs>
                        <linearGradient id="elevAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#d49428" stopOpacity="0.42" />
                          <stop offset="100%" stopColor="#d49428" stopOpacity="0.04" />
                        </linearGradient>
                      </defs>
                      <path d={elevSvg.areaPath} fill="url(#elevAreaGrad)" />
                      <path
                        d={elevSvg.linePath}
                        fill="none"
                        stroke="#d49428"
                        strokeWidth="2"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <div className="mt-0.5 flex items-center justify-between text-[9px] tabular-nums text-[#7c8696]">
                      <span>Min {elevSvg.minE.toLocaleString()}m</span>
                      <span>
                        {routeMetrics?.path?.length ? 'Road Curves Active' : 'Terrain Line'}
                      </span>
                      <span>Peak {elevSvg.maxE.toLocaleString()}m</span>
                    </div>
                  </>
                ) : (
                  <div className="py-3 text-center text-[10px] text-[#6d7788]">
                    {originId === destId
                      ? 'Choose two different cities'
                      : 'Computing elevation contour...'}
                  </div>
                )}
              </div>

              {/* Hazard Badges */}
              {hazards.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {hazards.map((hz) => (
                    <span
                      key={hz}
                      className="flex items-center gap-1 rounded-sm border border-[#614722] bg-[#241b10] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#e6bd70]"
                    >
                      <AlertTriangle className="h-2.5 w-2.5" />
                      {hz}
                    </span>
                  ))}
                </div>
              )}

              {/* Race Mode Toggle: Sprint vs Circuit */}
              <div className="mt-2.5 grid grid-cols-2 gap-1 rounded border border-[#2a313c] bg-[#0f1217] p-0.5">
                <button
                  type="button"
                  onClick={() => setRaceMode('sprint')}
                  className={`rounded-sm py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                    raceMode === 'sprint'
                      ? 'bg-[#2a303b] text-[#e5be6b]'
                      : 'text-[#7c8696] hover:text-[#cbd2dc]'
                  }`}
                >
                  Point Sprint
                </button>
                <button
                  type="button"
                  onClick={() => setRaceMode('circuit')}
                  className={`rounded-sm py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                    raceMode === 'circuit'
                      ? 'bg-[#2a303b] text-[#e5be6b]'
                      : 'text-[#7c8696] hover:text-[#cbd2dc]'
                  }`}
                >
                  Circuit (2 Laps)
                </button>
              </div>

              {/* Weather & Time-of-Day Override */}
              <div className="mt-2">
                <div className="mb-1 text-[9px] font-bold uppercase tracking-wider text-[#838e9f]">
                  Conditions Override
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {WEATHER_OVERRIDE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeWeatherOverride(opt.id)}
                      className={`rounded-sm border py-1 text-[9px] font-bold uppercase tracking-wider transition ${
                        weatherOverride === opt.id
                          ? 'border-[#d49428] bg-[#241d12] text-[#e5be6b]'
                          : 'border-[#2c333f] bg-[#101318] text-[#7c8696] hover:text-[#cbd2dc]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {routeError && (
                <p className="mt-1.5 text-[10px] text-[#e0b667]">{routeError}</p>
              )}

              <div className="mt-2.5 flex flex-col gap-1.5">
                {apiKey && originId !== destId && (
                  <button
                    type="button"
                    onClick={() => setComputeToken((n) => n + 1)}
                    className="w-full rounded border border-[#3a424f] bg-[#1e242e] py-1.5 text-[11px] font-semibold text-[#d2d7e0] transition hover:border-[#d49428] hover:text-[#e8c67a]"
                  >
                    Plot Real Highway Curves
                  </button>
                )}
                <button
                  type="button"
                  disabled={originId === destId}
                  onClick={handleLaunchRoute}
                  className="flex w-full items-center justify-center gap-2 rounded border border-[#c98b24]/60 bg-[#a92d22] py-2 text-xs font-black uppercase tracking-wider text-white shadow-lg transition hover:bg-[#bf3529] disabled:opacity-40"
                >
                  <Flag className="h-3.5 w-3.5" />
                  RACE THIS ROUTE
                </button>
              </div>
            </div>

            {/* Live Google Maps Grounding City Intel */}
            <div className="rounded border border-[#2f3744] bg-[#151921] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9cc2d6]">
                  <Sparkles className="h-3.5 w-3.5" /> Route Intel
                </span>
                <button
                  type="button"
                  onClick={handleLoadIntel}
                  disabled={intelLoading}
                  className="rounded-sm border border-[#3d5666] bg-[#18252e] px-2 py-0.5 text-[10px] font-bold text-[#b4d4e3] transition hover:border-[#7eb2c9] disabled:opacity-50"
                >
                  {intelLoading ? 'Loading...' : selectedIntel ? 'Loaded' : 'Fetch Intel'}
                </button>
              </div>
              {intelError && (
                <p className="mt-2 text-[11px] text-[#e89c95]">{intelError}</p>
              )}
              {selectedIntel ? (
                <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-[#bfc7d4]">
                  <p className="whitespace-pre-line">{selectedIntel.summary}</p>
                  {selectedIntel.places.length > 0 && (
                    <div className="space-y-1 border-t border-[#262c36] pt-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#7e8899]">
                        Verified Google Maps Places
                      </div>
                      {selectedIntel.places.map((p) => (
                        <a
                          key={p.url}
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-1 rounded-sm border border-[#2a313c] bg-[#1a2029] px-2 py-1 text-[10px] text-[#9cc2d6] hover:border-[#7eb2c9]"
                        >
                          <span className="truncate">{p.name || 'Open in Google Maps'}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-[#7c8696]">
                  Tap &ldquo;Fetch Intel&rdquo; for real landmarks and riding notes around{' '}
                  {selectedCity.name}.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
