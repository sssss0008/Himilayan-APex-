import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Aperture,
  Camera,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudRain,
  Compass,
  Download,
  Film,
  Flag,
  Flame,
  Map as MapIcon,
  Mountain,
  Paintbrush,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BIKE_FLEET,
  CITY_BY_ID,
  CURATED_STAGES,
  DEFAULT_LIVERIES,
  TOUR_CHAMPIONSHIP,
  getDailyChallenge,
  type BikeLivery,
  type BikeSpec,
  type BikeUpgrades,
  type DailyChallenge,
  type LiveCityWeather,
  type MedalTier,
  type PlayerGarageState,
  type RaceStage,
  type RouteMetrics,
  type StageRecord,
  type WeatherOverride,
} from './data/nepalCities';
import { BikeGarageModal } from './components/BikeGarageModal';
import { CloudLeaderboardModal } from './components/CloudLeaderboardModal';
import { NepalMapModal } from './components/NepalMapModal';
import { NepalTourModal } from './components/NepalTourModal';
import { auth } from './lib/firebase';
import { syncRaceToCloud, type CloudLeaderboardEntry } from './lib/cloudSync';
import {
  RacingEngine,
  type AiDifficulty,
  type HudSnapshot,
  type ReplayCameraMode,
} from './game/RacingEngine';

const RECORDS_STORAGE_KEY = 'himalaya-apex-records-v1';
const GARAGE_STORAGE_KEY = 'himalaya-apex-garage-v1';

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

function makeDefaultUpgrades(): Record<string, BikeUpgrades> {
  return Object.fromEntries(
    BIKE_FLEET.map((b) => [b.id, { engine: 0, handling: 0, nitro: 0 }])
  );
}

function loadGarage(): PlayerGarageState {
  const defaultUpgrades = makeDefaultUpgrades();
  try {
    const raw = localStorage.getItem(GARAGE_STORAGE_KEY);
    if (!raw) {
      return { credits: 350, liveries: { ...DEFAULT_LIVERIES }, upgrades: defaultUpgrades };
    }
    const parsed = JSON.parse(raw) as Partial<PlayerGarageState>;
    return {
      credits: typeof parsed.credits === 'number' ? parsed.credits : 350,
      liveries: { ...DEFAULT_LIVERIES, ...(parsed.liveries ?? {}) },
      upgrades: { ...defaultUpgrades, ...(parsed.upgrades ?? {}) },
      completedDailyKey: parsed.completedDailyKey,
    };
  } catch {
    return { credits: 350, liveries: { ...DEFAULT_LIVERIES }, upgrades: defaultUpgrades };
  }
}

