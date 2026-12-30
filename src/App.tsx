import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Flag,
  Map as MapIcon,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import {
  BIKE_FLEET,
  CITY_BY_ID,
  CURATED_STAGES,
  type BikeSpec,
  type LiveCityWeather,
  type RaceStage,
  type StageRecord,
} from './data/nepalCities';
import { NepalMapModal } from './components/NepalMapModal';
import { RacingEngine, type HudSnapshot } from './game/RacingEngine';

const RECORDS_STORAGE_KEY = 'himalaya-apex-records-v1';

function loadRecords(): Record<string, StageRecord> {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveRecords(records: Record<string, StageRecord>) {
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage errors
  }
}

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const tenths = Math.floor((s - Math.floor(s)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${tenths}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine | null>(null);
  const recordedFinishRef = useRef<string | null>(null);

  const [selectedBike, setSelectedBike] = useState<BikeSpec>(BIKE_FLEET[0]);
  const [currentStage, setCurrentStage] = useState<RaceStage>(CURATED_STAGES[0]);
  const [weatherMap, setWeatherMap] = useState<Record<string, LiveCityWeather>>({});
  const [weatherSource, setWeatherSource] = useState<string>('');
  const [weatherFetchedAt, setWeatherFetchedAt] = useState<string | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);

  const [mapOpen, setMapOpen] = useState<boolean>(false);
  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);
  const [records, setRecords] = useState<Record<string, StageRecord>>(loadRecords);

  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'title',
    countdownVal: 3,
    speedKmh: 0,
    gear: 1,
    position: 1,
    totalRacers: 4,
    lap: 1,
    totalLaps: 2,
    progressPct: 0,
    raceTimeSec: 0,
    nitroPct: 100,
    boosting: false,
    drafting: false,
    crosswindPush: 0,
    wetness: 0,
    topSpeedReached: 0,
    cameraMode: 'chase',
    minimapPath: '',
    minimapDots: [],
    hitFlash: 0,
    wrongWay: false,
    finishResults: [],
  });

  // Listen for Google Maps Platform demo key quota/auth events
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Fetch live meteorological & elevation data for all 24 Nepal cities
  const fetchLiveWeather = useCallback(async (force = false) => {
    setWeatherLoading(true);
    try {
      const res = await fetch(`/api/nepal-live${force ? '?refresh=1' : ''}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data?.cities) {
        setWeatherMap(data.cities);
        setWeatherSource(data.source || 'Live Meteorological Feed');
        setWeatherFetchedAt(data.fetchedAt || null);
      }
    } catch (err) {
      console.error('Live Nepal weather fetch failed:', err);
      setWeatherSource('Offline Telemetry');
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveWeather(false);
  }, [fetchLiveWeather]);

  // Mount isolated 3D engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new RacingEngine(
      mountRef.current,
      CURATED_STAGES[0],
      BIKE_FLEET[0],
      null,
      (snapshot) => {
        setHud(snapshot);
      }
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Push live weather updates into the 3D engine without rebuilding track geometry
  useEffect(() => {
    const activeWeather = weatherMap[currentStage.originId] ?? null;
    engineRef.current?.updateWeatherLive(activeWeather);
  }, [weatherMap, currentStage.originId]);

  // Save stage records on finish
  useEffect(() => {
    if (hud.phase === 'finished' && hud.raceTimeSec > 0) {
      const key = `${currentStage.id}-${hud.raceTimeSec.toFixed(2)}`;
      if (recordedFinishRef.current === key) return;
      recordedFinishRef.current = key;
      setRecords((prev) => {
        const existing = prev[currentStage.id];
        const next: StageRecord = {
          bestTimeSec: existing
            ? Math.min(existing.bestTimeSec, hud.raceTimeSec)
            : hud.raceTimeSec,
          bestPosition: existing
            ? Math.min(existing.bestPosition, hud.position)
            : hud.position,
          wins: (existing?.wins ?? 0) + (hud.position === 1 ? 1 : 0),
          plays: (existing?.plays ?? 0) + 1,
        };
        const updated = { ...prev, [currentStage.id]: next };
        saveRecords(updated);
        return updated;
      });
    } else if (hud.phase !== 'finished') {
      recordedFinishRef.current = null;
    }
  }, [hud.phase, hud.raceTimeSec, hud.position, currentStage.id]);

  // Keyboard shortcuts for Title Screen start, Map toggle, and Hide HUD
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'KeyM' && !e.repeat) {
        setMapOpen((prev) => {
          const next = !prev;
          if (next && hud.phase === 'racing') {
            engineRef.current?.togglePause();
          }
          return next;
        });
      }
      if (e.code === 'KeyH' && !e.repeat && hud.phase !== 'title') {
        setHudHidden((prev) => !prev);
      }
      if (
        (e.code === 'Enter' || e.code === 'Space') &&
        hud.phase === 'title' &&
        !mapOpen
      ) {
        e.preventDefault();
        engineRef.current?.startRace();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase, mapOpen]);

  const handleSelectBike = (bike: BikeSpec) => {
    setSelectedBike(bike);
    engineRef.current?.setBike(bike);
  };

  const handleSelectStage = (stage: RaceStage, startNow: boolean) => {
    setCurrentStage(stage);
    const w = weatherMap[stage.originId] ?? null;
    engineRef.current?.setStageAndWeather(stage, w, startNow);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const handleOpenMap = () => {
    if (hud.phase === 'racing' || hud.phase === 'countdown') {
      engineRef.current?.togglePause();
    }
    setMapOpen(true);
  };

  const handleNextStage = () => {
    const idx = CURATED_STAGES.findIndex((s) => s.id === currentStage.id);
    const nextStage = CURATED_STAGES[(idx + 1) % CURATED_STAGES.length];
    handleSelectStage(nextStage, true);
  };

  const originCity = CITY_BY_ID[currentStage.originId];
  const destCity = CITY_BY_ID[currentStage.destinationId];
  const activeWeather = weatherMap[currentStage.originId];
  const stageRecord = records[currentStage.id];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1019]">
      {/* Demo Key Quota Banner (Case A) */}
      {quotaExceeded && (
        <div className="sticky top-0 z-50 border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900 shadow-sm md:text-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-amber-950 underline hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Isolated 3D WebGL Canvas Mount (Zero React re-render teardown) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Impact Hit Flash Vignette */}
      {hud.hitFlash > 0.05 && (
        <div
          className="pointer-events-none absolute inset-0 z-10 border-[12px] border-red-500/70"
          style={{ opacity: Math.min(1, hud.hitFlash) }}
        />
      )}

      {/* Subtle Nitro Speed Lines */}
      {hud.phase === 'racing' && hud.boosting && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {[12, 24, 76, 88].map((leftPct, i) => (
            <div
              key={leftPct}
              className="animate-speed-line absolute top-0 h-40 w-[2px] bg-sky-300/70"
              style={{ left: `${leftPct}%`, animationDelay: `${i * 0.08}s` }}
            />
          ))}
        </div>
      )}

      {/* ============================ TITLE SCREEN ============================ */}
      {hud.phase === 'title' && !mapOpen && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
          {/* Top-left Bespoke Inline SVG Title Lockup */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-md">
              <svg
                viewBox="0 0 380 86"
                className="h-auto w-72 sm:w-96 drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
                aria-label="Himalaya Apex"
              >
                <defs>
                  <linearGradient id="peakGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f8fafc" />
                    <stop offset="55%" stopColor="#bae6fd" />
                    <stop offset="100%" stopColor="#38bdf8" />
                  </linearGradient>
                  <linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#dc2626" />
                    <stop offset="50%" stopColor="#f5b700" />
                    <stop offset="100%" stopColor="#2563eb" />
                  </linearGradient>
                </defs>
                {/* Stylized Himalayan Range silhouette */}
                <path
                  d="M8 48 L36 14 L52 34 L68 8 L88 38 L104 22 L124 48 Z"
                  fill="url(#peakGrad)"
                  opacity="0.95"
                />
                <path
                  d="M36 14 L43 26 L30 27 Z M68 8 L77 25 L59 24 Z"
                  fill="#0f172a"
                  opacity="0.22"
                />
                <rect x="8" y="54" width="356" height="4" rx="2" fill="url(#accentGrad)" />
                <text
                  x="132"
                  y="38"
                  fill="#f8fafc"
                  fontSize="30"
                  fontWeight="900"
                  letterSpacing="2"
                  fontFamily="system-ui, -apple-system, sans-serif"
                >
                  HIMALAYA
                </text>
                <text
                  x="132"
                  y="78"
                  fill="#f5b700"
                  fontSize="26"
                  fontWeight="800"
                  letterSpacing="7"
                  fontFamily="system-ui, -apple-system, sans-serif"
                >
                  APEX · NEPAL
                </text>
              </svg>
              <p className="mt-2 inline-block rounded-lg border border-slate-600/70 bg-[#0b1019]/85 px-3 py-1 text-xs font-medium text-slate-200">
                24 Nepal Cities · Live Weather &amp; Elevation · Google Maps Rally
              </p>
            </div>

            {/* Active Stage & Live Weather Chip */}
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <div className="rounded-xl border border-amber-500/40 bg-[#0b1019]/88 px-3.5 py-2.5 text-right shadow-xl">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  Selected Stage
                </div>
                <div className="text-sm font-extrabold text-white">
                  {originCity?.name} → {destCity?.name}
                </div>
                <div className="mt-0.5 flex items-center justify-end gap-2 text-[11px] tabular-nums text-slate-300">
                  <span>{currentStage.approxDistanceKm} km</span>
                  <span>·</span>
                  <span className="uppercase text-sky-300">{currentStage.biome}</span>
                  {activeWeather && (
                    <>
                      <span>·</span>
                      <span className="font-semibold text-amber-300">
                        {Math.round(activeWeather.temperatureC)}°C · {activeWeather.elevationM.toLocaleString()}m
                      </span>
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-600/80 bg-[#0b1019]/88 text-slate-200 transition hover:border-amber-400 hover:text-amber-300"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Bottom-center Compact Title Action Bar & Bike Selector */}
          <div className="pointer-events-auto mx-auto flex w-full max-w-3xl flex-col items-center gap-3">
            {/* Machine selector */}
            <div className="flex flex-wrap justify-center gap-2">
              {BIKE_FLEET.map((bike) => {
                const active = selectedBike.id === bike.id;
                return (
                  <button
                    key={bike.id}
                    type="button"
                    onClick={() => handleSelectBike(bike)}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? 'border-amber-400 bg-[#131d30]/95 shadow-lg'
                        : 'border-slate-700/80 bg-[#0b1019]/82 hover:border-slate-500'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-white/40"
                      style={{ backgroundColor: bike.primaryColor }}
                    />
                    <div>
                      <div className="text-xs font-extrabold text-white">{bike.name}</div>
                      <div className="text-[10px] tabular-nums text-slate-400">
                        {bike.badge} · {bike.topSpeedKmh} km/h
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Primary CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startRace()}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-red-600 via-red-500 to-amber-500 px-8 py-3 text-sm font-black tracking-wider text-white shadow-xl transition hover:scale-[1.02] hover:brightness-110 active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                START RACE
              </button>
              <button
                type="button"
                onClick={handleOpenMap}
                className="flex items-center gap-2 rounded-xl border border-amber-400/60 bg-[#0d1422]/92 px-5 py-3 text-sm font-bold text-amber-200 shadow-lg transition hover:border-amber-300 hover:bg-[#17233b]"
              >
                <MapIcon className="h-4 w-4" />
                NEPAL LIVE MAP (24 CITIES)
              </button>
            </div>

            <p className="text-[11px] font-medium tracking-wide text-slate-200/90 drop-shadow">
              WASD / Arrows Steer &amp; Throttle · Shift / Space Nitro · M Live Map · C Cam · Esc Pause
            </p>
          </div>
        </div>
      )}

      {/* ============================ ACTIVE RACE HUD ============================ */}
      {hud.phase !== 'title' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Perimeter Row */}
          {!hudHidden && (
            <div className="flex items-start justify-between gap-3">
              {/* Top-Left: Position, Lap, Live Weather */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-3 rounded-xl border border-slate-600/80 bg-[#0b1019]/88 px-3.5 py-2 shadow-lg">
                  <div className="border-r border-slate-700 pr-3">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      POS
                    </div>
                    <div className="text-2xl font-black leading-none tabular-nums text-amber-400">
                      {hud.position}
                      <span className="text-xs font-semibold text-slate-400">
                        /{hud.totalRacers}
                      </span>
                    </div>
                  </div>
                  <div className="border-r border-slate-700 pr-3">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      LAP
                    </div>
                    <div className="text-xl font-black leading-none tabular-nums text-white">
                      {hud.lap}
                      <span className="text-xs font-semibold text-slate-400">
                        /{hud.totalLaps}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      {originCity?.name} → {destCity?.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10px] tabular-nums text-slate-300">
                      <span className="flex items-center gap-1">
                        {activeWeather?.conditionGroup === 'rain' ? (
                          <CloudRain className="h-3 w-3 text-sky-400" />
                        ) : (
                          <Sun className="h-3 w-3 text-amber-400" />
                        )}
                        {activeWeather ? `${Math.round(activeWeather.temperatureC)}°C` : '—'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Mountain className="h-3 w-3 text-sky-300" />
                        {(activeWeather?.elevationM ?? originCity?.defaultElevationM ?? 1400).toLocaleString()}m
                      </span>
                      <span className="flex items-center gap-1">
                        <Wind className="h-3 w-3 text-teal-300" />
                        {activeWeather ? `${Math.round(activeWeather.windSpeedKmh)} km/h` : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Condition Alerts (only when relevant) */}
                {(hud.drafting || hud.wetness > 0.3 || Math.abs(hud.crosswindPush) > 0.35) && (
                  <div className="flex flex-wrap gap-1.5">
                    {hud.drafting && (
                      <span className="rounded-md border border-sky-400/60 bg-sky-600/30 px-2 py-0.5 text-[10px] font-bold text-sky-100">
                        SLIPSTREAM +SPEED
                      </span>
                    )}
                    {hud.wetness > 0.3 && (
                      <span className="rounded-md border border-blue-400/50 bg-blue-900/75 px-2 py-0.5 text-[10px] font-bold text-blue-100">
                        WET ASPHALT
                      </span>
                    )}
                    {Math.abs(hud.crosswindPush) > 0.35 && (
                      <span className="rounded-md border border-amber-400/50 bg-amber-900/75 px-2 py-0.5 text-[10px] font-bold text-amber-100">
                        CROSSWIND {hud.crosswindPush > 0 ? '→' : '←'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Top-Right: Timer & Quick Action Buttons */}
              <div className="flex flex-col items-end gap-2">
                <div className="rounded-xl border border-slate-600/80 bg-[#0b1019]/88 px-3.5 py-2 text-right shadow-lg">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    RACE TIME
                  </div>
                  <div className="text-xl font-black leading-none tabular-nums text-white">
                    {formatTime(hud.raceTimeSec)}
                  </div>
                  <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-red-500 to-amber-400"
                      style={{ width: `${hud.progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="pointer-events-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.cycleCamera()}
                    title="Switch Camera (C)"
                    className="flex h-8 items-center gap-1 rounded-lg border border-slate-600/80 bg-[#0b1019]/88 px-2.5 text-[11px] font-semibold text-slate-200 hover:border-amber-400"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span className="uppercase">{hud.cameraMode}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenMap}
                    title="Open Nepal Live Map (M)"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-600/80 bg-[#0b1019]/88 text-amber-300 hover:border-amber-400"
                  >
                    <Compass className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    title="Toggle Audio"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-600/80 bg-[#0b1019]/88 text-slate-200 hover:border-amber-400"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.togglePause()}
                    title="Pause (Esc)"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-600/80 bg-[#0b1019]/88 text-slate-200 hover:border-amber-400"
                  >
                    <Pause className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Countdown Center Display */}
          {hud.phase === 'countdown' && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-8xl font-black tabular-nums text-amber-400 drop-shadow-[0_6px_18px_rgba(0,0,0,0.8)]">
                {hud.countdownVal > 0 ? hud.countdownVal : 'GO!'}
              </div>
            </div>
          )}

          {/* Bottom Perimeter Row: Minimap + Collapsible Speed/Nitro Dock */}
          <div className="flex items-end justify-between gap-3">
            {/* Live Curved Track Minimap */}
            {!hudHidden ? (
              <div className="hidden rounded-xl border border-slate-600/80 bg-[#0b1019]/85 p-1.5 shadow-lg sm:block">
                <svg viewBox="0 0 128 128" className="h-28 w-28">
                  <path
                    d={hud.minimapPath}
                    fill="none"
                    stroke="#475569"
                    strokeWidth="6"
                    strokeLinejoin="round"
                  />
                  <path
                    d={hud.minimapPath}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                  {hud.minimapDots.map((dot, idx) => (
                    <circle
                      key={idx}
                      cx={dot.x}
                      cy={dot.y}
                      r={dot.isPlayer ? 5.2 : 3.6}
                      fill={dot.color}
                      stroke={dot.isPlayer ? '#fef08a' : '#0f172a'}
                      strokeWidth={dot.isPlayer ? 2 : 1}
                    />
                  ))}
                </svg>
              </div>
            ) : (
              <div />
            )}

            {/* Collapsible Speedometer / Nitro Cluster */}
            <div className="pointer-events-auto mx-auto flex flex-col items-center">
              <button
                type="button"
                onClick={() => setHudHidden((h) => !h)}
                className="mb-1 flex items-center gap-1 rounded-t-md border border-b-0 border-slate-600/70 bg-[#0b1019]/82 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300 hover:text-amber-300"
              >
                {hudHidden ? (
                  <>
                    <ChevronUp className="h-3 w-3" /> Show HUD (H)
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3" /> Hide HUD (H)
                  </>
                )}
              </button>
              {!hudHidden && (
                <div className="flex items-center gap-4 rounded-xl border border-slate-600/80 bg-[#0b1019]/90 px-4 py-2.5 shadow-xl">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-4xl font-black leading-none tabular-nums text-white">
                      {hud.speedKmh}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      km/h
                    </span>
                  </div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-400/50 bg-slate-900 text-sm font-black tabular-nums text-amber-300">
                    G{hud.gear}
                  </div>
                  <div className="w-28 sm:w-36">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
                      <span className="flex items-center gap-1 text-sky-300">
                        <Zap className="h-3 w-3" /> NITRO
                      </span>
                      <span className="tabular-nums text-slate-300">{hud.nitroPct}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full transition-all duration-75 ${
                          hud.boosting
                            ? 'bg-sky-300'
                            : 'bg-gradient-to-r from-sky-500 to-amber-400'
                        }`}
                        style={{ width: `${hud.nitroPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="hidden w-28 sm:block" />
          </div>

          {/* Mobile Touch Controls */}
          {!hudHidden && hud.phase === 'racing' && (
            <div className="pointer-events-auto flex items-center justify-between gap-2 pb-1 sm:hidden">
              <div className="flex gap-2">
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setTouchInput('left', true)}
                  onPointerUp={() => engineRef.current?.setTouchInput('left', false)}
                  onPointerLeave={() => engineRef.current?.setTouchInput('left', false)}
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-600 bg-[#0b1019]/88 text-lg font-bold text-white"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setTouchInput('right', true)}
                  onPointerUp={() => engineRef.current?.setTouchInput('right', false)}
                  onPointerLeave={() => engineRef.current?.setTouchInput('right', false)}
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-600 bg-[#0b1019]/88 text-lg font-bold text-white"
                >
                  ▶
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setTouchInput('nitro', true)}
                  onPointerUp={() => engineRef.current?.setTouchInput('nitro', false)}
                  onPointerLeave={() => engineRef.current?.setTouchInput('nitro', false)}
                  className="flex h-12 items-center justify-center rounded-xl border border-sky-400 bg-sky-600/80 px-3 text-xs font-black text-white"
                >
                  NOS
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setTouchInput('throttle', true)}
                  onPointerUp={() => engineRef.current?.setTouchInput('throttle', false)}
                  onPointerLeave={() => engineRef.current?.setTouchInput('throttle', false)}
                  className="flex h-12 items-center justify-center rounded-xl border border-amber-400 bg-red-600/90 px-4 text-xs font-black text-white"
                >
                  GAS
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================ PAUSE MODAL ============================ */}
      {hud.phase === 'paused' && !mapOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060911]/82 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-amber-500/40 bg-[#0d1422] p-6 text-center shadow-2xl">
            <h2 className="text-2xl font-black tracking-wide text-white">PAUSED</h2>
            <p className="mt-1 text-xs text-slate-400">
              {originCity?.name} → {destCity?.name} · Lap {hud.lap}/{hud.totalLaps}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 py-2.5 text-sm font-extrabold text-white"
              >
                <Play className="h-4 w-4 fill-current" /> RESUME
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startRace()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800 py-2.5 text-sm font-bold text-slate-100 hover:border-amber-400"
              >
                <RotateCcw className="h-4 w-4" /> RESTART STAGE
              </button>
              <button
                type="button"
                onClick={handleOpenMap}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2.5 text-sm font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <MapIcon className="h-4 w-4" /> NEPAL LIVE MAP
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full rounded-xl py-2 text-xs font-semibold text-slate-400 hover:text-white"
              >
                Back to Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================ FINISH MODAL ============================ */}
      {hud.phase === 'finished' && !mapOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060911]/86 p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/50 bg-[#0d1422] p-6 shadow-2xl">
            <div className="flex items-center justify-center gap-2 text-amber-400">
              <Trophy className="h-7 w-7" />
              <span className="text-xs font-bold uppercase tracking-widest">
                Stage Complete
              </span>
            </div>
            <h2 className="mt-1 text-center text-3xl font-black text-white">
              {hud.position === 1
                ? '1ST PLACE VICTORY!'
                : `${hud.position}${
                    hud.position === 2 ? 'ND' : hud.position === 3 ? 'RD' : 'TH'
                  } PLACE FINISH`}
            </h2>
            <p className="mt-1 text-center text-xs text-slate-400">
              {originCity?.name} → {destCity?.name} · Top Speed{' '}
              <span className="tabular-nums text-sky-300">{hud.topSpeedReached} km/h</span>
            </p>

            <div className="mt-4 space-y-1.5 rounded-xl border border-slate-700/80 bg-slate-950/70 p-3">
              {hud.finishResults.map((res, idx) => (
                <div
                  key={res.name}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                    res.isPlayer
                      ? 'border border-amber-400/50 bg-amber-500/15 font-extrabold text-white'
                      : 'text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-4 tabular-nums text-slate-400">{idx + 1}.</span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: res.color }}
                    />
                    <span>{res.name}</span>
                  </div>
                  <span className="tabular-nums">{formatTime(res.timeSec)}</span>
                </div>
              ))}
            </div>

            {stageRecord && (
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                <span>Best Time: {formatTime(stageRecord.bestTimeSec)}</span>
                <span>Stage Wins: {stageRecord.wins}</span>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startRace()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 py-2.5 text-xs font-bold text-slate-100 hover:border-amber-400"
              >
                <RotateCcw className="h-3.5 w-3.5" /> RETRY
              </button>
              <button
                type="button"
                onClick={handleNextStage}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 py-2.5 text-xs font-extrabold text-white hover:brightness-110"
              >
                <Flag className="h-3.5 w-3.5" /> NEXT STAGE
              </button>
            </div>
            <button
              type="button"
              onClick={handleOpenMap}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/25"
            >
              <MapIcon className="h-3.5 w-3.5" /> Pick From 24 Cities on Live Map
            </button>
          </div>
        </div>
      )}

      {/* ============================ NEPAL LIVE GOOGLE MAPS ATLAS ============================ */}
      <NepalMapModal
        isOpen={mapOpen}
        onClose={() => setMapOpen(false)}
        weatherMap={weatherMap}
        weatherSource={weatherSource}
        weatherFetchedAt={weatherFetchedAt}
        weatherLoading={weatherLoading}
        onRefreshWeather={() => fetchLiveWeather(true)}
        currentStage={currentStage}
        onSelectStage={handleSelectStage}
        records={records}
      />
    </div>
  );
}
