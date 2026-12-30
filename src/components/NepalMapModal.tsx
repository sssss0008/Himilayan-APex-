import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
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
  buildStageFromCities,
  type LiveCityWeather,
  type NepalCity,
  type RaceStage,
  type RouteMetrics,
  type StageRecord,
  type TerrainBiome,
} from '../data/nepalCities';

interface CityIntelResponse {
  cityId: string;
  summary: string;
  places: Array<{ name?: string; url: string }>;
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
  onSelectStage: (stage: RaceStage, startNow: boolean) => void;
  records: Record<string, StageRecord>;
}

const ROUTE_CACHE_KEY = 'himalaya-apex-route-cache-v1';

function loadCachedRoutes(): Record<string, RouteMetrics> {
  try {
    const raw = localStorage.getItem(ROUTE_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCachedRoute(key: string, metrics: RouteMetrics) {
  try {
    const all = loadCachedRoutes();
    all[key] = metrics;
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

interface RouteResultLike {
  distanceMeters?: number;
  durationMillis?: number;
  viewport?: unknown;
  createPolylines: () => PolylineLike[];
}

type ComputeRoutesPromise = Promise<{ routes?: RouteResultLike[] }>;

interface RouteOverlayProps {
  origin: NepalCity;
  destination: NepalCity;
  computeToken: number;
  onRouteMetrics: (metrics: RouteMetrics | null, error: string | null) => void;
}

/** Computes & draws the real highway route using the modern Routes library (no legacy DirectionsService). */
function RouteOverlay({
  origin,
  destination,
  computeToken,
  onRouteMetrics,
}: RouteOverlayProps) {
  const map = useMap();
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

    // Check cache first when computeToken === 1 or normal switch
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
        const lines = primaryRoute.createPolylines();
        lines.forEach((poly: PolylineLike) => {
          poly.setOptions({
            strokeColor: '#f59e0b',
            strokeOpacity: 0.92,
            strokeWeight: 5,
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
        const metrics: RouteMetrics = {
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          originId: origin.id,
          destinationId: destination.id,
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
        onMetricsRef.current(null, 'Road route unavailable — direct mountain rally profile loaded.');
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

function getBiomeStyle(biome: TerrainBiome) {
  if (biome === 'himalaya') {
    return {
      label: 'Himalaya',
      dot: '#38bdf8',
      border: 'border-sky-400/50',
      badge: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    };
  }
  if (biome === 'terai') {
    return {
      label: 'Terai Plains',
      dot: '#10b981',
      border: 'border-emerald-400/50',
      badge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    };
  }
  return {
    label: 'Mid-Hills',
    dot: '#f59e0b',
    border: 'border-amber-400/50',
    badge: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  };
}

function formatDuration(ms: number) {
  const mins = Math.round(ms / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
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
}: NepalMapModalProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const [originId, setOriginId] = useState<string>(currentStage.originId);
  const [destId, setDestId] = useState<string>(currentStage.destinationId);
  const [selectedCityId, setSelectedCityId] = useState<string>(currentStage.originId);
  const [biomeFilter, setBiomeFilter] = useState<'all' | TerrainBiome>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(() => {
    const cached = loadCachedRoutes();
    return cached[`${currentStage.originId}->${currentStage.destinationId}`] ?? null;
  });
  const [routeError, setRouteError] = useState<string | null>(null);
  const [computeToken, setComputeToken] = useState(0);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);
  const [intelByCity, setIntelByCity] = useState<Record<string, CityIntelResponse>>({});

  useEffect(() => {
    if (isOpen) {
      setOriginId(currentStage.originId);
      setDestId(currentStage.destinationId);
      setSelectedCityId(currentStage.originId);
    }
  }, [isOpen, currentStage.originId, currentStage.destinationId]);

  useEffect(() => {
    const cached = loadCachedRoutes();
    const hit = cached[`${originId}->${destId}`] ?? null;
    setRouteMetrics(hit);
    setRouteError(null);
  }, [originId, destId]);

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
  const previewStage = buildStageFromCities(originCity, destCity, routeMetrics);
  const selectedIntel = intelByCity[selectedCity.id];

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
    onSelectStage(previewStage, true);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060911]/90 p-2 sm:p-4">
      <div className="relative flex h-[92vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl border border-amber-500/30 bg-[#0d1422] shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/80 bg-[#111a2c] px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 text-amber-300">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-wide text-slate-50 sm:text-lg">
                NEPAL LIVE RALLY ATLAS
              </h2>
              <p className="text-[11px] text-slate-400">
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
              className="flex items-center gap-1.5 rounded-lg border border-slate-600/80 bg-slate-800/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-400 hover:text-amber-300 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
              Refresh Live Data
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Nepal map"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-600/80 bg-slate-800 text-slate-300 transition hover:border-red-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main 3-column Atlas Content */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {/* Left: City Directory & Live Telemetry (24 Cities) */}
          <div className="flex w-full shrink-0 flex-col border-b border-slate-700/80 bg-[#0b111d] lg:w-80 lg:border-b-0 lg:border-r">
            <div className="space-y-2 border-b border-slate-800 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search 24 Nepal cities..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'himalaya', 'hills', 'terai'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBiomeFilter(b)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium capitalize transition ${
                      biomeFilter === b
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {b === 'all' ? `All (${NEPAL_CITIES.length})` : b}
                  </button>
                ))}
              </div>
            </div>

            <div className="apex-scroll max-h-48 overflow-y-auto p-2 lg:max-h-none lg:flex-1">
              <div className="space-y-1.5">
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
                      className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                        isSel
                          ? 'border-amber-400 bg-slate-800/95'
                          : 'border-slate-800/80 bg-slate-900/70 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: bStyle.dot }}
                          />
                          <span className="truncate text-xs font-semibold text-slate-100">
                            {city.name}
                          </span>
                          <span className="truncate text-[10px] text-slate-400">
                            {city.nepaliName}
                          </span>
                        </div>
                        <span className="shrink-0 tabular-nums text-xs font-bold text-amber-300">
                          {w ? `${Math.round(w.temperatureC)}°C` : '—'}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                        <span className="tabular-nums">
                          {w ? `${w.elevationM.toLocaleString()}m` : `${city.defaultElevationM.toLocaleString()}m`} ·{' '}
                          {w ? w.conditionLabel : city.province}
                        </span>
                        <div className="flex items-center gap-1">
                          {isOrig && (
                            <span className="rounded bg-emerald-600/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                              START
                            </span>
                          )}
                          {isDest && (
                            <span className="rounded bg-red-600/30 px-1.5 py-0.5 text-[9px] font-bold text-red-300">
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
          <div className="relative min-h-[300px] flex-1 bg-slate-950">
            {apiKey ? (
              <APIProvider apiKey={apiKey} language="en" region="NP">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={{ lat: 27.95, lng: 84.35 }}
                  defaultZoom={7}
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                  mapTypeControl={true}
                  streetViewControl={false}
                  fullscreenControl={false}
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  <RouteOverlay
                    origin={originCity}
                    destination={destCity}
                    computeToken={computeToken}
                    onRouteMetrics={(m, err) => {
                      setRouteMetrics(m);
                      setRouteError(err);
                    }}
                  />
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
                          className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold shadow-lg transition ${
                            isOrig
                              ? 'border-emerald-300 bg-emerald-700 text-white scale-110'
                              : isDest
                              ? 'border-red-300 bg-red-700 text-white scale-110'
                              : isSel
                              ? 'border-amber-300 bg-slate-900 text-amber-200 scale-105'
                              : 'border-slate-500/80 bg-slate-900/95 text-slate-100 hover:border-amber-400'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: isOrig ? '#6ee7b7' : isDest ? '#fca5a5' : bStyle.dot }}
                          />
                          <span>{city.name}</span>
                          {w && (
                            <span className="tabular-nums text-amber-300">
                              {Math.round(w.temperatureC)}°
                            </span>
                          )}
                        </div>
                      </AdvancedMarker>
                    );
                  })}
                </GoogleMap>
              </APIProvider>
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-300">
                <MapPin className="mb-2 h-8 w-8 text-amber-400" />
                <p className="text-sm font-semibold">Google Maps Key Pending</p>
                <p className="mt-1 max-w-sm text-xs text-slate-400">
                  All 24 Nepal cities and live weather telemetry are active in the directory.
                </p>
              </div>
            )}

            {/* Quick Curated Stage Strip */}
            <div className="pointer-events-auto absolute bottom-3 left-3 right-3 flex gap-1.5 overflow-x-auto pb-1 apex-scroll">
              {CURATED_STAGES.slice(0, 6).map((st) => {
                const active = originId === st.originId && destId === st.destinationId;
                const rec = records[st.id];
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => applyCuratedStage(st)}
                    className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-left text-[11px] shadow-md transition ${
                      active
                        ? 'border-amber-400 bg-[#142038] text-amber-200'
                        : 'border-slate-600/80 bg-[#0d1422]/95 text-slate-200 hover:border-amber-400/60'
                    }`}
                  >
                    <div className="font-bold">{st.name}</div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {st.approxDistanceKm} km · {st.biome.toUpperCase()}
                      {rec?.wins ? ` · ${rec.wins}W` : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected City Live Data + Route Launcher + Maps Grounding */}
          <div className="apex-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-t border-slate-700/80 bg-[#0b111d] p-4 lg:w-80 lg:border-l lg:border-t-0">
            {/* Active Selected City Card */}
            <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white">{selectedCity.name}</h3>
                    <span className="text-xs text-slate-400">{selectedCity.nepaliName}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {selectedCity.province} Province · {selectedCity.highwayTag}
                  </p>
                </div>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                    getBiomeStyle(selectedCity.biome).badge
                  }`}
                >
                  {getBiomeStyle(selectedCity.biome).label}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="flex items-center gap-1 text-[10px] text-slate-400">
                    {selectedWeather?.conditionGroup === 'rain' ? (
                      <CloudRain className="h-3 w-3 text-sky-400" />
                    ) : (
                      <Sun className="h-3 w-3 text-amber-400" />
                    )}
                    Live Temp
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-white">
                    {selectedWeather ? `${selectedWeather.temperatureC.toFixed(1)}°C` : '—'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {selectedWeather ? selectedWeather.conditionLabel : 'Syncing...'}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="flex items-center gap-1 text-[10px] text-slate-400">
                    <Mountain className="h-3 w-3 text-sky-300" />
                    Elevation
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-white">
                    {(selectedWeather?.elevationM ?? selectedCity.defaultElevationM).toLocaleString()} m
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {selectedWeather
                      ? selectedWeather.isDay
                        ? 'Daylight'
                        : 'Night Conditions'
                      : `${selectedCity.lat.toFixed(2)}°N`}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="flex items-center gap-1 text-[10px] text-slate-400">
                    <Wind className="h-3 w-3 text-teal-300" />
                    Wind / Gusts
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-white">
                    {selectedWeather ? `${Math.round(selectedWeather.windSpeedKmh)} km/h` : '—'}
                  </div>
                  <div className="text-[10px] text-slate-400 tabular-nums">
                    Gusts {selectedWeather ? Math.round(selectedWeather.windGustsKmh) : '—'} km/h
                  </div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="flex items-center gap-1 text-[10px] text-slate-400">
                    <CloudRain className="h-3 w-3 text-indigo-300" />
                    Humidity / Rain
                  </div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-white">
                    {selectedWeather ? `${selectedWeather.humidityPct}%` : '—'}
                  </div>
                  <div className="text-[10px] text-slate-400 tabular-nums">
                    {selectedWeather ? `${selectedWeather.precipitationMm} mm` : '—'}
                  </div>
                </div>
              </div>

              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setOriginId(selectedCity.id)}
                  className="flex-1 rounded-lg border border-emerald-500/40 bg-emerald-600/20 py-1.5 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-600/35"
                >
                  Set as Start
                </button>
                <button
                  type="button"
                  onClick={() => setDestId(selectedCity.id)}
                  className="flex-1 rounded-lg border border-red-500/40 bg-red-600/20 py-1.5 text-[11px] font-bold text-red-200 transition hover:bg-red-600/35"
                >
                  Set as Finish
                </button>
              </div>
            </div>

            {/* Route Builder & Launch */}
            <div className="rounded-xl border border-amber-500/30 bg-slate-900/90 p-3">
              <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                <span className="flex items-center gap-1.5">
                  <Navigation className="h-3.5 w-3.5" /> Active Stage Route
                </span>
                <span className="tabular-nums text-[10px] text-slate-400">
                  DIFF {previewStage.difficulty}/5
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-100">
                <span className="font-semibold text-emerald-300">{originCity.name}</span>
                <span className="text-slate-500">⟶</span>
                <span className="font-semibold text-red-300">{destCity.name}</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                <span>
                  {routeMetrics
                    ? `${(routeMetrics.distanceMeters / 1000).toFixed(1)} km road`
                    : `~${previewStage.approxDistanceKm} km est.`}
                </span>
                <span>
                  {routeMetrics ? formatDuration(routeMetrics.durationMillis) : previewStage.biome.toUpperCase()}
                </span>
              </div>
              {routeError && (
                <p className="mt-1.5 text-[10px] text-amber-300">{routeError}</p>
              )}

              <div className="mt-2.5 flex flex-col gap-1.5">
                {apiKey && originId !== destId && (
                  <button
                    type="button"
                    onClick={() => setComputeToken((n) => n + 1)}
                    className="w-full rounded-lg border border-slate-600 bg-slate-800 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-amber-400 hover:text-amber-200"
                  >
                    Plot Real Highway Route
                  </button>
                )}
                <button
                  type="button"
                  disabled={originId === destId}
                  onClick={handleLaunchRoute}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-red-600 to-amber-500 py-2 text-xs font-extrabold tracking-wide text-white shadow-lg transition hover:brightness-110 disabled:opacity-40"
                >
                  <Flag className="h-3.5 w-3.5" />
                  RACE THIS ROUTE
                </button>
              </div>
            </div>

            {/* Live Google Maps Grounding City Intel */}
            <div className="rounded-xl border border-slate-700/80 bg-slate-900/90 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                  <Sparkles className="h-3.5 w-3.5" /> Rider Route Intel
                </span>
                <button
                  type="button"
                  onClick={handleLoadIntel}
                  disabled={intelLoading}
                  className="rounded border border-sky-500/40 bg-sky-600/20 px-2 py-0.5 text-[10px] font-semibold text-sky-200 transition hover:bg-sky-600/35 disabled:opacity-50"
                >
                  {intelLoading ? 'Loading...' : selectedIntel ? 'Loaded' : 'Fetch Maps Intel'}
                </button>
              </div>
              {intelError && (
                <p className="mt-2 text-[11px] text-rose-300">{intelError}</p>
              )}
              {selectedIntel ? (
                <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-slate-300">
                  <p className="whitespace-pre-line">{selectedIntel.summary}</p>
                  {selectedIntel.places.length > 0 && (
                    <div className="space-y-1 border-t border-slate-800 pt-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Verified Google Maps Places
                      </div>
                      {selectedIntel.places.map((p) => (
                        <a
                          key={p.url}
                          href={p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-1 rounded bg-slate-800/80 px-2 py-1 text-[10px] text-sky-300 hover:bg-slate-700"
                        >
                          <span className="truncate">{p.name || 'Open in Google Maps'}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Tap &ldquo;Fetch Maps Intel&rdquo; for real landmarks and riding notes around{' '}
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