function saveGarage(state: PlayerGarageState) {
  try {
    localStorage.setItem(GARAGE_STORAGE_KEY, JSON.stringify(state));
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

function computeMedal(stageId: string, timeSec: number, pos: number): MedalTier {
  const ev = TOUR_CHAMPIONSHIP.find((e) => e.id === stageId);
  if (!ev) return pos === 1 ? 'gold' : pos === 2 ? 'silver' : pos === 3 ? 'bronze' : 'none';
  if (timeSec <= ev.goldTimeSec || pos === 1) return 'gold';
  if (timeSec <= ev.silverTimeSec || pos === 2) return 'silver';
  if (timeSec <= ev.bronzeTimeSec || pos === 3) return 'bronze';
  return 'none';
}

const MEDAL_RANK: Record<MedalTier, number> = {
  none: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
};

const REPLAY_CAMS: Array<{ id: ReplayCameraMode; label: string }> = [
  { id: 'broadcast', label: 'Broadcast' },
  { id: 'heli', label: 'Heli' },
  { id: 'chase', label: 'Chase' },
  { id: 'axle', label: 'Axle' },
];

const REPLAY_SPEEDS = [0.5, 1, 2];

const AI_DIFFICULTIES: Array<{ id: AiDifficulty; label: string }> = [
  { id: 'novice', label: 'Novice' },
  { id: 'pro', label: 'Pro' },
  { id: 'sherpa', label: 'Sherpa' },
];

type PhotoFilter = 'natural' | 'alpine' | 'golden' | 'mono';

const PHOTO_FILTERS: Array<{ id: PhotoFilter; label: string; css: string }> = [
  { id: 'natural', label: 'Natural', css: 'none' },
  { id: 'alpine', label: 'Alpine Cold', css: 'contrast(1.08) saturate(0.88) hue-rotate(8deg)' },
  { id: 'golden', label: 'Golden Film', css: 'contrast(1.06) sepia(0.24) saturate(1.18)' },
  { id: 'mono', label: 'Monochrome', css: 'grayscale(1) contrast(1.22)' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine | null>(null);
  const recordedFinishRef = useRef<string | null>(null);

  const dailyChallenge = useMemo(() => getDailyChallenge(), []);

  const [selectedBike, setSelectedBike] = useState<BikeSpec>(BIKE_FLEET[0]);
  const [currentStage, setCurrentStage] = useState<RaceStage>(CURATED_STAGES[0]);
  const [activeRouteMetrics, setActiveRouteMetrics] = useState<RouteMetrics | null>(null);
  const [weatherOverride, setWeatherOverride] = useState<WeatherOverride>('live');
  const [weatherMap, setWeatherMap] = useState<Record<string, LiveCityWeather>>({});
  const [weatherSource, setWeatherSource] = useState<string>('');
  const [weatherFetchedAt, setWeatherFetchedAt] = useState<string | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);

  const [mapOpen, setMapOpen] = useState<boolean>(false);
  const [garageOpen, setGarageOpen] = useState<boolean>(false);
  const [tourOpen, setTourOpen] = useState<boolean>(false);
  const [cloudOpen, setCloudOpen] = useState<boolean>(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<string>('');
  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);
  const [records, setRecords] = useState<Record<string, StageRecord>>(loadRecords);
  const [garage, setGarage] = useState<PlayerGarageState>(loadGarage);
  const [dailyBonusAwarded, setDailyBonusAwarded] = useState<number>(0);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('pro');
  const [photoYaw, setPhotoYaw] = useState<number>(0.72);
  const [photoPitch, setPhotoPitch] = useState<number>(1.9);
  const [photoDist, setPhotoDist] = useState<number>(5.4);
  const [photoFov, setPhotoFov] = useState<number>(46);
  const [photoDof, setPhotoDof] = useState<number>(2);
  const [photoFilter, setPhotoFilter] = useState<PhotoFilter>('natural');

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
    drifting: false,
    airborne: false,
    crosswindPush: 0,
    wetness: 0,
    topSpeedReached: 0,
    overtakes: 0,
    cameraMode: 'chase',
    minimapPath: '',
    minimapDots: [],
    hitFlash: 0,
    finishResults: [],
    replayTimeSec: 0,
    replayDurationSec: 0,
    replayPlaying: false,
    replaySpeed: 1,
    replayCam: 'broadcast',
    replayHighlights: [],
    creditsEarned: 0,
    gradePct: 0,
    gForceLat: 0,
    gForceLong: 0,
    currentElevationM: 1400,
    sectorName: 'Sector 1 · Launch',
    splitDeltaSec: null,
    hasGhost: false,
    recordedGhost: [],
    weatherOverride: 'live',
    horning: false,
    yakAhead: false,
    photoMode: false,
    aiDifficulty: 'pro',
    lightningFlash: 0,
    turboPct: 100,
    turboActive: false,
    slowMo: false,
    challengeName: null,
  });

  // Subscribe to Firebase Auth state for Cloud Sync & Leaderboards
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
    });
    return () => unsub();
  }, []);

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
    const initialGarage = loadGarage();
    const initialRecs = loadRecords();
    const initialBikeId = BIKE_FLEET[0].id;
    engine.setLivery(initialGarage.liveries[initialBikeId] ?? DEFAULT_LIVERIES[initialBikeId]);
    engine.setUpgrades(
      initialGarage.upgrades[initialBikeId] ?? { engine: 0, handling: 0, nitro: 0 }
    );
    engine.setGhostSamples(initialRecs[CURATED_STAGES[0].id]?.ghost);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync showroom orbit camera when garage modal opens/closes on title screen
  useEffect(() => {
    engineRef.current?.setShowroomMode(garageOpen && hud.phase === 'title');
  }, [garageOpen, hud.phase]);

  // Push live weather updates into the 3D engine without rebuilding track geometry
  useEffect(() => {
    const activeWeather = weatherMap[currentStage.originId] ?? null;
    engineRef.current?.updateWeatherLive(activeWeather);
  }, [weatherMap, currentStage.originId]);

  // Save stage records, medals, ghost bike, & award credits once on finish
  useEffect(() => {
    if (hud.phase === 'finished' && hud.raceTimeSec > 0) {
      const key = `${currentStage.id}-${hud.raceTimeSec.toFixed(2)}`;
      if (recordedFinishRef.current === key) return;
      recordedFinishRef.current = key;

      const earnedMedal = computeMedal(currentStage.id, hud.raceTimeSec, hud.position);

      setRecords((prev) => {
        const existing = prev[currentStage.id];
        const isNewBest = !existing || hud.raceTimeSec < existing.bestTimeSec;
        const bestMedal: MedalTier =
          !existing?.medal || MEDAL_RANK[earnedMedal] > MEDAL_RANK[existing.medal]
            ? earnedMedal
            : existing.medal;
        const next: StageRecord = {
          bestTimeSec: isNewBest ? hud.raceTimeSec : existing.bestTimeSec,
          bestPosition: existing ? Math.min(existing.bestPosition, hud.position) : hud.position,
          wins: (existing?.wins ?? 0) + (hud.position === 1 ? 1 : 0),
          plays: (existing?.plays ?? 0) + 1,
          medal: bestMedal,
          ghost:
            isNewBest && hud.recordedGhost.length >= 2
              ? hud.recordedGhost
              : existing?.ghost,
        };
        const updated = { ...prev, [currentStage.id]: next };
        saveRecords(updated);
        return updated;
      });

      const isDaily = currentStage.id === dailyChallenge.stage.id;
      const dailyNotYetClaimed = isDaily && garage.completedDailyKey !== dailyChallenge.dateKey;
      const bonusDaily = dailyNotYetClaimed ? dailyChallenge.bonusCredits : 0;
      setDailyBonusAwarded(bonusDaily);

      const totalCreditGain = hud.creditsEarned + bonusDaily;
      if (totalCreditGain > 0 || dailyNotYetClaimed) {
        setGarage((prev) => {
          const updated: PlayerGarageState = {
            ...prev,
            credits: prev.credits + totalCreditGain,
            completedDailyKey: dailyNotYetClaimed ? dailyChallenge.dateKey : prev.completedDailyKey,
          };
          saveGarage(updated);
          return updated;
        });
      }

      // Sync finish telemetry to Cloud Leaderboard when verified Google account is connected
      if (cloudUser?.emailVerified) {
        setCloudSyncStatus('Syncing result to cloud...');
        const oName = CITY_BY_ID[currentStage.originId]?.name ?? currentStage.originId;
        const dName = CITY_BY_ID[currentStage.destinationId]?.name ?? currentStage.destinationId;
        const activeCol =
          (garage.liveries[selectedBike.id] ?? DEFAULT_LIVERIES[selectedBike.id]).primaryColor;
        syncRaceToCloud({
          user: cloudUser,
          stageId: currentStage.id,
          originName: oName,
          destName: dName,
          bikeId: selectedBike.id,
          bikeName: selectedBike.name,
          primaryColor: activeCol,
          timeSec: hud.raceTimeSec,
          topSpeedKmh: hud.topSpeedReached,
          position: hud.position,
          medal: earnedMedal,
          difficulty: aiDifficulty,
          localCredits: garage.credits + totalCreditGain,
        })
          .then((res) => {
            setCloudSyncStatus(res.newBest ? 'New Cloud PB Saved!' : 'Synced to Cloud');
          })
          .catch((err) => {
            console.error('Cloud race sync failed:', err);
            setCloudSyncStatus('Cloud sync unavailable');
          });
      } else {
        setCloudSyncStatus('Sign in via Cloud Hub to sync');
      }
    } else if (hud.phase !== 'finished' && hud.phase !== 'replay') {
      recordedFinishRef.current = null;
      setDailyBonusAwarded(0);
      setCloudSyncStatus('');
    }
  }, [
    hud.phase,
    hud.raceTimeSec,
    hud.position,
    hud.creditsEarned,
    hud.recordedGhost,
    hud.topSpeedReached,
    currentStage.id,
    currentStage.originId,
    currentStage.destinationId,
    dailyChallenge,
    garage.completedDailyKey,
    garage.credits,
    garage.liveries,
    selectedBike.id,
    selectedBike.name,
    aiDifficulty,
    cloudUser,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'KeyM' && !e.repeat) {
        setGarageOpen(false);
        setTourOpen(false);
        setCloudOpen(false);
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
        !mapOpen &&
        !garageOpen &&
        !tourOpen &&
        !cloudOpen
      ) {
        e.preventDefault();
        engineRef.current?.startRace();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase, mapOpen, garageOpen, tourOpen, cloudOpen]);

  const activeLivery: BikeLivery =
    garage.liveries[selectedBike.id] ?? DEFAULT_LIVERIES[selectedBike.id];
  const activeUpgrades: BikeUpgrades = garage.upgrades[selectedBike.id] ?? {
    engine: 0,
    handling: 0,
    nitro: 0,
  };

  const handleSelectBike = (bike: BikeSpec) => {
    setSelectedBike(bike);
    const liv = garage.liveries[bike.id] ?? DEFAULT_LIVERIES[bike.id];
    const upg = garage.upgrades[bike.id] ?? { engine: 0, handling: 0, nitro: 0 };
    engineRef.current?.setBike(bike, liv, upg);
  };

  const handleChangeLivery = (next: BikeLivery) => {
    setGarage((prev) => {
      const updated: PlayerGarageState = {
        ...prev,
        liveries: { ...prev.liveries, [selectedBike.id]: next },
      };
      saveGarage(updated);
      return updated;
    });
    engineRef.current?.setLivery(next);
  };

  const handleBuyUpgrade = (key: keyof BikeUpgrades, cost: number) => {
    setGarage((prev) => {
      const cur = prev.upgrades[selectedBike.id] ?? { engine: 0, handling: 0, nitro: 0 };
      if (cur[key] >= 3 || prev.credits < cost) return prev;
      const nextUpg: BikeUpgrades = { ...cur, [key]: cur[key] + 1 };
      engineRef.current?.setUpgrades(nextUpg);
      const updated: PlayerGarageState = {
        ...prev,
        credits: prev.credits - cost,
        upgrades: { ...prev.upgrades, [selectedBike.id]: nextUpg },
      };
      saveGarage(updated);
      return updated;
    });
  };

  const handleChangeWeatherOverride = (ov: WeatherOverride) => {
    setWeatherOverride(ov);
    engineRef.current?.setWeatherOverride(ov);
  };

  const handleSelectStage = (
    stage: RaceStage,
    startNow: boolean,
    routeMetrics?: RouteMetrics | null,
    override?: WeatherOverride
  ) => {
    setCurrentStage(stage);
    setActiveRouteMetrics(routeMetrics ?? null);
    if (override) {
      setWeatherOverride(override);
      engineRef.current?.setWeatherOverride(override);
    }
    const w = weatherMap[stage.originId] ?? null;
    const savedGhost = records[stage.id]?.ghost;
    engineRef.current?.setStageAndWeather(stage, w, startNow, routeMetrics, savedGhost);
  };

  const handleStartDaily = (challenge: DailyChallenge) => {
    const locked = BIKE_FLEET.find((b) => b.id === challenge.lockedBikeId) ?? BIKE_FLEET[0];
    setSelectedBike(locked);
    const liv = garage.liveries[locked.id] ?? DEFAULT_LIVERIES[locked.id];
    const upg = garage.upgrades[locked.id] ?? { engine: 0, handling: 0, nitro: 0 };
    engineRef.current?.setBike(locked, liv, upg);
    handleSelectStage(challenge.stage, true, null, challenge.weatherOverride);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const handleOpenMap = () => {
    setGarageOpen(false);
    setTourOpen(false);
    setCloudOpen(false);
    if (hud.phase === 'racing' || hud.phase === 'countdown') {
      engineRef.current?.togglePause();
    }
    setMapOpen(true);
  };

  const handleOpenCloud = () => {
    setGarageOpen(false);
    setTourOpen(false);
    setMapOpen(false);
    if (hud.phase === 'racing' || hud.phase === 'countdown') {
      engineRef.current?.togglePause();
    }
    setCloudOpen(true);
  };

  const handleChallengeRival = (entry: CloudLeaderboardEntry) => {
    engineRef.current?.setChallengeRival({
      name: entry.displayName,
      targetTimeSec: entry.timeSec,
      color: entry.primaryColor,
    });
    handleStartRace();
  };

  const handleClearChallenge = () => {
    engineRef.current?.setChallengeRival(null);
  };

  const handleStartRace = () => {
    setGarageOpen(false);
    setTourOpen(false);
    setCloudOpen(false);
    engineRef.current?.startRace();
  };

  const handleNextStage = () => {
    const tourIdx = TOUR_CHAMPIONSHIP.findIndex((t) => t.id === currentStage.id);
    if (tourIdx >= 0) {
      const nextTour = TOUR_CHAMPIONSHIP[(tourIdx + 1) % TOUR_CHAMPIONSHIP.length];
      handleSelectStage(nextTour.stage, true, null, 'live');
      return;
    }
    const idx = CURATED_STAGES.findIndex((s) => s.id === currentStage.id);
    const nextStage = CURATED_STAGES[(idx + 1) % CURATED_STAGES.length];
    handleSelectStage(nextStage, true, null);
  };

  const handleSelectDifficulty = (diff: AiDifficulty) => {
    setAiDifficulty(diff);
    engineRef.current?.setDifficulty(diff);
  };

  const handleOpenPhotoMode = () => {
    engineRef.current?.setPhotoParams({
      yaw: photoYaw,
      pitch: photoPitch,
      dist: photoDist,
      fov: photoFov,
    });
    engineRef.current?.enterPhotoMode();
  };

  const handleUpdatePhotoParam = (
    key: 'yaw' | 'pitch' | 'dist' | 'fov',
    value: number
  ) => {
    if (key === 'yaw') setPhotoYaw(value);
    if (key === 'pitch') setPhotoPitch(value);
    if (key === 'dist') setPhotoDist(value);
    if (key === 'fov') setPhotoFov(value);
    engineRef.current?.setPhotoParams({ [key]: value });
  };

  const handleSavePhotoPng = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const rawUrl = engine.capturePhotoPng();
    const activeFilter = PHOTO_FILTERS.find((f) => f.id === photoFilter);
    const triggerDownload = (href: string) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = `himalaya-apex-${currentStage.originId}-${Date.now()}.png`;
      a.click();
    };
    if (!activeFilter || activeFilter.css === 'none') {
      triggerDownload(rawUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.filter = activeFilter.css;
        ctx.drawImage(img, 0, 0);
        triggerDownload(c.toDataURL('image/png'));
      } else {
        triggerDownload(rawUrl);
      }
    };
    img.src = rawUrl;
  };

  const handleDownloadPodiumCard = () => {
    const c = document.createElement('canvas');
    c.width = 960;
    c.height = 540;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#0f1318');
    grad.addColorStop(0.65, '#19202b');
    grad.addColorStop(1, '#261a14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 540);

    // Subtle diagonal accent stripe
    ctx.fillStyle = activeLivery.primaryColor;
    ctx.fillRect(0, 0, 18, 540);
    ctx.fillStyle = activeLivery.accentColor;
    ctx.fillRect(18, 0, 6, 540);

    // Outer border
    ctx.strokeStyle = '#3f4857';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 912, 492);

    ctx.fillStyle = '#d49428';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('HIMALAYA APEX · NEPAL MOTO RALLY', 64, 82);

    ctx.fillStyle = '#f2f4f7';
    ctx.font = '900 54px system-ui, sans-serif';
    const posLabel =
      hud.position === 1
        ? '1ST PLACE VICTORY'
        : `${hud.position}${hud.position === 2 ? 'ND' : hud.position === 3 ? 'RD' : 'TH'} PLACE FINISH`;
    ctx.fillText(posLabel, 64, 152);

    const oName = CITY_BY_ID[currentStage.originId]?.name ?? currentStage.originId;
    const dName = CITY_BY_ID[currentStage.destinationId]?.name ?? currentStage.destinationId;
    ctx.fillStyle = '#b7c1cf';
    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillText(`${oName} → ${dName}`, 64, 202);

    const medal = computeMedal(currentStage.id, hud.raceTimeSec, hud.position);
    ctx.fillStyle = '#e5be6b';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(
      `CLASS: ${selectedBike.name.toUpperCase()}  ·  AI: ${aiDifficulty.toUpperCase()}  ·  MEDAL: ${medal.toUpperCase()}`,
      64,
      244
    );

    const stats = [
      { label: 'RACE TIME', value: formatTime(hud.raceTimeSec) },
      { label: 'TOP SPEED', value: `${hud.topSpeedReached} km/h` },
      { label: 'OVERTAKES', value: String(hud.overtakes) },
      { label: 'CREDITS', value: `+${hud.creditsEarned + dailyBonusAwarded} CR` },
    ];
    stats.forEach((st, i) => {
      const bx = 64 + i * 212;
      ctx.fillStyle = '#11161d';
      ctx.fillRect(bx, 286, 194, 110);
      ctx.strokeStyle = i === 3 ? '#c98b24' : '#313946';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, 286, 194, 110);
      ctx.fillStyle = '#8b95a6';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(st.label, bx + 20, 322);
      ctx.fillStyle = i === 3 ? '#e5be6b' : '#f2f4f7';
      ctx.font = '900 32px system-ui, sans-serif';
      ctx.fillText(st.value, bx + 20, 368);
    });

    // Livery swatch strip
    ctx.fillStyle = '#8b95a6';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('BIKE LIVERY', 64, 456);
    [
      activeLivery.primaryColor,
      activeLivery.accentColor,
      activeLivery.frameColor,
      activeLivery.rimColor,
    ].forEach((col, idx) => {
        ctx.fillStyle = col;
        ctx.fillRect(172 + idx * 42, 434, 34, 30);
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(172 + idx * 42, 434, 34, 30);
      }
    );

    ctx.fillStyle = '#737e8f';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(new Date().toLocaleDateString(), 785, 458);

    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `himalaya-apex-podium-${currentStage.originId}.png`;
    a.click();
  };

  const originCity = CITY_BY_ID[currentStage.originId];
  const destCity = CITY_BY_ID[currentStage.destinationId];
  const activeWeather = weatherMap[currentStage.originId];
  const stageRecord = records[currentStage.id];
  const isSprint = currentStage.mode === 'sprint' || hud.totalLaps === 1;
  const replayPct =
    hud.replayDurationSec > 0
      ? Math.min(1, hud.replayTimeSec / hud.replayDurationSec)
      : 0;

  // Dynamic G-force & Steep Climb indicator color transitions + smooth pulse
  const gMag = Math.hypot(hud.gForceLat, hud.gForceLong);
  const steepClimb = hud.gradePct >= 6;
  const moderateClimb = hud.gradePct >= 3 && hud.gradePct < 6;
  const highG = gMag >= 1.15;

  const elevCardStyle = steepClimb
    ? 'border-[#b93126] bg-[#2e1412]/94 text-[#f5b2ab] animate-climb-pulse'
    : moderateClimb
    ? 'border-[#c98b24] bg-[#261d10]/92 text-[#f0ce84]'
    : 'border-[#3a424f] bg-[#12161d]/90 text-[#c9d0da]';

  const gCardStyle = highG
    ? 'border-[#b93126] bg-[#2e1412]/94 text-[#f5b2ab] animate-climb-pulse'
    : gMag >= 0.7
    ? 'border-[#c98b24] bg-[#261d10]/92 text-[#f0ce84]'
    : 'border-[#3a424f] bg-[#12161d]/90 text-[#c9d0da]';

  // Build in-race live elevation SVG mini-strip
  const elevProfile = activeRouteMetrics?.elevationProfile;
  const miniElev = useMemo(() => {
    const pts =
      elevProfile && elevProfile.length >= 2
        ? elevProfile.map((p) => p.elevationM)
        : [
            originCity?.defaultElevationM ?? 1400,
            (originCity?.defaultElevationM ?? 1400) + 180,
            Math.max(originCity?.defaultElevationM ?? 1400, destCity?.defaultElevationM ?? 1400) + 260,
            destCity?.defaultElevationM ?? 1200,
          ];
    const minE = Math.min(...pts);
    const maxE = Math.max(...pts);
    const span = Math.max(80, maxE - minE);
    const w = 132;
    const h = 28;
    const coords = pts.map((val, i) => ({
      x: (i / (pts.length - 1)) * w,
      y: h - 3 - ((val - minE) / span) * (h - 6),
    }));
    const d = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const pct = Math.max(0, Math.min(1, hud.progressPct / 100));
    const idxF = pct * (coords.length - 1);
    const lo = Math.floor(idxF);
    const hi = Math.min(coords.length - 1, lo + 1);
    const frac = idxF - lo;
    const dotX = coords[lo].x + (coords[hi].x - coords[lo].x) * frac;
    const dotY = coords[lo].y + (coords[hi].y - coords[lo].y) * frac;
    return { d, dotX, dotY, w, h };
  }, [elevProfile, originCity, destCity, hud.progressPct]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#101318]">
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

      {/* Isolated 3D WebGL Canvas Mount (CSS filter preview only while paused in Photo Mode) */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
        style={
          hud.photoMode
            ? { filter: PHOTO_FILTERS.find((f) => f.id === photoFilter)?.css ?? 'none' }
            : undefined
        }
      />

      {/* Simulated Radial Depth-of-Field Edge Blur (ONLY active when paused in Photo Mode) */}
      {hud.photoMode && photoDof > 0 && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            backdropFilter: `blur(${photoDof}px)`,
            WebkitBackdropFilter: `blur(${photoDof}px)`,
            maskImage: 'radial-gradient(ellipse 56% 54% at 50% 50%, transparent 45%, black 100%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 56% 54% at 50% 50%, transparent 45%, black 100%)',
          }}
        />
      )}

      {/* Cockpit Monsoon Rain Droplets on Lens */}
      {hud.phase === 'racing' && hud.cameraMode === 'cockpit' && hud.wetness > 0.45 && (
        <svg
          className="pointer-events-none absolute inset-0 z-10 h-full w-full opacity-55"
          viewBox="0 0 1200 700"
          preserveAspectRatio="none"
        >
          {[
            [110, 95, 7], [240, 185, 5], [380, 62, 6], [520, 140, 4], [740, 88, 6],
            [890, 210, 7], [1040, 120, 5], [160, 420, 6], [310, 530, 8], [460, 390, 4],
            [820, 470, 5], [960, 560, 8], [1095, 360, 6], [68, 285, 5], [1135, 250, 7],
          ].map(([cx, cy, r], idx) => (
            <g key={idx}>
              <ellipse
                cx={cx}
                cy={cy}
                rx={r}
                ry={r * 1.45}
                fill="rgba(210,230,245,0.28)"
                stroke="rgba(255,255,255,0.45)"
                strokeWidth="1"
              />
              <circle cx={cx - r * 0.3} cy={cy - r * 0.45} r={r * 0.25} fill="rgba(255,255,255,0.6)" />
            </g>
          ))}
        </svg>
      )}

      {/* 3D Lightning Screen Flash Pulse */}
      {hud.lightningFlash > 0.4 && (
        <div
          className="pointer-events-none absolute inset-0 z-10 bg-[#dce8f8]"
          style={{ opacity: Math.min(0.28, (hud.lightningFlash - 0.4) * 0.45) }}
        />
      )}

      {/* Impact Hit Flash Vignette */}
      {hud.hitFlash > 0.05 && (
        <div
          className="pointer-events-none absolute inset-0 z-10 border-[10px] border-[#a92d22]/80"
          style={{ opacity: Math.min(1, hud.hitFlash) }}
        />
      )}

      {/* Subtle Nitro / Twin-Stage Turbo Speed Streaks */}
      {hud.phase === 'racing' && hud.boosting && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {[10, 22, 78, 90].map((leftPct, i) => (
            <div
              key={leftPct}
              className={`animate-speed-line absolute top-0 h-36 w-[2px] ${
                hud.turboActive ? 'bg-[#73c2ff]/80' : 'bg-[#d4dce6]/55'
              }`}
              style={{ left: `${leftPct}%`, animationDelay: `${i * 0.08}s` }}
            />
          ))}
        </div>
      )}

      {/* Twin-Stage Turbo Blue Edge Vignette */}
      {hud.phase === 'racing' && hud.turboActive && (
        <div
          className="pointer-events-none absolute inset-0 z-10"
          style={{ boxShadow: 'inset 0 0 90px rgba(48, 152, 255, 0.35)' }}
        />
      )}

      {/* Slow-Motion Time Dilation Cinematic Frame */}
      {hud.phase === 'racing' && hud.slowMo && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-5 bg-[#070a0f]/75" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-5 bg-[#070a0f]/75" />
          <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-sm border border-[#6ea8d6]/70 bg-[#0d1a26]/90 px-3 py-0.5 text-[10px] font-black uppercase tracking-[0.2em] text-[#9dd0ff]">
            0.35× Slow-Mo
          </div>
        </>
      )}

      {/* ============================ TITLE SCREEN ============================ */}
      {hud.phase === 'title' && !mapOpen && !tourOpen && !cloudOpen && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
          {/* Top Row: Stenciled Motorsport Lockup & Stage Telemetry */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-md">
              <div className="inline-block border-l-4 border-[#a92d22] pl-3.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#d49428]">
                  Nepal Highway Rally · 24 Cities · 6 Bikes
                </div>
                <h1 className="mt-0.5 text-3xl font-black tracking-[0.06em] text-[#f2f4f7] drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)] sm:text-5xl">
                  HIMALAYA APEX
                </h1>
                <div className="mt-1 flex items-center gap-2 text-[11px] font-semibold tracking-wide text-[#c8cfd9]">
                  <span>24-City Tour</span>
                  <span className="text-[#5e6775]">/</span>
                  <span>Ghost Splits</span>
                  <span className="text-[#5e6775]">/</span>
                  <span>Cockpit View</span>
                </div>
              </div>
            </div>

            {/* Active Stage & Credits Chip (hidden when garage drawer is open) */}
            {!garageOpen && (
              <div className="pointer-events-auto flex flex-col items-end gap-2">
                <div className="rounded border border-[#3a424f] bg-[#12161d]/92 px-3.5 py-2.5 text-right shadow-xl">
                  <div className="flex items-center justify-end gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#d49428]">
                    <span>Active Stage</span>
                    <span className="text-[#4a5260]">·</span>
                    <span className="tabular-nums text-[#e5be6b]">
                      {garage.credits.toLocaleString()} CR
                    </span>
                  </div>
                  <div className="mt-0.5 text-sm font-black text-[#f0f2f5]">
                    {originCity?.name} → {destCity?.name}
                  </div>
                  <div className="mt-0.5 flex items-center justify-end gap-2 text-[11px] tabular-nums text-[#b5becb]">
                    <span>{currentStage.approxDistanceKm} km</span>
                    <span>·</span>
                    <span className="uppercase text-[#9cc2d6]">{weatherOverride}</span>
                    {activeWeather && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-[#e5be6b]">
                          {Math.round(activeWeather.temperatureC)}°C
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="flex h-9 w-9 items-center justify-center rounded border border-[#3a424f] bg-[#12161d]/92 text-[#c8cfd9] transition hover:border-[#d49428] hover:text-[#e5be6b]"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>
            )}
          </div>

          {/* Bottom-center Compact Title Action Bar & 6-Bike Selector */}
          {!garageOpen && (
            <div className="pointer-events-auto mx-auto flex w-full max-w-5xl flex-col items-center gap-3">
              {/* 6-Machine Scrollable Selector */}
              <div className="apex-scroll flex max-w-full gap-1.5 overflow-x-auto pb-1">
                {BIKE_FLEET.map((bike) => {
                  const active = selectedBike.id === bike.id;
                  const bikeLiv = garage.liveries[bike.id] ?? DEFAULT_LIVERIES[bike.id];
                  const bikeUpg = garage.upgrades[bike.id] ?? { engine: 0, handling: 0, nitro: 0 };
                  return (
                    <button
                      key={bike.id}
                      type="button"
                      onClick={() => handleSelectBike(bike)}
                      className={`flex shrink-0 items-center gap-2 rounded border px-2.5 py-2 text-left transition ${
                        active
                          ? 'border-[#d49428] bg-[#181d26]/95 shadow-lg'
                          : 'border-[#333b47] bg-[#12161d]/88 hover:border-[#5b6678]'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/35"
                        style={{ backgroundColor: bikeLiv.primaryColor }}
                      />
                      <div>
                        <div className="text-xs font-extrabold text-[#f0f2f5]">{bike.name}</div>
                        <div className="text-[9px] tabular-nums text-[#8e98a8]">
                          {bike.badge} · {bike.topSpeedKmh + bikeUpg.engine * 8} km/h
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Primary CTAs */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleStartRace}
                  className="flex items-center gap-2 rounded border border-[#c98b24]/60 bg-[#a92d22] px-7 py-3 text-xs font-black uppercase tracking-[0.12em] text-white shadow-xl transition hover:bg-[#bf3529]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start Race
                </button>
                <button
                  type="button"
                  onClick={() => setTourOpen(true)}
                  className="flex items-center gap-2 rounded border border-[#c98b24]/70 bg-[#241d12]/95 px-4 py-3 text-xs font-bold uppercase tracking-wider text-[#e5be6b] shadow-lg transition hover:bg-[#322717]"
                >
                  <Trophy className="h-4 w-4" />
                  Tour &amp; Daily
                </button>
                <button
                  type="button"
                  onClick={() => setGarageOpen(true)}
                  className="flex items-center gap-2 rounded border border-[#4f5968] bg-[#181d26]/95 px-4 py-3 text-xs font-bold uppercase tracking-wider text-[#f0f2f5] shadow-lg transition hover:border-[#d49428] hover:text-[#e5be6b]"
                >
                  <Paintbrush className="h-4 w-4" />
                  Garage
                </button>
                <button
                  type="button"
                  onClick={handleOpenMap}
                  className="flex items-center gap-2 rounded border border-[#4f5968] bg-[#12161d]/94 px-4 py-3 text-xs font-bold uppercase tracking-wider text-[#d4d9e2] shadow-lg transition hover:border-[#d49428] hover:text-[#e5be6b]"
                >
                  <MapIcon className="h-4 w-4" />
                  Nepal Atlas
                </button>
                <button
                  type="button"
                  onClick={handleOpenCloud}
                  className="flex items-center gap-2 rounded border border-[#466a8f] bg-[#131d29]/95 px-4 py-3 text-xs font-bold uppercase tracking-wider text-[#a8d2ff] shadow-lg transition hover:border-[#73b8ff] hover:text-white"
                >
                  <Cloud className="h-4 w-4" />
                  Cloud Hub
                  {cloudUser && (
                    <span className="h-2 w-2 rounded-full bg-[#6fe09a]" title="Signed in" />
                  )}
                </button>
              </div>

              {/* AI Difficulty Selector */}
              <div className="flex items-center gap-1 rounded border border-[#333b47] bg-[#12161d]/92 p-0.5">
                <span className="px-2 text-[9px] font-bold uppercase tracking-wider text-[#8e98a8]">
                  AI Pace
                </span>
                {AI_DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleSelectDifficulty(d.id)}
                    className={`rounded-sm px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                      aiDifficulty === d.id
                        ? 'bg-[#2a313c] text-[#e5be6b]'
                        : 'text-[#848f9f] hover:text-[#f0f2f5]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <p className="text-[11px] font-medium tracking-wide text-[#c8cfd9]/90 drop-shadow">
                WASD Steer/Gas · Shift Nitro · B Turbo · T Slow-Mo · Q Wheelie · E Horn · C Cam · M Map
              </p>
            </div>
          )}
        </div>
      )}

      {/* ============================ ACTIVE RACE HUD ============================ */}
      {hud.phase !== 'title' && hud.phase !== 'replay' && !hud.photoMode && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Perimeter Row */}
          {!hudHidden && (
            <div className="flex items-start justify-between gap-3">
              {/* Top-Left: Position, Lap/Sprint, Live Weather, Ghost Split */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-3 rounded border border-[#3a424f] bg-[#12161d]/90 px-3.5 py-2 shadow-lg">
                  <div className="border-r border-[#2d3542] pr-3">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-[#8e98a8]">
                      POS
                    </div>
                    <div className="text-2xl font-black leading-none tabular-nums text-[#e5be6b]">
                      {hud.position}
                      <span className="text-xs font-semibold text-[#7d8796]">
                        /{hud.totalRacers}
                      </span>
                    </div>
                  </div>
                  <div className="border-r border-[#2d3542] pr-3">
                    <div className="text-[9px] font-bold uppercase tracking-wider text-[#8e98a8]">
                      {isSprint ? 'MODE' : 'LAP'}
                    </div>
                    <div className="text-lg font-black leading-none tabular-nums text-[#f0f2f5]">
                      {isSprint ? (
                        'SPRINT'
                      ) : (
                        <>
                          {hud.lap}
                          <span className="text-xs font-semibold text-[#7d8796]">
                            /{hud.totalLaps}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#eceff4]">
                      {originCity?.name} → {destCity?.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10px] tabular-nums text-[#a6b0bf]">
                      <span className="flex items-center gap-1">
                        {activeWeather?.conditionGroup === 'rain' || hud.wetness > 0.4 ? (
                          <CloudRain className="h-3 w-3 text-[#7eb2c9]" />
                        ) : (
                          <Sun className="h-3 w-3 text-[#d49428]" />
                        )}
                        {hud.sectorName}
                      </span>
                      <span className="flex items-center gap-1">
                        <Wind className="h-3 w-3 text-[#8bb3ad]" />
                        {activeWeather ? `${Math.round(activeWeather.windSpeedKmh)} km/h` : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live G-Force & Elevation Climb Pulsing Telemetry Indicators */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <div
                    className={`hud-metric-transition flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[10px] font-bold tabular-nums ${elevCardStyle}`}
                  >
                    <Mountain className="h-3 w-3" />
                    <span>{hud.currentElevationM.toLocaleString()}m</span>
                    <span className="opacity-85">
                      {hud.gradePct >= 0 ? `+${hud.gradePct.toFixed(1)}%` : `${hud.gradePct.toFixed(1)}%`}
                    </span>
                  </div>

                  <div
                    className={`hud-metric-transition flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[10px] font-bold tabular-nums ${gCardStyle}`}
                  >
                    <span>G</span>
                    <span>{gMag.toFixed(2)}G</span>
                  </div>

                  {hud.splitDeltaSec !== null && (
                    <div
                      className={`rounded-sm border px-2 py-1 text-[10px] font-bold tabular-nums ${
                        hud.splitDeltaSec <= 0
                          ? 'border-[#3d634a] bg-[#16291d]/92 text-[#8fd1a6]'
                          : 'border-[#75322c] bg-[#2e1715]/92 text-[#f09e97]'
                      }`}
                    >
                      {hud.challengeName ? `VS ${hud.challengeName.toUpperCase()}` : 'GHOST'}{' '}
                      {hud.splitDeltaSec <= 0 ? '' : '+'}
                      {hud.splitDeltaSec.toFixed(2)}s
                    </div>
                  )}
                </div>

                {/* Live Riding Condition Alerts */}
                {(hud.yakAhead ||
                  hud.drafting ||
                  hud.drifting ||
                  hud.airborne ||
                  hud.horning ||
                  hud.wetness > 0.3 ||
                  Math.abs(hud.crosswindPush) > 0.35) && (
                  <div className="flex flex-wrap gap-1.5">
                    {hud.yakAhead && (
                      <span className="animate-climb-pulse flex items-center gap-1 rounded-sm border border-[#c98b24] bg-[#2e1e0f]/95 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#f7d27a]">
                        <AlertTriangle className="h-3 w-3" />
                        Yak on Pass
                      </span>
                    )}
                    {hud.airborne && (
                      <span className="rounded-sm border border-[#c98b24] bg-[#291e0f]/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f0ce84]">
                        Airborne
                      </span>
                    )}
                    {hud.drifting && (
                      <span className="rounded-sm border border-[#b95e26] bg-[#2b180e]/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f2b88a]">
                        Drift +Nitro
                      </span>
                    )}
                    {hud.horning && (
                      <span className="rounded-sm border border-[#d49428] bg-[#261f12]/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f4d88c]">
                        Horn
                      </span>
                    )}
                    {hud.drafting && (
                      <span className="rounded-sm border border-[#4e7e99] bg-[#142530]/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#a9d4eb]">
                        Slipstream
                      </span>
                    )}
                    {hud.wetness > 0.3 && (
                      <span className="rounded-sm border border-[#496782] bg-[#14202b]/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#b0cce3]">
                        Wet Asphalt
                      </span>
                    )}
                    {Math.abs(hud.crosswindPush) > 0.35 && (
                      <span className="rounded-sm border border-[#6e5628] bg-[#241c0f]/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#e3be76]">
                        Crosswind {hud.crosswindPush > 0 ? '→' : '←'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Top-Right: Timer, In-Race Live Elevation Mini-Strip & Quick Actions */}
              <div className="flex flex-col items-end gap-2">
                <div className="rounded border border-[#3a424f] bg-[#12161d]/90 px-3.5 py-2 text-right shadow-lg">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-[#8e98a8]">
                    Race Time
                  </div>
                  <div className="text-xl font-black leading-none tabular-nums text-[#f0f2f5]">
                    {formatTime(hud.raceTimeSec)}
                  </div>
                  <svg viewBox={`0 0 ${miniElev.w} ${miniElev.h}`} className="mt-1.5 h-6 w-32">
                    <path d={miniElev.d} fill="none" stroke="#5b6678" strokeWidth="1.8" />
                    <circle
                      cx={miniElev.dotX}
                      cy={miniElev.dotY}
                      r="3"
                      fill={steepClimb ? '#b93126' : '#d49428'}
                      stroke="#f0f2f5"
                      strokeWidth="1"
                    />
                  </svg>
                </div>

                <div className="pointer-events-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.cycleCamera()}
                    title="Switch Camera (C)"
                    className="flex h-8 items-center gap-1 rounded border border-[#3a424f] bg-[#12161d]/90 px-2.5 text-[11px] font-bold text-[#d2d7e0] hover:border-[#d49428]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span className="uppercase">{hud.cameraMode}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.toggleSlowMo()}
                    title="Toggle Slow-Motion (T)"
                    className={`flex h-8 items-center gap-1 rounded border px-2.5 text-[10px] font-black uppercase tracking-wider transition ${
                      hud.slowMo
                        ? 'border-[#66b3ff] bg-[#16304a] text-[#bce0ff]'
                        : 'border-[#3a424f] bg-[#12161d]/90 text-[#c8d0dc] hover:border-[#66b3ff]'
                    }`}
                  >
                    <Timer className="h-3.5 w-3.5" />
                    SLO-MO
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenPhotoMode}
                    title="Photo Mode"
                    className="flex h-8 w-8 items-center justify-center rounded border border-[#3a424f] bg-[#12161d]/90 text-[#d2d7e0] hover:border-[#d49428] hover:text-[#e5be6b]"
                  >
                    <Aperture className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenMap}
                    title="Open Nepal Live Map (M)"
                    className="flex h-8 w-8 items-center justify-center rounded border border-[#3a424f] bg-[#12161d]/90 text-[#e5be6b] hover:border-[#d49428]"
                  >
                    <Compass className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    title="Toggle Audio"
                    className="flex h-8 w-8 items-center justify-center rounded border border-[#3a424f] bg-[#12161d]/90 text-[#d2d7e0] hover:border-[#d49428]"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.togglePause()}
                    title="Pause (Esc)"
                    className="flex h-8 w-8 items-center justify-center rounded border border-[#3a424f] bg-[#12161d]/90 text-[#d2d7e0] hover:border-[#d49428]"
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
              <div className="text-8xl font-black tabular-nums text-[#e5be6b] drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)]">
                {hud.countdownVal > 0 ? hud.countdownVal : 'GO!'}
              </div>
            </div>
          )}

          {/* Bottom Perimeter Row: Minimap + Collapsible Speed/Nitro Dock */}
          <div className="flex items-end justify-between gap-3">
            {!hudHidden ? (
              <div className="hidden rounded border border-[#3a424f] bg-[#12161d]/88 p-1.5 shadow-lg sm:block">
                <svg viewBox="0 0 128 128" className="h-28 w-28">
                  <path
                    d={hud.minimapPath}
                    fill="none"
                    stroke="#3b4452"
                    strokeWidth="6"
                    strokeLinejoin="round"
                  />
                  <path
                    d={hud.minimapPath}
                    fill="none"
                    stroke="#cfd5de"
                    strokeWidth="1.3"
                    strokeDasharray="4 4"
                  />
                  {hud.minimapDots.map((dot, idx) => (
                    <circle
                      key={idx}
                      cx={dot.x}
                      cy={dot.y}
                      r={dot.isPlayer ? 5 : 3.5}
                      fill={dot.color}
                      stroke={dot.isPlayer ? '#e5be6b' : '#0f1217'}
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
                className="mb-1 flex items-center gap-1 rounded-t border border-b-0 border-[#3a424f] bg-[#12161d]/85 px-2.5 py-0.5 text-[10px] font-semibold text-[#b4bcc8] hover:text-[#e5be6b]"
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
                <div className="flex items-center gap-4 rounded border border-[#3a424f] bg-[#12161d]/92 px-4 py-2.5 shadow-xl">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-4xl font-black leading-none tabular-nums text-[#f2f4f7]">
                      {hud.speedKmh}
                    </span>
                    <span className="text-[10px] font-bold uppercase text-[#8892a2]">
                      km/h
                    </span>
                  </div>
                  <div className="flex h-9 w-9 items-center justify-center rounded border border-[#5e4822] bg-[#1b1a16] text-sm font-black tabular-nums text-[#e5be6b]">
                    G{hud.gear}
                  </div>
                  <div className="w-24 sm:w-32">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
                      <span className="flex items-center gap-1 text-[#b8c2d0]">
                        <Zap className="h-3 w-3 text-[#d49428]" /> NITRO
                      </span>
                      <span className="tabular-nums text-[#a2acbb]">{hud.nitroPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-sm bg-[#252c36]">
                      <div
                        className={`h-full transition-all duration-75 ${
                          hud.boosting && !hud.turboActive ? 'bg-[#e5be6b]' : 'bg-[#a92d22]'
                        }`}
                        style={{ width: `${hud.nitroPct}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onPointerDown={() => engineRef.current?.setTurboActive(true)}
                    onPointerUp={() => engineRef.current?.setTurboActive(false)}
                    onPointerLeave={() => engineRef.current?.setTurboActive(false)}
                    title="Hold B or Press for Twin-Stage Turbo"
                    className={`w-24 rounded-sm border px-2 py-1 text-left transition sm:w-28 ${
                      hud.turboActive
                        ? 'border-[#66b3ff] bg-[#112a42] shadow-[0_0_12px_rgba(77,166,255,0.45)]'
                        : hud.turboPct >= 25
                        ? 'border-[#3a5470] bg-[#121c27] hover:border-[#66b3ff]'
                        : 'border-[#2b323e] bg-[#141820] opacity-70'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[9px] font-black">
                      <span className="flex items-center gap-1 text-[#8ec8ff]">
                        <Flame className="h-3 w-3" /> TURBO (B)
                      </span>
                      <span className="tabular-nums text-[#c7dff7]">{hud.turboPct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[#1f2936]">
                      <div
                        className={`h-full transition-all duration-75 ${
                          hud.turboActive ? 'bg-[#9dd6ff]' : 'bg-[#3690e8]'
                        }`}
                        style={{ width: `${hud.turboPct}%` }}
                      />
                    </div>
                  </button>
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
                  className="flex h-12 w-12 items-center justify-center rounded border border-[#3a424f] bg-[#12161d]/90 text-lg font-bold text-white"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setTouchInput('right', true)}
                  onPointerUp={() => engineRef.current?.setTouchInput('right', false)}
                  onPointerLeave={() => engineRef.current?.setTouchInput('right', false)}
                  className="flex h-12 w-12 items-center justify-center rounded border border-[#3a424f] bg-[#12161d]/90 text-lg font-bold text-white"
                >
                  ▶
                </button>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.triggerHorn()}
                  className="flex h-12 items-center justify-center rounded border border-[#4a5464] bg-[#181d26]/90 px-2.5 text-[10px] font-bold text-[#d2d7e0]"
                >
                  HRN
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setTurboActive(true)}
                  onPointerUp={() => engineRef.current?.setTurboActive(false)}
                  onPointerLeave={() => engineRef.current?.setTurboActive(false)}
                  className="flex h-12 items-center justify-center rounded border border-[#4d9be6] bg-[#142a40] px-2.5 text-[10px] font-black text-[#9dd0ff]"
                >
                  TRB
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setTouchInput('nitro', true)}
                  onPointerUp={() => engineRef.current?.setTouchInput('nitro', false)}
                  onPointerLeave={() => engineRef.current?.setTouchInput('nitro', false)}
                  className="flex h-12 items-center justify-center rounded border border-[#c98b24] bg-[#291f12] px-3 text-xs font-black text-[#e5be6b]"
                >
                  NOS
                </button>
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setTouchInput('throttle', true)}
                  onPointerUp={() => engineRef.current?.setTouchInput('throttle', false)}
                  onPointerLeave={() => engineRef.current?.setTouchInput('throttle', false)}
                  className="flex h-12 items-center justify-center rounded border border-[#c98b24]/60 bg-[#a92d22] px-4 text-xs font-black text-white"
                >
                  GAS
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================ INSTANT REPLAY HIGHLIGHTS ============================ */}
      {hud.phase === 'replay' && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
          {/* Top Broadcast Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 rounded border border-[#3a424f] bg-[#12161d]/92 px-3.5 py-2 shadow-xl">
              <span className="rounded-sm bg-[#a92d22] px-2 py-0.5 text-[10px] font-black uppercase tracking-[0.16em] text-white">
                Replay
              </span>
              <div className="border-r border-[#2d3542] pr-3 text-xs font-bold text-[#f0f2f5]">
                {originCity?.name} → {destCity?.name}
              </div>
              <div className="text-xs font-black tabular-nums text-[#e5be6b]">
                P{hud.position}/{hud.totalRacers}
              </div>
              <div className="text-xs font-bold tabular-nums text-[#b5becb]">
                {formatTime(hud.replayTimeSec)} / {formatTime(hud.replayDurationSec)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.exitReplay()}
              className="pointer-events-auto rounded border border-[#4a5464] bg-[#161a22]/94 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#f0f2f5] transition hover:border-[#b93126] hover:bg-[#2a1715]"
            >
              Exit Replay
            </button>
          </div>

          {/* Bottom Compact Broadcast Control Dock */}
          <div className="pointer-events-auto mx-auto w-full max-w-3xl space-y-2 rounded border border-[#3a424f] bg-[#12161d]/94 p-3 shadow-2xl">
            {hud.replayHighlights.length > 0 && (
              <div className="apex-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-[#8e98a8]">
                  Overtakes:
                </span>
                {hud.replayHighlights.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => engineRef.current?.jumpToHighlight(h.id)}
                    className="shrink-0 rounded-sm border border-[#5e4822] bg-[#211a10] px-2.5 py-1 text-[10px] font-bold text-[#e5be6b] transition hover:border-[#d49428] hover:bg-[#2f2515]"
                  >
                    {h.label} · {formatTime(h.timeSec)}
                  </button>
                ))}
              </div>
            )}

            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={replayPct}
              onChange={(e) => engineRef.current?.seekReplayPct(parseFloat(e.target.value))}
              aria-label="Replay timeline scrubber"
              className="h-1.5 w-full cursor-pointer appearance-none rounded-sm bg-[#2b323e] accent-[#d49428]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.setReplayPlaying(!hud.replayPlaying)}
                  className="flex items-center gap-1.5 rounded border border-[#c98b24]/70 bg-[#a92d22] px-3 py-1.5 text-xs font-bold uppercase text-white hover:bg-[#bf3529]"
                >
                  {hud.replayPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" /> Play
                    </>
                  )}
                </button>
                <div className="flex items-center rounded border border-[#2f3744] bg-[#171c24] p-0.5">
                  {REPLAY_SPEEDS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => engineRef.current?.setReplaySpeed(spd)}
                      className={`rounded-sm px-2 py-1 text-[10px] font-bold tabular-nums transition ${
                        hud.replaySpeed === spd
                          ? 'bg-[#2c3442] text-[#e5be6b]'
                          : 'text-[#838e9f] hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {REPLAY_CAMS.map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => engineRef.current?.setReplayCam(cam.id)}
                    className={`rounded-sm border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                      hud.replayCam === cam.id
                        ? 'border-[#d49428] bg-[#241d12] text-[#e5be6b]'
                        : 'border-[#2f3744] bg-[#171c24] text-[#98a2b3] hover:text-white'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================ PHOTO MODE DOCK ============================ */}
      {hud.photoMode && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 rounded border border-[#5e4822] bg-[#12161d]/94 px-3.5 py-2 shadow-xl">
              <Aperture className="h-4 w-4 text-[#e5be6b]" />
              <span className="text-xs font-black uppercase tracking-[0.14em] text-[#f0f2f5]">
                Photo Mode
              </span>
              <span className="text-[11px] text-[#8e98a8]">
                {originCity?.name} → {destCity?.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.exitPhotoMode()}
              className="pointer-events-auto flex items-center gap-1.5 rounded border border-[#4a5464] bg-[#161a22]/95 px-3 py-1.5 text-xs font-bold uppercase text-[#f0f2f5] hover:border-[#b93126]"
            >
              <X className="h-3.5 w-3.5" /> Close
            </button>
          </div>

          <div className="pointer-events-auto mx-auto w-full max-w-3xl space-y-2.5 rounded border border-[#3a424f] bg-[#12161d]/95 p-3.5 shadow-2xl">
            <div className="grid grid-cols-2 gap-3 text-[10px] sm:grid-cols-5">
              <label className="space-y-1">
                <div className="flex justify-between font-bold uppercase text-[#8e98a8]">
                  <span>Orbit</span>
                  <span className="tabular-nums text-[#e5be6b]">{Math.round((photoYaw * 180) / Math.PI)}°</span>
                </div>
                <input
                  type="range"
                  min={-3.14}
                  max={3.14}
                  step={0.04}
                  value={photoYaw}
                  onChange={(e) => handleUpdatePhotoParam('yaw', parseFloat(e.target.value))}
                  className="w-full accent-[#d49428]"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between font-bold uppercase text-[#8e98a8]">
                  <span>Height</span>
                  <span className="tabular-nums text-[#e5be6b]">{photoPitch.toFixed(1)}m</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={8.5}
                  step={0.1}
                  value={photoPitch}
                  onChange={(e) => handleUpdatePhotoParam('pitch', parseFloat(e.target.value))}
                  className="w-full accent-[#d49428]"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between font-bold uppercase text-[#8e98a8]">
                  <span>Zoom</span>
                  <span className="tabular-nums text-[#e5be6b]">{photoDist.toFixed(1)}m</span>
                </div>
                <input
                  type="range"
                  min={2.6}
                  max={14}
                  step={0.2}
                  value={photoDist}
                  onChange={(e) => handleUpdatePhotoParam('dist', parseFloat(e.target.value))}
                  className="w-full accent-[#d49428]"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between font-bold uppercase text-[#8e98a8]">
                  <span>FOV</span>
                  <span className="tabular-nums text-[#e5be6b]">{photoFov}°</span>
                </div>
                <input
                  type="range"
                  min={26}
                  max={78}
                  step={1}
                  value={photoFov}
                  onChange={(e) => handleUpdatePhotoParam('fov', parseInt(e.target.value, 10))}
                  className="w-full accent-[#d49428]"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between font-bold uppercase text-[#8e98a8]">
                  <span>DOF Blur</span>
                  <span className="tabular-nums text-[#e5be6b]">{photoDof}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={1}
                  value={photoDof}
                  onChange={(e) => setPhotoDof(parseInt(e.target.value, 10))}
                  className="w-full accent-[#d49428]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#262d38] pt-2.5">
              <div className="flex flex-wrap gap-1">
                {PHOTO_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPhotoFilter(f.id)}
                    className={`rounded-sm border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                      photoFilter === f.id
                        ? 'border-[#d49428] bg-[#241d12] text-[#e5be6b]'
                        : 'border-[#2f3744] bg-[#171c24] text-[#98a2b3] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleSavePhotoPng}
                className="flex items-center gap-1.5 rounded border border-[#c98b24]/70 bg-[#a92d22] px-4 py-1.5 text-xs font-black uppercase tracking-wider text-white hover:bg-[#bf3529]"
              >
                <Download className="h-3.5 w-3.5" /> Save PNG
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================ PAUSE MODAL ============================ */}
      {hud.phase === 'paused' && !hud.photoMode && !mapOpen && !tourOpen && !cloudOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090c10]/85 p-4">
          <div className="w-full max-w-sm rounded-lg border border-[#3a424f] bg-[#141820] p-6 text-center shadow-2xl">
            <h2 className="text-xl font-black uppercase tracking-[0.14em] text-[#f0f2f5]">
              Paused
            </h2>
            <p className="mt-1 text-xs text-[#8e98a8]">
              {originCity?.name} → {destCity?.name}{' '}
              {isSprint ? '· Point Sprint' : `· Lap ${hud.lap}/${hud.totalLaps}`}
            </p>
            <div className="mt-3 flex justify-center gap-1 rounded border border-[#2b323d] bg-[#0f1217] p-0.5">
              {AI_DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleSelectDifficulty(d.id)}
                  className={`flex-1 rounded-sm py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                    aiDifficulty === d.id
                      ? 'bg-[#2a313c] text-[#e5be6b]'
                      : 'text-[#848f9f] hover:text-[#f0f2f5]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex w-full items-center justify-center gap-2 rounded border border-[#c98b24]/60 bg-[#a92d22] py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-[#bf3529]"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Resume
              </button>
              <button
                type="button"
                onClick={handleOpenPhotoMode}
                className="flex w-full items-center justify-center gap-2 rounded border border-[#3a424f] bg-[#1c222c] py-2.5 text-xs font-bold uppercase tracking-wider text-[#e5be6b] hover:border-[#d49428]"
              >
                <Aperture className="h-3.5 w-3.5" /> Photo Mode
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startRace()}
                className="flex w-full items-center justify-center gap-2 rounded border border-[#3a424f] bg-[#1c222c] py-2.5 text-xs font-bold uppercase tracking-wider text-[#e4e8ee] hover:border-[#d49428]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restart Stage
              </button>
              <button
                type="button"
                onClick={handleOpenCloud}
                className="flex w-full items-center justify-center gap-2 rounded border border-[#466a8f] bg-[#131d29] py-2.5 text-xs font-bold uppercase tracking-wider text-[#a8d2ff] hover:border-[#73b8ff]"
              >
                <Cloud className="h-3.5 w-3.5" /> Cloud Standings
              </button>
              <button
                type="button"
                onClick={handleOpenMap}
                className="flex w-full items-center justify-center gap-2 rounded border border-[#5e4822] bg-[#211a10] py-2.5 text-xs font-bold uppercase tracking-wider text-[#e5be6b] hover:border-[#d49428]"
              >
                <MapIcon className="h-3.5 w-3.5" /> Nepal Live Atlas
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full rounded py-2 text-xs font-semibold text-[#8e98a8] hover:text-white"
              >
                Back to Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================ FINISH MODAL ============================ */}
      {hud.phase === 'finished' && !mapOpen && !tourOpen && !cloudOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090c10]/88 p-4">
          <div className="w-full max-w-md rounded-lg border border-[#3f4754] bg-[#141820] p-6 shadow-2xl">
            <div className="flex items-center justify-center gap-2 text-[#d49428]">
              <Trophy className="h-6 w-6" />
              <span className="text-[11px] font-bold uppercase tracking-[0.2em]">
                Stage Classification
              </span>
            </div>
            <h2 className="mt-1 text-center text-2xl font-black tracking-wide text-[#f2f4f7]">
              {hud.position === 1
                ? '1ST PLACE VICTORY'
                : `${hud.position}${
                    hud.position === 2 ? 'ND' : hud.position === 3 ? 'RD' : 'TH'
                  } PLACE FINISH`}
            </h2>
            <p className="mt-1 text-center text-xs text-[#929cad]">
              {originCity?.name} → {destCity?.name}
            </p>

            {/* Key Post-Race Metrics */}
            <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded border border-[#2a313c] bg-[#0f1217] py-2">
                <div className="text-[9px] font-bold uppercase text-[#7e8899]">Top Speed</div>
                <div className="text-sm font-black tabular-nums text-[#f0f2f5]">
                  {hud.topSpeedReached} km/h
                </div>
              </div>
              <div className="rounded border border-[#2a313c] bg-[#0f1217] py-2">
                <div className="text-[9px] font-bold uppercase text-[#7e8899]">Overtakes</div>
                <div className="text-sm font-black tabular-nums text-[#f0f2f5]">
                  {hud.overtakes}
                </div>
              </div>
              <div className="rounded border border-[#5e4822] bg-[#1d1810] py-2">
                <div className="text-[9px] font-bold uppercase text-[#b59c6a]">Earned</div>
                <div className="text-sm font-black tabular-nums text-[#e5be6b]">
                  +{hud.creditsEarned + dailyBonusAwarded} CR
                </div>
              </div>
            </div>
            {dailyBonusAwarded > 0 && (
              <div className="mt-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-[#8fd1a6]">
                Includes +{dailyBonusAwarded} CR Daily Challenge Bonus
              </div>
            )}

            <div className="mt-3 space-y-1 rounded border border-[#2a313c] bg-[#0f1217] p-2.5">
              {hud.finishResults.map((res, idx) => (
                <div
                  key={res.name}
                  className={`flex items-center justify-between rounded-sm px-2.5 py-1.5 text-xs ${
                    res.isPlayer
                      ? 'border border-[#5e4822] bg-[#211a10] font-extrabold text-[#f2f4f7]'
                      : 'text-[#aeb7c4]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-4 tabular-nums text-[#7c8696]">{idx + 1}.</span>
                    <span
                      className="h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: res.color }}
                    />
                    <span>{res.name}</span>
                  </div>
                  <span className="tabular-nums">{formatTime(res.timeSec)}</span>
                </div>
              ))}
            </div>

            {stageRecord && (
              <div className="mt-2 flex items-center justify-between text-[11px] tabular-nums text-[#838e9f]">
                <span>Best: {formatTime(stageRecord.bestTimeSec)}</span>
                <span>Medal: {(stageRecord.medal ?? 'none').toUpperCase()}</span>
                <span>Ghost: {stageRecord.ghost ? 'Saved' : '—'}</span>
              </div>
            )}
            {cloudSyncStatus && (
              <div className="mt-2 flex items-center justify-center gap-1.5 rounded-sm border border-[#2d445d] bg-[#121c27] py-1 text-[10px] font-bold uppercase tracking-wider text-[#9dd0ff]">
                <Cloud className="h-3 w-3" />
                {cloudSyncStatus}
              </div>
            )}

            {/* Instant Replay & Downloadable Podium Card */}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.startReplay()}
                className="flex items-center justify-center gap-1.5 rounded border border-[#c98b24] bg-[#241d12] py-2.5 text-[11px] font-black uppercase tracking-wider text-[#e5be6b] transition hover:bg-[#322717]"
              >
                <Film className="h-3.5 w-3.5" />
                Replay{hud.replayHighlights.length > 0 ? ` (${hud.replayHighlights.length})` : ''}
              </button>
              <button
                type="button"
                onClick={handleDownloadPodiumCard}
                className="flex items-center justify-center gap-1.5 rounded border border-[#4a5464] bg-[#1b222c] py-2.5 text-[11px] font-black uppercase tracking-wider text-[#e4e8ee] transition hover:border-[#d49428] hover:text-[#e5be6b]"
              >
                <Download className="h-3.5 w-3.5" />
                Podium Card
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.startRace()}
                className="flex items-center justify-center gap-1.5 rounded border border-[#3a424f] bg-[#1c222c] py-2.5 text-xs font-bold uppercase tracking-wider text-[#e4e8ee] hover:border-[#d49428]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retry
              </button>
              <button
                type="button"
                onClick={handleNextStage}
                className="flex items-center justify-center gap-1.5 rounded border border-[#c98b24]/60 bg-[#a92d22] py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-[#bf3529]"
              >
                <Flag className="h-3.5 w-3.5" /> Next Stage
              </button>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleOpenCloud}
                className="flex items-center justify-center gap-1 rounded border border-[#466a8f] bg-[#131d29] py-2 text-[11px] font-semibold text-[#a8d2ff] hover:border-[#73b8ff]"
              >
                <Cloud className="h-3.5 w-3.5" /> Cloud Hub
              </button>
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="flex items-center justify-center gap-1 rounded border border-[#2f3744] bg-[#171c24] py-2 text-[11px] font-semibold text-[#e5be6b] hover:border-[#d49428]"
              >
                <Trophy className="h-3.5 w-3.5" /> Tour
              </button>
              <button
                type="button"
                onClick={handleOpenMap}
                className="flex items-center justify-center gap-1 rounded border border-[#2f3744] bg-[#171c24] py-2 text-[11px] font-semibold text-[#b8c2d0] hover:border-[#d49428]"
              >
                <MapIcon className="h-3.5 w-3.5" /> Atlas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================ CLOUD LEADERBOARD & RIVALS ============================ */}
      <CloudLeaderboardModal
        isOpen={cloudOpen}
        onClose={() => setCloudOpen(false)}
        user={cloudUser}
        currentStage={currentStage}
        activeChallengeName={hud.challengeName}
        onChallengeRival={handleChallengeRival}
        onClearChallenge={handleClearChallenge}
      />

      {/* ============================ CUSTOM BIKE GARAGE MODAL ============================ */}
      <BikeGarageModal
        isOpen={garageOpen && hud.phase === 'title' && !mapOpen && !tourOpen && !cloudOpen}
        onClose={() => setGarageOpen(false)}
        bike={selectedBike}
        livery={activeLivery}
        upgrades={activeUpgrades}
        credits={garage.credits}
        onChangeLivery={handleChangeLivery}
        onBuyUpgrade={handleBuyUpgrade}
      />

      {/* ============================ 24-CITY TOUR & DAILY CHALLENGE ============================ */}
      <NepalTourModal
        isOpen={tourOpen}
        onClose={() => setTourOpen(false)}
        records={records}
        dailyChallenge={dailyChallenge}
        dailyCompleted={garage.completedDailyKey === dailyChallenge.dateKey}
        onStartTourStage={(stage, ov) => handleSelectStage(stage, true, null, ov)}
        onStartDaily={handleStartDaily}
      />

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
        weatherOverride={weatherOverride}
        onChangeWeatherOverride={handleChangeWeatherOverride}
      />
    </div>
  );
}
