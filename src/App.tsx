import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Aperture,
  ArrowLeft,
  ArrowRight,
  Bike,
  Bus,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudRain,
  Coins,
  Compass,
  Download,
  Fan,
  Film,
  Flag,
  Flame,
  Map as MapIcon,
  Mountain,
  Music,
  Navigation,
  Paintbrush,
  Pause,
  Plane,
  Play,
  Rocket,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Star,
  Sun,
  Timer,
  Trophy,
  Truck,
  Footprints,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BIKE_FLEET,
  CITY_BY_ID,
  COIN_MISSIONS,
  CURATED_STAGES,
  DEFAULT_LIVERIES,
  NEPAL_CITIES,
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
import { ActionWheelModal, type GadgetAction } from './components/ActionWheelModal';
import { BikeGarageModal } from './components/BikeGarageModal';
import { CloudLeaderboardModal } from './components/CloudLeaderboardModal';
import { LiveMiniMap } from './components/LiveMiniMap';
import { NepalMapModal } from './components/NepalMapModal';
import { NepalPhoneModal } from './components/NepalPhoneModal';
import { NepalTourModal } from './components/NepalTourModal';
import { VehiclePreviewArt } from './components/VehiclePreviewArt';
import {
  ACHIEVEMENTS_CATALOG,
  NEPAL_PROPERTIES,
  NEPSE_STOCKS,
  WARDROBE_OUTFITS,
  loadOpenWorldSave,
  saveOpenWorldSave,
  type OpenWorldSaveState,
  type TuningState,
  type WorldActivityItem,
} from './game/openWorldCatalog';
import { auth } from './lib/firebase';
import { syncRaceToCloud, type CloudLeaderboardEntry } from './lib/cloudSync';
import {
  RacingEngine,
  type AiDifficulty,
  type CameraMode,
  type HudSnapshot,
  type ReplayCameraMode,
  type ShowroomAngle,
} from './game/RacingEngine';
import type { MusicTrack } from './game/audio';

const RECORDS_STORAGE_KEY = 'himalaya-apex-records-v1';
const GARAGE_STORAGE_KEY = 'himalaya-apex-garage-v1';
const COINS_STORAGE_KEY = 'himalaya_apex_coins_v1';
const GOOGLE_MAPS_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

interface CoinProgressState {
  totalCoins: number;
  claimedMissionLevel: number;
}

function loadCoinProgress(): CoinProgressState {
  try {
    const raw = localStorage.getItem(COINS_STORAGE_KEY);
    if (!raw) return { totalCoins: 0, claimedMissionLevel: 0 };
    const parsed = JSON.parse(raw) as Partial<CoinProgressState>;
    return {
      totalCoins: typeof parsed.totalCoins === 'number' ? parsed.totalCoins : 0,
      claimedMissionLevel:
        typeof parsed.claimedMissionLevel === 'number' ? parsed.claimedMissionLevel : 0,
    };
  } catch {
    return { totalCoins: 0, claimedMissionLevel: 0 };
  }
}

function saveCoinProgress(state: CoinProgressState) {
  try {
    localStorage.setItem(COINS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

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

type FleetFilter = 'all' | 'local' | 'bike' | 'car' | 'heavy' | 'heli' | 'plane';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine | null>(null);
  const recordedFinishRef = useRef<string | null>(null);
  const prevRaceCoinsRef = useRef<number>(0);
  const prevDiscoveredRef = useRef<number>(0);

  const dailyChallenge = useMemo(() => getDailyChallenge(), []);

  const [selectedBike, setSelectedBike] = useState<BikeSpec>(BIKE_FLEET[0]);
  const [fleetFilter, setFleetFilter] = useState<FleetFilter>('all');
  const [showroomAngle, setShowroomAngle] = useState<ShowroomAngle>('auto');
  const [musicTrack, setMusicTrack] = useState<MusicTrack>('off');
  const [hangarOpen, setHangarOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [travelOpen, setTravelOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [openWorldSave, setOpenWorldSave] = useState<OpenWorldSaveState>(loadOpenWorldSave);
  const [stockPrices, setStockPrices] = useState<Record<string, number>>(() =>
    Object.fromEntries(NEPSE_STOCKS.map((s) => [s.symbol, s.basePrice]))
  );
  const [stockChanges, setStockChanges] = useState<Record<string, number>>(() =>
    Object.fromEntries(NEPSE_STOCKS.map((s) => [s.symbol, 0]))
  );
  const [snapToast, setSnapToast] = useState<string | null>(null);
  const [coinProgress, setCoinProgress] = useState<CoinProgressState>(loadCoinProgress);
  const [missionToast, setMissionToast] = useState<{
    level: number;
    title: string;
    rewardCr: number;
  } | null>(null);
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
  const [customLocationName, setCustomLocationName] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState<boolean>(false);
  const [titleAudioOpen, setTitleAudioOpen] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [voiceLang, setVoiceLang] = useState<'en' | 'ne' | 'both' | 'off'>('both');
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
    raceCoins: 0,
    coinCombo: 0,
    vehicleClass: 'bike',
    regionTitle: 'Kathmandu Heritage Valley',
    heritageLabel: 'Boudha Stupa & Nyatapola Pagoda',
    floraLabel: 'Rhododendron · Deodar · Bamboo',
    faunaLabel: 'Spotted Deer · Monal · Red Panda',
    freeRoam: false,
    altitudeAglM: 0,
    voiceEnabled: true,
    discoveredCount: 0,
    totalLandmarks: 0,
    lastDiscoveryName: null,
    voiceLang: 'both',
    wantedLevel: 0,
    fineTotalCr: 0,
    lastCitation: null,
    activeSignalState: null,
    turnSignal: 'off',
    policeChasing: false,
    gpsLat: 27.7172,
    gpsLng: 85.324,
    headingDeg: 0,
    nearAirportHangar: false,
    nearbyShop: null,
    musicTrack: 'off',
    onFoot: false,
    nearParkedVehicle: false,
    minimapPois: [],
    health: 100,
    armor: 50,
    stamina: 100,
    repXp: 0,
    respectLevel: 1,
    missionsCompleted: 0,
    wastedState: 'none',
    godMode: false,
    lowGravity: false,
    parachuteActive: false,
    activeMission: null,
    droneMode: false,
    cruiseControl: false,
    headlightsBoost: false,
    collectiblesFound: 0,
    stuntBonusCount: 0,
    totalDistanceKm: 0,
    activeEmote: null,
    plateText: 'BA 01 CHA 8848',
    groundMapMode: 'hybrid',
  });

  // Award +150 CR into player garage whenever a new open-world landmark beacon is discovered
  useEffect(() => {
    const prev = prevDiscoveredRef.current;
    const curr = hud.discoveredCount;
    if (curr < prev) {
      prevDiscoveredRef.current = curr;
      return;
    }
    if (curr > prev && hud.freeRoam) {
      const gained = (curr - prev) * 150;
      prevDiscoveredRef.current = curr;
      setGarage((g) => {
        const next: PlayerGarageState = { ...g, credits: g.credits + gained };
        saveGarage(next);
        return next;
      });
    }
  }, [hud.discoveredCount, hud.freeRoam]);

  // Track real-time coin collection and award Subway Surfers-style mission level-up rewards
  useEffect(() => {
    const prev = prevRaceCoinsRef.current;
    const curr = hud.raceCoins;
    if (curr < prev) {
      prevRaceCoinsRef.current = curr;
      return;
    }
    if (curr > prev) {
      const gained = curr - prev;
      prevRaceCoinsRef.current = curr;
      setCoinProgress((state) => {
        const nextTotal = state.totalCoins + gained;
        let nextClaimed = state.claimedMissionLevel;
        let newlyClaimed: { level: number; title: string; rewardCr: number } | null = null;
        let rewardSum = 0;
        for (const m of COIN_MISSIONS) {
          if (m.level > nextClaimed && nextTotal >= m.targetCoins) {
            nextClaimed = m.level;
            rewardSum += m.rewardCr;
            newlyClaimed = { level: m.level, title: m.title, rewardCr: rewardSum };
          }
        }
        const updated: CoinProgressState = {
          totalCoins: nextTotal,
          claimedMissionLevel: nextClaimed,
        };
        saveCoinProgress(updated);
        if (newlyClaimed) {
          const toastData = newlyClaimed;
          window.setTimeout(() => {
            setGarage((g) => {
              const nextGarage: PlayerGarageState = { ...g, credits: g.credits + toastData.rewardCr };
              saveGarage(nextGarage);
              return nextGarage;
            });
            engineRef.current?.playMissionComplete();
            setMissionToast(toastData);
          }, 0);
        }
        return updated;
      });
    }
  }, [hud.raceCoins]);

  useEffect(() => {
    if (!missionToast) return;
    const id = window.setTimeout(() => setMissionToast(null), 3800);
    return () => window.clearTimeout(id);
  }, [missionToast]);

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

  // Tab toggles NepalPhone & Y toggles Action Wheel / Gadgets while playing
  useEffect(() => {
    const onKeys = (e: KeyboardEvent) => {
      if (hud.phase !== 'racing') return;
      if (e.code === 'Tab') {
        e.preventDefault();
        setPhoneOpen((o) => !o);
      } else if (e.code === 'KeyY' && !e.repeat) {
        setWheelOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeys);
    return () => window.removeEventListener('keydown', onKeys);
  }, [hud.phase]);

  // Live NEPSE Nepal stock market tick simulation (every 6s)
  useEffect(() => {
    const id = window.setInterval(() => {
      setStockPrices((prev) => {
        const next: Record<string, number> = {};
        const chgs: Record<string, number> = {};
        for (const s of NEPSE_STOCKS) {
          const cur = prev[s.symbol] ?? s.basePrice;
          const pct = (Math.random() - 0.485) * 2 * s.volatility;
          const updated = Math.max(45, Math.round(cur * (1 + pct)));
          next[s.symbol] = updated;
          chgs[s.symbol] = ((updated - s.basePrice) / s.basePrice) * 100;
        }
        setStockChanges(chgs);
        return next;
      });
    }, 6000);
    return () => window.clearInterval(id);
  }, []);

  // Passive income tick for owned Nepal real estate properties (every 25s)
  useEffect(() => {
    if (openWorldSave.ownedProperties.length === 0) return;
    const id = window.setInterval(() => {
      const tickIncome = NEPAL_PROPERTIES.filter((p) =>
        openWorldSave.ownedProperties.includes(p.id)
      ).reduce((sum, p) => sum + p.incomePerTick, 0);
      if (tickIncome <= 0) return;
      setOpenWorldSave((s) => {
        const next = { ...s, pendingRentCr: s.pendingRentCr + tickIncome };
        saveOpenWorldSave(next);
        return next;
      });
    }, 25000);
    return () => window.clearInterval(id);
  }, [openWorldSave.ownedProperties.length]);

  // Persist peak wanted level when raised
  useEffect(() => {
    if (hud.wantedLevel > openWorldSave.wantedPeak) {
      setOpenWorldSave((s) => {
        const next = { ...s, wantedPeak: hud.wantedLevel };
        saveOpenWorldSave(next);
        return next;
      });
    }
  }, [hud.wantedLevel, openWorldSave.wantedPeak]);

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

  // Close floating HUD drawers when returning to title screen
  useEffect(() => {
    if (hud.phase === 'title') {
      setToolsOpen(false);
      setTravelOpen(false);
      setShopOpen(false);
    }
  }, [hud.phase]);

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
    setCustomLocationName(null);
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

  const handleTeleportToGps = useCallback((lat: number, lng: number, label?: string) => {
    setGarageOpen(false);
    setTourOpen(false);
    setCloudOpen(false);
    setMapOpen(false);
    setTravelOpen(false);
    const placeName = label || `${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E`;
    setCustomLocationName(placeName);
    engineRef.current?.teleportToGps(lat, lng);
    setSnapToast(`Arrived in ${placeName} — Live 3D streets & shops loaded`);
    window.setTimeout(() => setSnapToast(null), 3200);
  }, []);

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

  const handleStartFreeRoam = () => {
    setGarageOpen(false);
    setTourOpen(false);
    setCloudOpen(false);
    prevDiscoveredRef.current = 0;
    engineRef.current?.startFreeRoam();
  };

  const handleSetVoiceLang = (lang: 'en' | 'ne' | 'both' | 'off') => {
    setVoiceLang(lang);
    engineRef.current?.setVoiceLang(lang);
  };

  const handlePayFine = () => {
    const owed = hud.fineTotalCr;
    setGarage((prev) => {
      const next: PlayerGarageState = { ...prev, credits: Math.max(0, prev.credits - owed) };
      saveGarage(next);
      return next;
    });
    engineRef.current?.payPoliceFine();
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
      { label: 'COINS', value: `${hud.raceCoins}` },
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

  const activeMission = useMemo(() => {
    const next = COIN_MISSIONS.find((m) => m.level > coinProgress.claimedMissionLevel);
    if (next) return { ...next, completedAll: false };
    const last = COIN_MISSIONS[COIN_MISSIONS.length - 1];
    return { ...last, completedAll: true };
  }, [coinProgress.claimedMissionLevel]);

  const missionProgressPct = Math.min(
    100,
    Math.round((coinProgress.totalCoins / Math.max(1, activeMission.targetCoins)) * 100)
  );

  const filteredFleet = useMemo(() => {
    if (fleetFilter === 'all') return BIKE_FLEET;
    if (fleetFilter === 'local') {
      return BIKE_FLEET.filter(
        (v) => v.style === 'tempo' || v.style === 'rickshaw' || v.style === 'cycle'
      );
    }
    if (fleetFilter === 'bike') {
      return BIKE_FLEET.filter(
        (v) => (v.vehicleClass ?? 'bike') === 'bike' && v.style !== 'cycle'
      );
    }
    if (fleetFilter === 'car') {
      return BIKE_FLEET.filter(
        (v) => v.vehicleClass === 'car' && v.style !== 'tempo' && v.style !== 'rickshaw'
      );
    }
    if (fleetFilter === 'heli') {
      return BIKE_FLEET.filter((v) => v.vehicleClass === 'heli');
    }
    if (fleetFilter === 'plane') {
      return BIKE_FLEET.filter((v) => v.vehicleClass === 'plane' || v.vehicleClass === 'jet');
    }
    return BIKE_FLEET.filter(
      (v) => v.vehicleClass === 'suv' || v.vehicleClass === 'truck' || v.vehicleClass === 'bus'
    );
  }, [fleetFilter]);

  const appShell = (
    <div className="relative h-screen w-screen overflow-hidden bg-[#101318]">
      {/* Non-blocking Mission Level-Up Reward Toast */}
      {missionToast && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-40 -translate-x-1/2 rounded-sm border border-[#f0b43b] bg-[#1b150b]/95 px-5 py-2.5 text-center shadow-[0_8px_32px_rgba(240,180,59,0.35)]">
          <div className="flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-[#ffd466]">
            <Coins className="h-3.5 w-3.5" />
            Mission Level {missionToast.level} Cleared
          </div>
          <div className="font-display text-lg font-black italic tracking-wide text-white">
            {missionToast.title} · +{missionToast.rewardCr.toLocaleString()} CR
          </div>
        </div>
      )}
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

      {/* Full-Screen 3D Nepal WebGL Canvas Mount */}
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
          {/* Top-to-bottom subtle edge scrim for crisp typographic legibility without blocking 3D center */}
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-44 bg-gradient-to-b from-[#070a10]/80 via-[#070a10]/30 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-60 bg-gradient-to-t from-[#070a10]/90 via-[#070a10]/45 to-transparent" />

          {/* Top Row: Clean Broadcast Wordmark & Uncluttered Route/Audio Strip */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-md">
              <div className="text-[11px] font-semibold tracking-[0.18em] text-[#f0b43b] drop-shadow">
                Nepal Open World · 24 Cities · {BIKE_FLEET.length} Vehicles
              </div>
              <h1 className="font-display mt-0.5 text-5xl font-black italic leading-[0.9] tracking-[0.02em] text-white drop-shadow-[0_6px_22px_rgba(0,0,0,0.8)] sm:text-6xl">
                HIMALAYA <span className="text-[#e6392e]">APEX</span>
              </h1>
              <div className="mt-2 h-[3px] w-24 -skew-x-12 bg-gradient-to-r from-[#e6392e] via-[#f0b43b] to-transparent" />
            </div>

            {!garageOpen && (
              <div className="pointer-events-auto relative flex items-start gap-2.5">
                <div className="text-right">
                  <div className="font-display text-xl font-extrabold italic leading-tight tracking-wide text-white drop-shadow">
                    {originCity?.name} → {destCity?.name}
                  </div>
                  <div className="mt-0.5 flex items-center justify-end gap-2 font-mono-num text-[11px] text-[#d4dde9]">
                    <span className="text-[#ffd466]">{garage.credits.toLocaleString()} CR</span>
                    <span className="text-white/30">·</span>
                    <span>{currentStage.approxDistanceKm} km</span>
                    {activeWeather && (
                      <>
                        <span className="text-white/30">·</span>
                        <span>{Math.round(activeWeather.temperatureC)}°C</span>
                      </>
                    )}
                  </div>
                  <div className="mt-1 flex items-center justify-end gap-2 text-[10px] text-[#b4c2d4]">
                    <span>
                      Lv.{activeMission.level} Coins: {coinProgress.totalCoins}/{activeMission.targetCoins}
                    </span>
                    <span className="h-1 w-14 overflow-hidden rounded-full bg-white/15">
                      <span
                        className="block h-full bg-[#f0b43b]"
                        style={{ width: `${missionProgressPct}%` }}
                      />
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setTitleAudioOpen((v) => !v)}
                  title="Audio, Folk Radio & Voice Settings"
                  className={`flex h-9 items-center gap-1.5 rounded-sm border px-2.5 text-[11px] font-bold transition whitespace-nowrap ${
                    titleAudioOpen
                      ? 'border-[#f0b43b] bg-[#241c0d] text-[#ffd466]'
                      : 'border-white/18 bg-[#0a0e15]/82 text-[#dce3ee] hover:border-[#f0b43b]'
                  }`}
                >
                  <Music className="h-3.5 w-3.5" />
                  Audio
                </button>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="flex h-9 w-9 items-center justify-center rounded-sm border border-white/18 bg-[#0a0e15]/82 text-[#dce3ee] transition hover:border-[#f0b43b] hover:text-[#f0b43b]"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>

                {titleAudioOpen && (
                  <div className="absolute right-0 top-11 z-40 w-60 rounded-sm border border-white/18 bg-[#0b1019]/96 p-3 shadow-2xl">
                    <div className="text-[10px] font-bold tracking-wider text-white/55">
                      Voice Commentary
                    </div>
                    <div className="mt-1.5 grid grid-cols-4 gap-1">
                      {([
                        { id: 'en', label: 'EN' },
                        { id: 'ne', label: 'ने' },
                        { id: 'both', label: 'Both' },
                        { id: 'off', label: 'Off' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSetVoiceLang(opt.id)}
                          className={`rounded-[2px] py-1 text-[10px] font-bold transition ${
                            voiceLang === opt.id
                              ? 'bg-[#f0b43b] text-[#11151c]'
                              : 'bg-white/6 text-[#aebbd0] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 text-[10px] font-bold tracking-wider text-white/55">
                      Nepali Folk Radio
                    </div>
                    <select
                      aria-label="Nepali Folk Music Station"
                      value={musicTrack}
                      onChange={(e) => {
                        const tr = e.target.value as MusicTrack;
                        setMusicTrack(tr);
                        engineRef.current?.setMusicTrack(tr);
                      }}
                      className="mt-1.5 w-full rounded-sm border border-white/15 bg-[#121926] px-2 py-1.5 text-xs font-semibold text-white outline-none"
                    >
                      <option value="off">Radio Off</option>
                      <option value="bansuri">Bansuri Flute</option>
                      <option value="selo">Tamang Selo</option>
                      <option value="dhime">Newari Dhime</option>
                      <option value="tharu">Tharu Dhol</option>
                      <option value="sherpa">Sherpa Chime</option>
                      <option value="dohori">Lok Dohori</option>
                      <option value="thamel">Thamel Folk</option>
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Dock: Class Filter Tabs + Slim Multi-Vehicle Lineup + Primary Race Now Trigger */}
          {!garageOpen && (
            <div className="pointer-events-auto mx-auto flex w-full max-w-6xl flex-col items-center gap-2.5">
              {/* Showroom Camera Angles + Vehicle Class Filter Row */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <div className="flex items-center gap-1 rounded-sm border border-white/12 bg-[#090d14]/82 p-1">
                  {([
                    { id: 'auto', label: '3/4' },
                    { id: 'front', label: 'Front' },
                    { id: 'side', label: 'Side' },
                    { id: 'rear', label: 'Rear' },
                  ] as const).map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setShowroomAngle(id);
                        engineRef.current?.setShowroomAngle(id);
                      }}
                      className={`flex items-center gap-1 rounded-[2px] px-2.5 py-1 text-[10px] font-bold transition whitespace-nowrap ${
                        showroomAngle === id
                          ? 'bg-[#f0b43b] text-[#11151c]'
                          : 'text-[#b5c0d0] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {id === 'auto' && <Camera className="h-3 w-3" />}
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1 rounded-sm border border-white/12 bg-[#090d14]/82 p-1">
                  {([
                    { id: 'all', label: `All (${BIKE_FLEET.length})`, Icon: Trophy },
                    { id: 'local', label: 'Tempo & Cycle (3)', Icon: Bike },
                    { id: 'bike', label: 'Bikes (6)', Icon: Bike },
                    { id: 'car', label: 'Cars (2)', Icon: Car },
                    { id: 'heavy', label: 'Heavy (4)', Icon: Truck },
                    { id: 'heli', label: 'Helis (2)', Icon: Fan },
                    { id: 'plane', label: 'Planes & Jet (3)', Icon: Plane },
                  ] as const).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFleetFilter(id)}
                    className={`flex items-center gap-1.5 rounded-[2px] px-3 py-1 text-[11px] font-bold transition whitespace-nowrap shrink-0 ${
                      fleetFilter === id
                        ? 'bg-[#e6392e] text-white'
                        : 'text-[#b5c0d0] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
                </div>
              </div>

              {/* 10-Machine Multi-Class Selector Strip */}
              <div className="apex-scroll flex max-w-full gap-2 overflow-x-auto pb-1">
                {filteredFleet.map((bike) => {
                  const active = selectedBike.id === bike.id;
                  const bikeLiv = garage.liveries[bike.id] ?? DEFAULT_LIVERIES[bike.id];
                  const bikeUpg = garage.upgrades[bike.id] ?? { engine: 0, handling: 0, nitro: 0 };
                  const topSpd = bike.topSpeedKmh + bikeUpg.engine * 8;
                  const spdPct = Math.min(100, Math.round(((topSpd - 160) / 195) * 100));
                  const vc = bike.vehicleClass ?? 'bike';
                  return (
                    <button
                      key={bike.id}
                      type="button"
                      onClick={() => handleSelectBike(bike)}
                      className={`group flex w-44 shrink-0 flex-col gap-1 rounded-sm border px-3 py-2 text-left transition whitespace-nowrap ${
                        active
                          ? 'border-[#e6392e] bg-[#141922]/94 shadow-[0_6px_22px_rgba(230,57,46,0.28)]'
                          : 'border-white/12 bg-[#0a0e15]/78 hover:border-white/35'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-[1px]"
                            style={{ backgroundColor: bikeLiv.primaryColor }}
                          />
                          <span className="font-display truncate text-base font-extrabold italic tracking-wide text-white">
                            {bike.name}
                          </span>
                        </span>
                        <span className="font-mono-num shrink-0 text-[10px] font-bold text-[#f0b43b]">
                          {topSpd}
                        </span>
                      </div>
                      <VehiclePreviewArt spec={bike} livery={bikeLiv} className="h-11 w-full" />
                      <div className="flex items-center justify-between text-[10px] text-[#9faab9]">
                        <span className="flex items-center gap-1 truncate">
                          {vc === 'jet' ? (
                            <Rocket className="h-3 w-3 shrink-0 text-[#ff877a]" />
                          ) : vc === 'heli' ? (
                            <Fan className="h-3 w-3 shrink-0 text-[#7ef2c2]" />
                          ) : vc === 'plane' ? (
                            <Plane className="h-3 w-3 shrink-0 text-[#7dd8ff]" />
                          ) : vc === 'bus' ? (
                            <Bus className="h-3 w-3 shrink-0 text-[#65e0a8]" />
                          ) : vc === 'car' ? (
                            <Car className="h-3 w-3 shrink-0 text-[#7ec3ff]" />
                          ) : vc === 'suv' || vc === 'truck' ? (
                            <Truck className="h-3 w-3 shrink-0 text-[#f0b43b]" />
                          ) : (
                            <Bike className="h-3 w-3 shrink-0 text-[#e0e6f0]" />
                          )}
                          <span className="truncate">{bike.badge}</span>
                        </span>
                        <span className="shrink-0">km/h</span>
                      </div>
                      <div className="mt-0.5 h-[3px] w-full overflow-hidden rounded-full bg-white/12">
                        <div
                          className={`h-full transition-all ${active ? 'bg-[#e6392e]' : 'bg-white/45'}`}
                          style={{ width: `${Math.max(22, spdPct)}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartRace}
                  className="font-display flex -skew-x-6 items-center gap-2 rounded-sm bg-[#e6392e] px-9 py-2.5 text-xl font-black italic tracking-[0.06em] text-white shadow-[0_8px_28px_rgba(230,57,46,0.45)] transition hover:bg-[#f2473c] active:scale-95 whitespace-nowrap shrink-0"
                >
                  <span className="flex skew-x-6 items-center gap-2">
                    <Play className="h-4 w-4 fill-current" />
                    RACE NOW
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleStartFreeRoam}
                  className="font-display flex -skew-x-6 items-center gap-2 rounded-sm border border-[#4ec898]/70 bg-[#0d241c]/92 px-6 py-2.5 text-lg font-black italic tracking-[0.05em] text-[#7ef2c2] shadow-[0_6px_22px_rgba(32,168,112,0.28)] transition hover:border-[#7ef2c2] hover:bg-[#14362a] active:scale-95 whitespace-nowrap shrink-0"
                >
                  <span className="flex skew-x-6 items-center gap-1.5">
                    <Compass className="h-4 w-4" />
                    FREE ROAM
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGarageOpen(false);
                    setTourOpen(false);
                    setCloudOpen(false);
                    engineRef.current?.spawnAtAirport();
                  }}
                  className="flex items-center gap-2 rounded-sm border border-[#63b6ff]/60 bg-[#0d1c2e]/92 px-4 py-2.5 text-xs font-bold tracking-wide text-[#9cd4ff] transition hover:border-[#9cd4ff] hover:bg-[#142d4a] whitespace-nowrap shrink-0"
                >
                  <Plane className="h-4 w-4" />
                  Airport
                </button>
                <button
                  type="button"
                  onClick={() => setTourOpen(true)}
                  className="flex items-center gap-2 rounded-sm border border-[#f0b43b]/45 bg-[#0e131b]/88 px-4 py-2.5 text-xs font-bold tracking-wide text-[#f4c661] transition hover:border-[#f0b43b] hover:bg-[#1e1a12] whitespace-nowrap shrink-0"
                >
                  <Trophy className="h-4 w-4" />
                  Tour &amp; Daily
                </button>
                <button
                  type="button"
                  onClick={() => setGarageOpen(true)}
                  className="flex items-center gap-2 rounded-sm border border-white/18 bg-[#0e131b]/88 px-4 py-2.5 text-xs font-bold tracking-wide text-white transition hover:border-white/50 whitespace-nowrap shrink-0"
                >
                  <Paintbrush className="h-4 w-4" />
                  Garage
                </button>
                <button
                  type="button"
                  onClick={handleOpenMap}
                  className="flex items-center gap-2 rounded-sm border border-white/18 bg-[#0e131b]/88 px-4 py-2.5 text-xs font-bold tracking-wide text-[#d4dde9] transition hover:border-[#f0b43b] hover:text-[#f4c661] whitespace-nowrap shrink-0"
                >
                  <MapIcon className="h-4 w-4" />
                  Nepal Atlas
                </button>
                <button
                  type="button"
                  onClick={handleOpenCloud}
                  className="flex items-center gap-2 rounded-sm border border-[#4a7aad]/50 bg-[#0d1622]/88 px-4 py-2.5 text-xs font-bold tracking-wide text-[#a9d4ff] transition hover:border-[#78bfff] hover:text-white whitespace-nowrap shrink-0"
                >
                  <Cloud className="h-4 w-4" />
                  Cloud Hub
                </button>

                {/* AI Pace Segmented Switch */}
                <div className="ml-1 flex items-center gap-0.5 rounded-sm border border-white/12 bg-[#0a0e15]/85 p-0.5">
                  {AI_DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleSelectDifficulty(d.id)}
                      className={`rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold transition whitespace-nowrap ${
                        aiDifficulty === d.id
                          ? 'bg-white/14 text-[#f0b43b]'
                          : 'text-[#8e9ab0] hover:text-white'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-[11px] font-medium text-white/65">
                WASD Drive/Fly · Shift Nitro · B Turbo · Q Climb/Wheelie · F Descend · G Airport · X Hazard · K Pay Fine · E Horn · T Slow-Mo · C Cam · M Map
              </p>
            </div>
          )}
        </div>
      )}

      {/* ============================ ACTIVE RACE HUD (MOTOGP / ASPHALT) ============================ */}
      {hud.phase !== 'title' && hud.phase !== 'replay' && !hud.photoMode && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Perimeter Row */}
          {!hudHidden && (
            <div className="flex items-start justify-between gap-3">
              {/* Top-Left: Broadcast Position Tower + Unboxed Telemetry Line */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-3.5 rounded-sm border border-white/12 bg-[#090d14]/84 px-4 py-2 shadow-xl">
                  <div className="flex items-baseline gap-0.5 border-r border-white/15 pr-3.5">
                    <span className="font-display text-lg font-bold italic text-[#f0b43b]">P</span>
                    <span className="font-display text-4xl font-black italic leading-none tabular-nums text-white">
                      {hud.position}
                    </span>
                    <span className="font-mono-num text-xs font-semibold text-white/45">
                      /{hud.totalRacers}
                    </span>
                  </div>
                  <div className="border-r border-white/15 pr-3.5">
                    <div className="text-[9px] font-bold tracking-[0.14em] text-white/50">
                      {isSprint ? 'PROGRESS' : 'LAP'}
                    </div>
                    <div className="font-display text-2xl font-black italic leading-none tabular-nums text-white">
                      {isSprint ? (
                        `${Math.round(hud.progressPct)}%`
                      ) : (
                        <>
                          {hud.lap}
                          <span className="text-sm font-semibold text-white/45">
                            /{hud.totalLaps}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-base font-extrabold italic tracking-wide text-white leading-tight">
                      {originCity?.name} → {destCity?.name}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] tabular-nums text-[#b8c4d4]">
                      <span>{hud.sectorName}</span>
                      <span className="text-white/25">·</span>
                      <span className="flex items-center gap-1">
                        {activeWeather?.conditionGroup === 'rain' || hud.wetness > 0.4 ? (
                          <CloudRain className="h-3 w-3 text-[#7eb8e0]" />
                        ) : (
                          <Sun className="h-3 w-3 text-[#f0b43b]" />
                        )}
                        {activeWeather ? `${Math.round(activeWeather.windSpeedKmh)} km/h` : 'Live'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Clean Unboxed Telemetry Line (Zero Pill Clutter) */}
                <div className="flex flex-wrap items-center gap-2 rounded-sm bg-[#090d14]/74 px-3 py-1 font-mono-num text-[11px] font-semibold text-[#d6dfec]">
                  <span className="flex items-center gap-1 text-[#ffd466]">
                    <Coins className="h-3 w-3 text-[#ffbe2e]" />
                    +{hud.raceCoins}
                    {hud.coinCombo >= 2 && <span className="text-[10px]">×{hud.coinCombo}</span>}
                  </span>
                  <span className="text-white/25">·</span>
                  <span className={steepClimb ? 'text-[#ff9b95]' : moderateClimb ? 'text-[#f0ce84]' : ''}>
                    {hud.currentElevationM.toLocaleString()}m ({hud.gradePct >= 0 ? `+${hud.gradePct.toFixed(1)}%` : `${hud.gradePct.toFixed(1)}%`})
                  </span>
                  <span className="text-white/25">·</span>
                  <span className={highG ? 'text-[#ff9b95]' : ''}>{gMag.toFixed(2)}G</span>
                  {hud.splitDeltaSec !== null && (
                    <>
                      <span className="text-white/25">·</span>
                      <span className={hud.splitDeltaSec <= 0 ? 'text-[#89e2a6]' : 'text-[#ff9f96]'}>
                        {hud.challengeName ? `VS ${hud.challengeName}` : 'Ghost'}{' '}
                        {hud.splitDeltaSec <= 0 ? '' : '+'}
                        {hud.splitDeltaSec.toFixed(2)}s
                      </span>
                    </>
                  )}
                </div>

                {/* Live Condition Alerts */}
                {(hud.yakAhead ||
                  hud.freeRoam ||
                  hud.activeSignalState ||
                  hud.drafting ||
                  hud.drifting ||
                  hud.airborne ||
                  hud.horning ||
                  hud.wetness > 0.3 ||
                  Math.abs(hud.crosswindPush) > 0.35) && (
                  <div className="flex flex-wrap gap-1.5">
                    {hud.freeRoam && (
                      <span className="flex items-center gap-1 rounded-sm border border-[#4ec898]/80 bg-[#0d241c]/95 px-2 py-0.5 text-[10px] font-extrabold text-[#7ef2c2]">
                        <Compass className="h-3 w-3" />
                        Open World · {hud.discoveredCount}/{hud.totalLandmarks} Beacons
                      </span>
                    )}
                    {hud.activeSignalState && (
                      <span
                        className={`flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          hud.activeSignalState === 'red'
                            ? 'animate-pulse border-[#ff4238] bg-[#2f0c0b]/95 text-[#ff9b95]'
                            : hud.activeSignalState === 'amber'
                            ? 'border-[#ffbd2e] bg-[#2d2108]/95 text-[#ffe190]'
                            : 'border-[#2ad66f] bg-[#0c2918]/95 text-[#98f2bc]'
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            hud.activeSignalState === 'red'
                              ? 'bg-[#ff3b30]'
                              : hud.activeSignalState === 'amber'
                              ? 'bg-[#ffb31a]'
                              : 'bg-[#1ee86a]'
                          }`}
                        />
                        Signal: {hud.activeSignalState}
                      </span>
                    )}
                    {hud.yakAhead && (
                      <span className="animate-climb-pulse flex items-center gap-1 rounded-sm border border-[#e09d2c] bg-[#2b1d0b]/95 px-2 py-0.5 text-[10px] font-extrabold text-[#ffd77a]">
                        <AlertTriangle className="h-3 w-3" />
                        Yak on Pass
                      </span>
                    )}
                    {hud.airborne && (
                      <span className="rounded-sm border border-[#e09d2c]/80 bg-[#261a0a]/95 px-2 py-0.5 text-[10px] font-bold text-[#ffd27a]">
                        Airborne
                      </span>
                    )}
                    {hud.drifting && (
                      <span className="rounded-sm border border-[#e6622e]/80 bg-[#2b160c]/95 px-2 py-0.5 text-[10px] font-bold text-[#ffc096]">
                        Drift +Nitro
                      </span>
                    )}
                    {hud.horning && (
                      <span className="rounded-sm border border-[#f0b43b]/80 bg-[#261f10]/95 px-2 py-0.5 text-[10px] font-bold text-[#ffe29a]">
                        Horn
                      </span>
                    )}
                    {hud.drafting && (
                      <span className="rounded-sm border border-[#4ea4de]/80 bg-[#102434]/95 px-2 py-0.5 text-[10px] font-bold text-[#a8dcff]">
                        Slipstream
                      </span>
                    )}
                    {hud.wetness > 0.3 && (
                      <span className="rounded-sm border border-[#567c9e]/80 bg-[#111e2b]/95 px-2 py-0.5 text-[10px] font-bold text-[#b8d8f2]">
                        Wet Surface
                      </span>
                    )}
                    {Math.abs(hud.crosswindPush) > 0.35 && (
                      <span className="rounded-sm border border-[#a88234]/80 bg-[#241b0c]/95 px-2 py-0.5 text-[10px] font-bold text-[#f0ce82]">
                        Crosswind {hud.crosswindPush > 0 ? '→' : '←'}
                      </span>
                    )}
                  </div>
                )}

                {/* Landmark Discovery Toast */}
                {hud.lastDiscoveryName && (
                  <div className="w-fit rounded-sm border border-[#f0b43b] bg-[#1e180a]/95 px-3 py-1.5 shadow-lg">
                    <div className="text-[9px] font-black uppercase tracking-[0.16em] text-[#ffd466]">
                      Landmark Discovered · +150 CR
                    </div>
                    <div className="font-display text-sm font-extrabold italic text-white">
                      {hud.lastDiscoveryName}
                    </div>
                  </div>
                )}
              </div>

              {/* Top-Right: GTA5 Wanted Stars + Broadcast Chronometer + Compact Quick Strip */}
              <div className="flex flex-col items-end gap-1.5">
                {hud.wantedLevel > 0 && (
                  <div className="pointer-events-auto flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1 rounded-sm border border-[#e6392e] bg-[#160d14]/94 px-3 py-1 shadow-[0_0_18px_rgba(230,57,46,0.45)]">
                      <ShieldAlert className="mr-1 h-4 w-4 animate-pulse text-[#5aa8ff]" />
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-4 w-4 ${
                            i < hud.wantedLevel
                              ? 'animate-pulse fill-[#ffd447] text-[#ffd447]'
                              : 'text-white/20'
                          }`}
                        />
                      ))}
                    </div>
                    {hud.lastCitation && (
                      <div className="rounded-sm border border-[#5aa8ff]/60 bg-[#0d1424]/95 px-3 py-1.5 text-right shadow-xl">
                        <div className="text-[10px] font-black tracking-wide text-[#ff8780]">
                          {hud.lastCitation.code} · {hud.lastCitation.title}
                        </div>
                        <div className="text-[10px] text-[#cfe0ff]">
                          {hud.lastCitation.titleNe} · Fine: {hud.fineTotalCr} CR
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handlePayFine}
                      className="rounded-sm border border-[#f0b43b] bg-[#2a1f0a]/95 px-2.5 py-1 text-[10px] font-black text-[#ffd978] transition hover:bg-[#3e2d0e]"
                    >
                      PAY FINE ({hud.fineTotalCr} CR) · [K]
                    </button>
                  </div>
                )}

                <div className="rounded-sm border border-white/12 bg-[#090d14]/84 px-3.5 py-2 text-right shadow-xl">
                  <div className="font-mono-num text-2xl font-extrabold leading-none text-white">
                    {formatTime(hud.raceTimeSec)}
                  </div>
                  <svg viewBox={`0 0 ${miniElev.w} ${miniElev.h}`} className="mt-1.5 h-5 w-32">
                    <path d={miniElev.d} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.8" />
                    <circle
                      cx={miniElev.dotX}
                      cy={miniElev.dotY}
                      r="3"
                      fill={steepClimb ? '#e6392e' : '#f0b43b'}
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                  </svg>
                </div>

                {/* Clean Action Bar: Quick Travel Places + Bazaar Shop + Phone + Cam + Tools */}
                <div className="pointer-events-auto relative flex flex-wrap items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTravelOpen((o) => !o);
                      setToolsOpen(false);
                    }}
                    title="Visit Any Nepal City or Landmark Instantly"
                    className={`flex h-8 items-center gap-1.5 rounded-sm border px-2.5 text-[11px] font-bold transition whitespace-nowrap ${
                      travelOpen
                        ? 'border-[#4ec898] bg-[#0e2a1f]/95 text-[#86efac]'
                        : 'border-[#4ec898]/45 bg-[#090d14]/86 text-[#a7f3d0] hover:border-[#4ec898]'
                    }`}
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Places
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShopOpen((o) => !o);
                      setTravelOpen(false);
                      setToolsOpen(false);
                    }}
                    title="Open Local Nepali Bazaar & Shop (Buy Tea, Momo, Fuel, Gear & Local Rides)"
                    className={`flex h-8 items-center gap-1.5 rounded-sm border px-2.5 text-[11px] font-bold transition whitespace-nowrap ${
                      shopOpen
                        ? 'border-[#f0b43b] bg-[#2a200d]/95 text-[#fde68a]'
                        : 'border-[#f0b43b]/45 bg-[#090d14]/86 text-[#ffe08a] hover:border-[#f0b43b]'
                    }`}
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    Bazaar
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhoneOpen((o) => !o)}
                    title="Open NepalPhone Open-World Jobs, Services & Cheats (Tab)"
                    className={`flex h-8 items-center gap-1.5 rounded-sm border px-2.5 text-[11px] font-bold transition whitespace-nowrap ${
                      phoneOpen
                        ? 'border-[#f0b43b] bg-[#2a200d]/95 text-[#fde68a]'
                        : 'border-white/15 bg-[#090d14]/86 text-[#dce3ee] hover:border-[#f0b43b]'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                    Phone
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const order: CameraMode[] = ['chase', 'close', 'hood', 'cockpit', 'front', 'lookback'];
                      const next = order[(order.indexOf(hud.cameraMode) + 1) % order.length];
                      engineRef.current?.setCameraMode(next);
                    }}
                    title="Cycle Camera View (C)"
                    className="flex h-8 items-center gap-1.5 rounded-sm border border-white/15 bg-[#090d14]/86 px-2.5 text-[11px] font-bold capitalize text-[#dce3ee] transition hover:border-[#f0b43b] whitespace-nowrap"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#f0b43b]" />
                    {hud.cameraMode}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen((o) => !o);
                      setTravelOpen(false);
                    }}
                    title="More Controls & Settings"
                    className={`flex h-8 items-center gap-1.5 rounded-sm border px-2.5 text-[11px] font-bold transition whitespace-nowrap ${
                      toolsOpen
                        ? 'border-[#f0b43b] bg-[#241c0d]/95 text-[#ffd466]'
                        : 'border-white/15 bg-[#090d14]/86 text-[#dce3ee] hover:border-[#f0b43b]'
                    }`}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Tools
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.togglePause()}
                    title="Pause (Esc)"
                    className="flex h-8 w-8 items-center justify-center rounded-sm border border-white/15 bg-[#090d14]/86 text-[#dce3ee] hover:border-[#f0b43b]"
                  >
                    <Pause className="h-4 w-4" />
                  </button>

                  {/* 1-Click Nepal Places Quick-Travel Drawer */}
                  {travelOpen && (
                    <div className="absolute right-0 top-10 z-40 w-80 rounded-sm border border-[#4ec898]/45 bg-[#090f16]/96 p-3 shadow-2xl">
                      <div className="flex items-center justify-between border-b border-white/10 pb-2">
                        <div>
                          <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#7ef2c2]">
                            Quick Travel · Nepal Free Roam
                          </div>
                          <div className="text-[11px] text-white/65">
                            Jump seamlessly to live 3D streets &amp; shops
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTravelOpen(false)}
                          className="rounded-sm p-1 text-white/60 hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-2 grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
                        {NEPAL_CITIES.slice(0, 14).map((city) => (
                          <button
                            key={city.id}
                            type="button"
                            onClick={() =>
                              handleTeleportToGps(city.lat, city.lng, `${city.name} (${city.province})`)
                            }
                            className="flex flex-col rounded-sm border border-white/10 bg-white/5 px-2.5 py-1.5 text-left transition hover:border-[#4ec898] hover:bg-[#10291e]"
                          >
                            <span className="truncate text-[11px] font-extrabold text-white">
                              {city.name}
                            </span>
                            <span className="truncate text-[9px] text-white/55">
                              {city.defaultElevationM}m · {city.nepaliName}
                            </span>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTravelOpen(false);
                          handleOpenMap();
                        }}
                        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-sm border border-[#f0b43b]/55 bg-[#231b0c] py-1.5 text-[11px] font-extrabold text-[#ffd466] hover:bg-[#332610]"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        Open Full 24-City Nepal Atlas (M)
                      </button>
                    </div>
                  )}

                  {/* Collapsible Tools Drawer */}
                  {toolsOpen && (
                    <div className="absolute right-0 top-10 z-40 w-72 rounded-sm border border-white/18 bg-[#0a0f18]/96 p-3 shadow-2xl">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            engineRef.current?.toggleOnFoot();
                            setToolsOpen(false);
                          }}
                          className={`flex items-center justify-center gap-1.5 rounded-sm border px-2 py-1.5 text-[11px] font-bold ${
                            hud.onFoot
                              ? 'border-[#4ade80] bg-[#10301c] text-[#86efac]'
                              : 'border-white/12 bg-white/5 text-white hover:border-[#4ade80]'
                          }`}
                        >
                          <Footprints className="h-3.5 w-3.5" />
                          {hud.onFoot ? 'Drive (U)' : 'Walk (U)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            engineRef.current?.spawnAtAirport();
                            setToolsOpen(false);
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-sm border border-white/12 bg-white/5 px-2 py-1.5 text-[11px] font-bold text-[#9cd4ff] hover:border-[#63b6ff]"
                        >
                          <Plane className="h-3.5 w-3.5" />
                          Airport (G)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWheelOpen(true);
                            setToolsOpen(false);
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-sm border border-white/12 bg-white/5 px-2 py-1.5 text-[11px] font-bold text-white hover:border-[#38bdf8]"
                        >
                          <Zap className="h-3.5 w-3.5 text-[#38bdf8]" />
                          Gadgets (Y)
                        </button>
                        <button
                          type="button"
                          onClick={() => engineRef.current?.cycleGroundMapMode()}
                          className="flex items-center justify-center gap-1.5 rounded-sm border border-[#4ade80]/40 bg-[#0e2618] px-2 py-1.5 text-[11px] font-bold text-[#86efac] hover:border-[#4ade80]"
                        >
                          <MapIcon className="h-3.5 w-3.5" />
                          {hud.groundMapMode === 'hybrid'
                            ? '3D Hybrid'
                            : hud.groundMapMode === 'sat'
                            ? '3D Sat'
                            : '3D OSM'}
                        </button>
                        <button
                          type="button"
                          onClick={() => engineRef.current?.toggleSlowMo()}
                          className={`flex items-center justify-center gap-1.5 rounded-sm border px-2 py-1.5 text-[11px] font-bold ${
                            hud.slowMo
                              ? 'border-[#66b3ff] bg-[#142c44] text-[#c2e4ff]'
                              : 'border-white/12 bg-white/5 text-white hover:border-[#66b3ff]'
                          }`}
                        >
                          <Timer className="h-3.5 w-3.5" />
                          Slow-Mo (T)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setToolsOpen(false);
                            handleOpenPhotoMode();
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-sm border border-white/12 bg-white/5 px-2 py-1.5 text-[11px] font-bold text-white hover:border-[#f0b43b]"
                        >
                          <Aperture className="h-3.5 w-3.5" />
                          Photo Mode
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setToolsOpen(false);
                            handleOpenMap();
                          }}
                          className="flex items-center justify-center gap-1.5 rounded-sm border border-white/12 bg-white/5 px-2 py-1.5 text-[11px] font-bold text-[#f0b43b] hover:border-[#f0b43b]"
                        >
                          <Compass className="h-3.5 w-3.5" />
                          Nepal Atlas (M)
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleMute}
                          className="flex items-center justify-center gap-1.5 rounded-sm border border-white/12 bg-white/5 px-2 py-1.5 text-[11px] font-bold text-white hover:border-[#f0b43b]"
                        >
                          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                          {muted ? 'Unmute' : 'Mute'}
                        </button>
                      </div>

                      <div className="mt-2.5 border-t border-white/10 pt-2.5">
                        <div className="flex items-center justify-between text-[10px] font-bold text-white/55">
                          <span>Voice</span>
                          <div className="flex gap-1">
                            {([
                              { id: 'en', label: 'EN' },
                              { id: 'ne', label: 'ने' },
                              { id: 'both', label: 'Both' },
                              { id: 'off', label: 'Off' },
                            ] as const).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleSetVoiceLang(opt.id)}
                                className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold ${
                                  voiceLang === opt.id
                                    ? 'bg-[#f0b43b] text-[#11151c]'
                                    : 'bg-white/8 text-[#b5c0d0] hover:text-white'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2 text-[10px] font-bold text-white/55">
                          <span className="flex items-center gap-1">
                            <Music className="h-3 w-3 text-[#f0b43b]" />
                            Radio
                          </span>
                          <select
                            aria-label="Nepali Folk Music Station"
                            value={musicTrack}
                            onChange={(e) => {
                              const tr = e.target.value as MusicTrack;
                              setMusicTrack(tr);
                              engineRef.current?.setMusicTrack(tr);
                            }}
                            className="rounded-sm border border-white/12 bg-[#121926] px-2 py-1 text-[10px] font-bold text-white outline-none"
                          >
                            <option value="off">Off</option>
                            <option value="bansuri">Bansuri</option>
                            <option value="selo">Tamang Selo</option>
                            <option value="dhime">Newari Dhime</option>
                            <option value="tharu">Tharu Dhol</option>
                            <option value="sherpa">Sherpa Chime</option>
                            <option value="dohori">Lok Dohori</option>
                            <option value="thamel">Thamel Folk</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Contextual Open-World Proximity Prompts (Airport Hangar Switcher, On-Foot Vehicle & Roadside Nepali Shops) */}
          {hud.phase === 'racing' && !hudHidden && (hud.onFoot || hud.nearAirportHangar || hud.nearbyShop) && (
            <div className="pointer-events-auto absolute bottom-32 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2">
              {hud.onFoot && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleOnFoot()}
                  className="flex items-center gap-2 rounded-sm border border-[#4ade80] bg-[#0e2618]/94 px-4 py-2 text-xs font-extrabold text-[#a7f3d0] shadow-[0_8px_28px_rgba(34,197,94,0.38)] transition hover:bg-[#163824]"
                >
                  <Footprints className="h-4 w-4 text-[#4ade80]" />
                  {hud.nearParkedVehicle ? 'Enter Parked Vehicle (U)' : 'Return to Vehicle (U)'}
                </button>
              )}
              {hud.nearAirportHangar && (
                <button
                  type="button"
                  onClick={() => setHangarOpen(true)}
                  className="flex items-center gap-2 rounded-sm border border-[#63b6ff] bg-[#0c1e33]/94 px-4 py-2 text-xs font-extrabold text-[#b8e2ff] shadow-[0_8px_28px_rgba(32,128,220,0.45)] transition hover:bg-[#143050]"
                >
                  <Plane className="h-4 w-4 text-[#63b6ff]" />
                  Switch Aircraft / Vehicle at Hangar
                </button>
              )}
              {hud.nearbyShop && (
                <button
                  type="button"
                  onClick={() => setShopOpen(true)}
                  className="flex items-center gap-2 rounded-sm border border-[#f0b43b] bg-[#241a0a]/94 px-4 py-2 text-xs font-extrabold text-[#ffe08a] shadow-[0_8px_28px_rgba(240,180,59,0.4)] transition hover:bg-[#382910]"
                >
                  <ShoppingBag className="h-4 w-4 text-[#f0b43b]" />
                  {hud.nearbyShop.kind === 'fuel' ? 'Refuel at' : 'Visit'} {hud.nearbyShop.name}
                </button>
              )}
            </div>
          )}

          {/* Active Open-World Mission Tracker Banner & Parachute Status */}
          {hud.phase === 'racing' && !hudHidden && (hud.activeMission || hud.parachuteActive) && (
            <div className="pointer-events-none absolute left-1/2 top-16 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5">
              {hud.activeMission && (
                <div className="flex items-center gap-3 rounded-sm border border-[#facc15]/80 bg-[#1a1508]/92 px-4 py-1.5 shadow-[0_8px_24px_rgba(250,204,21,0.3)]">
                  <div>
                    <div className="text-[9px] font-black uppercase tracking-[0.16em] text-[#facc15]">
                      Active Contract · +{hud.activeMission.rewardCr} CR
                    </div>
                    <div className="text-xs font-extrabold text-white">
                      {hud.activeMission.title}
                    </div>
                  </div>
                  <div className="border-l border-white/15 pl-3 text-right font-mono-num">
                    <div className="text-xs font-black text-[#4ade80]">
                      {hud.activeMission.timeLeftSec}s
                    </div>
                    <div className="text-[10px] font-bold text-[#9cd4ff]">
                      {hud.activeMission.type === 'escape' ? 'ESCAPE' : `${hud.activeMission.distanceM}m`}
                    </div>
                  </div>
                </div>
              )}
              {hud.parachuteActive && (
                <div className="rounded-sm border border-[#38bdf8] bg-[#0c2033]/92 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-[#7dd3fc]">
                  Parachute Deployed · Steer A/D to Land
                </div>
              )}
            </div>
          )}

          {/* Countdown Center Display */}
          {hud.phase === 'countdown' && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="font-display text-[110px] font-black italic tabular-nums text-[#f0b43b] drop-shadow-[0_10px_28px_rgba(0,0,0,0.9)]">
                {hud.countdownVal > 0 ? hud.countdownVal : 'GO!'}
              </div>
            </div>
          )}

          {/* Bottom Perimeter Row: Sleek Minimap + MotoGP Arc Tachometer & Boost Dock */}
          <div className="flex items-end justify-between gap-3">
            {!hudHidden ? (
              <LiveMiniMap
                gpsLat={hud.gpsLat}
                gpsLng={hud.gpsLng}
                headingDeg={hud.headingDeg}
                minimapPath={hud.minimapPath}
                minimapDots={hud.minimapDots}
                minimapPois={hud.minimapPois}
                onFoot={hud.onFoot}
                isAircraft={
                  hud.vehicleClass === 'plane' ||
                  hud.vehicleClass === 'heli' ||
                  hud.vehicleClass === 'jet'
                }
                missionPin={
                  hud.activeMission
                    ? { x: hud.activeMission.pinX, y: hud.activeMission.pinY }
                    : null
                }
                health={hud.health}
                armor={hud.armor}
                stamina={hud.stamina}
                locationLabel={customLocationName || originCity?.name || currentStage.name}
                onExpandMap={handleOpenMap}
              />
            ) : (
              <div />
            )}

            {/* Collapsible MotoGP Arc Tachometer + Boost Controls */}
            <div className="pointer-events-auto flex flex-col items-end">
              <button
                type="button"
                onClick={() => setHudHidden((h) => !h)}
                className="mb-1 flex items-center gap-1 rounded-t-sm border border-b-0 border-white/12 bg-[#090d14]/80 px-2.5 py-0.5 text-[10px] font-semibold text-white/70 hover:text-[#f0b43b]"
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
              {!hudHidden && (() => {
                const maxSpeed = selectedBike.topSpeedKmh + (garage.upgrades[selectedBike.id]?.engine ?? 0) * 8;
                const rpmFrac = Math.min(1, Math.max(0.08, ((hud.speedKmh % (maxSpeed / 5.5)) / (maxSpeed / 5.5)) * 0.72 + (hud.speedKmh / maxSpeed) * 0.35));
                const arcLen = 198;
                const dashOffset = arcLen * (1 - rpmFrac);
                const rpmColor = rpmFrac > 0.86 ? '#e6392e' : rpmFrac > 0.65 ? '#f0b43b' : '#ffffff';
                return (
                  <div className="flex items-center gap-3.5 rounded-sm border border-white/14 bg-[#090d14]/88 px-4 py-2 shadow-2xl">
                    {/* Custom SVG Arc Tachometer & Speedometer */}
                    <div className="relative flex h-[78px] w-[124px] items-end justify-center">
                      <svg viewBox="0 0 140 84" className="absolute inset-0 h-full w-full overflow-visible">
                        <path
                          d="M 14 72 A 56 56 0 0 1 126 72"
                          fill="none"
                          stroke="rgba(255,255,255,0.14)"
                          strokeWidth="7"
                          strokeLinecap="round"
                        />
                        <path
                          d="M 14 72 A 56 56 0 0 1 126 72"
                          fill="none"
                          stroke={hud.turboActive ? '#63b6ff' : rpmColor}
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeDasharray={arcLen}
                          strokeDashoffset={dashOffset}
                          style={{ transition: 'stroke-dashoffset 60ms linear, stroke 140ms ease' }}
                        />
                      </svg>
                      <div className="pb-1 text-center">
                        <div className="mb-0.5 flex items-center justify-center gap-2">
                          <ArrowLeft
                            className={`h-3.5 w-3.5 transition ${
                              hud.turnSignal === 'left' || hud.turnSignal === 'hazard'
                                ? 'animate-pulse text-[#ffb31a] drop-shadow-[0_0_6px_rgba(255,179,26,0.9)]'
                                : 'text-white/15'
                            }`}
                          />
                          <ArrowRight
                            className={`h-3.5 w-3.5 transition ${
                              hud.turnSignal === 'right' || hud.turnSignal === 'hazard'
                                ? 'animate-pulse text-[#ffb31a] drop-shadow-[0_0_6px_rgba(255,179,26,0.9)]'
                                : 'text-white/15'
                            }`}
                          />
                        </div>
                        <div className="font-display text-4xl font-black italic leading-none tabular-nums text-white">
                          {hud.speedKmh}
                        </div>
                        <div className="mt-0.5 text-[9px] font-bold tracking-[0.18em] text-white/55">
                          {hud.onFoot
                            ? 'WALK KM/H'
                            : hud.vehicleClass === 'plane' ||
                              hud.vehicleClass === 'heli' ||
                              hud.vehicleClass === 'jet'
                            ? `ALT ${hud.altitudeAglM}M`
                            : 'KM/H'}
                        </div>
                      </div>
                    </div>

                    {/* Gear Indicator (or Flight Climb/Descend controls for Plane, Helicopter & Fighter Jet) */}
                    {hud.vehicleClass === 'plane' ||
                    hud.vehicleClass === 'heli' ||
                    hud.vehicleClass === 'jet' ? (
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => engineRef.current?.toggleTakeoffLand()}
                          className={`rounded-sm border px-2 py-1 text-[9px] font-extrabold transition ${
                            hud.altitudeAglM > 2
                              ? 'border-[#f0b43b]/70 bg-[#2d210b] text-[#ffd77a] hover:bg-[#3f2e0f]'
                              : 'border-[#4ec898]/70 bg-[#0d241c] text-[#7ef2c2] hover:bg-[#14362a]'
                          }`}
                        >
                          {hud.altitudeAglM > 2 ? 'LAND' : 'TAKEOFF'}
                        </button>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onPointerDown={() => engineRef.current?.setTouchFlight('climb', true)}
                            onPointerUp={() => engineRef.current?.setTouchFlight('climb', false)}
                            onPointerLeave={() => engineRef.current?.setTouchFlight('climb', false)}
                            className="rounded-sm border border-[#63b6ff]/60 bg-[#10263a] px-1.5 py-0.5 text-[9px] font-extrabold text-[#a8dcff] hover:bg-[#183856]"
                          >
                            Q↑
                          </button>
                          <button
                            type="button"
                            onPointerDown={() => engineRef.current?.setTouchFlight('descend', true)}
                            onPointerUp={() => engineRef.current?.setTouchFlight('descend', false)}
                            onPointerLeave={() => engineRef.current?.setTouchFlight('descend', false)}
                            className="rounded-sm border border-[#f0b43b]/55 bg-[#241c0d] px-1.5 py-0.5 text-[9px] font-extrabold text-[#ffd77a] hover:bg-[#382b12]"
                          >
                            F↓
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-12 w-11 flex-col items-center justify-center rounded-sm border border-[#f0b43b]/45 bg-[#1b1710]">
                        <span className="text-[8px] font-bold tracking-wider text-[#f0b43b]/80">GEAR</span>
                        <span className="font-display text-2xl font-black italic leading-none tabular-nums text-[#f0b43b]">
                          {hud.gear}
                        </span>
                      </div>
                    )}

                    {/* Holdable Nitro & Twin-Stage Turbo Stack */}
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture?.(e.pointerId);
                          engineRef.current?.setTouchInput('nitro', true);
                        }}
                        onPointerUp={() => engineRef.current?.setTouchInput('nitro', false)}
                        onPointerCancel={() => engineRef.current?.setTouchInput('nitro', false)}
                        onPointerLeave={() => engineRef.current?.setTouchInput('nitro', false)}
                        title="Hold Shift or Press for Nitro Surge"
                        className={`w-28 rounded-sm border px-2.5 py-1 text-left transition sm:w-32 ${
                          hud.boosting && !hud.turboActive
                            ? 'border-[#f0b43b] bg-[#2e2210] shadow-[0_0_14px_rgba(240,180,59,0.5)]'
                            : hud.nitroPct >= 10
                            ? 'border-white/15 bg-[#141820] hover:border-[#f0b43b]'
                            : 'border-white/10 bg-[#101319] opacity-60'
                        }`}
                      >
                        <div className="mb-0.5 flex items-center justify-between text-[9px] font-extrabold">
                          <span className="flex items-center gap-1 text-[#f4c661]">
                            <Zap className="h-2.5 w-2.5" /> NITRO
                          </span>
                          <span className="font-mono-num text-white/85">{hud.nitroPct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-[1px] bg-white/12">
                          <div
                            className={`h-full transition-all duration-75 ${
                              hud.boosting && !hud.turboActive ? 'bg-[#ffd36e]' : 'bg-[#e6392e]'
                            }`}
                            style={{ width: `${hud.nitroPct}%` }}
                          />
                        </div>
                      </button>

                      <button
                        type="button"
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture?.(e.pointerId);
                          engineRef.current?.setTurboActive(true);
                        }}
                        onPointerUp={() => engineRef.current?.setTurboActive(false)}
                        onPointerCancel={() => engineRef.current?.setTurboActive(false)}
                        onPointerLeave={() => engineRef.current?.setTurboActive(false)}
                        title="Hold B or Press for Twin-Stage Turbo"
                        className={`w-28 rounded-sm border px-2.5 py-1 text-left transition sm:w-32 ${
                          hud.turboActive
                            ? 'border-[#66b3ff] bg-[#102940] shadow-[0_0_14px_rgba(77,166,255,0.5)]'
                            : hud.turboPct >= 25
                            ? 'border-[#3a5c7e]/70 bg-[#101822] hover:border-[#66b3ff]'
                            : 'border-white/10 bg-[#101319] opacity-60'
                        }`}
                      >
                        <div className="mb-0.5 flex items-center justify-between text-[9px] font-extrabold">
                          <span className="flex items-center gap-1 text-[#8ec8ff]">
                            <Flame className="h-2.5 w-2.5" /> TURBO (B)
                          </span>
                          <span className="font-mono-num text-[#c7dff7]">{hud.turboPct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-[1px] bg-white/12">
                          <div
                            className={`h-full transition-all duration-75 ${
                              hud.turboActive ? 'bg-[#9dd6ff]' : 'bg-[#3690e8]'
                            }`}
                            style={{ width: `${hud.turboPct}%` }}
                          />
                        </div>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Mobile Touch Controls */}
          {!hudHidden && hud.phase === 'racing' && (
            <div className="pointer-events-auto flex items-center justify-between gap-2 pb-1 sm:hidden">
              <div className="flex gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    engineRef.current?.setTouchInput('left', true);
                  }}
                  onPointerUp={() => engineRef.current?.setTouchInput('left', false)}
                  onPointerCancel={() => engineRef.current?.setTouchInput('left', false)}
                  onPointerLeave={() => engineRef.current?.setTouchInput('left', false)}
                  className="flex h-12 w-12 items-center justify-center rounded border border-[#3a424f] bg-[#12161d]/90 text-lg font-bold text-white"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    engineRef.current?.setTouchInput('right', true);
                  }}
                  onPointerUp={() => engineRef.current?.setTouchInput('right', false)}
                  onPointerCancel={() => engineRef.current?.setTouchInput('right', false)}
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
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    engineRef.current?.setTurboActive(true);
                  }}
                  onPointerUp={() => engineRef.current?.setTurboActive(false)}
                  onPointerCancel={() => engineRef.current?.setTurboActive(false)}
                  onPointerLeave={() => engineRef.current?.setTurboActive(false)}
                  className="flex h-12 items-center justify-center rounded border border-[#4d9be6] bg-[#142a40] px-2.5 text-[10px] font-black text-[#9dd0ff]"
                >
                  TRB
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    engineRef.current?.setTouchInput('nitro', true);
                  }}
                  onPointerUp={() => engineRef.current?.setTouchInput('nitro', false)}
                  onPointerCancel={() => engineRef.current?.setTouchInput('nitro', false)}
                  onPointerLeave={() => engineRef.current?.setTouchInput('nitro', false)}
                  className="flex h-12 items-center justify-center rounded border border-[#c98b24] bg-[#291f12] px-3 text-xs font-black text-[#e5be6b]"
                >
                  NOS
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    engineRef.current?.setTouchInput('throttle', true);
                  }}
                  onPointerUp={() => engineRef.current?.setTouchInput('throttle', false)}
                  onPointerCancel={() => engineRef.current?.setTouchInput('throttle', false)}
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
            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
              <div className="rounded border border-[#2a313c] bg-[#0f1217] py-2">
                <div className="text-[9px] font-bold uppercase text-[#7e8899]">Top Speed</div>
                <div className="text-sm font-black tabular-nums text-[#f0f2f5]">
                  {hud.topSpeedReached}
                </div>
              </div>
              <div className="rounded border border-[#2a313c] bg-[#0f1217] py-2">
                <div className="text-[9px] font-bold uppercase text-[#7e8899]">Overtakes</div>
                <div className="text-sm font-black tabular-nums text-[#f0f2f5]">
                  {hud.overtakes}
                </div>
              </div>
              <div className="rounded border border-[#6e521b] bg-[#1d170b] py-2">
                <div className="text-[9px] font-bold uppercase text-[#d8b15a]">Coins</div>
                <div className="flex items-center justify-center gap-1 text-sm font-black tabular-nums text-[#ffd466]">
                  <Coins className="h-3.5 w-3.5" />
                  {hud.raceCoins}
                </div>
              </div>
              <div className="rounded border border-[#5e4822] bg-[#1d1810] py-2">
                <div className="text-[9px] font-bold uppercase text-[#b59c6a]">Earned</div>
                <div className="text-sm font-black tabular-nums text-[#e5be6b]">
                  +{hud.creditsEarned + dailyBonusAwarded}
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
        playerGps={
          hud.phase === 'racing' || hud.phase === 'paused'
            ? {
                lat: hud.gpsLat,
                lng: hud.gpsLng,
                headingDeg: hud.headingDeg,
                onFoot: hud.onFoot,
              }
            : null
        }
        onTeleportToGps={handleTeleportToGps}
      />

      {/* ============================ AIRPORT HANGAR LIVE VEHICLE SWITCHER ============================ */}
      {hangarOpen && hud.phase === 'racing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-sm border border-[#63b6ff]/50 bg-[#0d1420] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#132033] px-4 py-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7dd8ff]">
                  Airport Hangar &amp; Helipads
                </div>
                <h3 className="text-base font-black text-white">
                  Switch Plane, Helicopter, Jet or Vehicle Live
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHangarOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-sm border border-white/15 bg-black/30 text-white hover:border-[#63b6ff]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="apex-scroll grid grid-cols-2 gap-2 overflow-y-auto p-3 sm:grid-cols-3">
              {BIKE_FLEET.map((v) => {
                const liv = garage.liveries[v.id] ?? DEFAULT_LIVERIES[v.id];
                const upg = garage.upgrades[v.id] ?? { engine: 0, handling: 0, nitro: 0 };
                const isCur = selectedBike.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedBike(v);
                      engineRef.current?.switchVehicleLive(v, liv, upg);
                      setHangarOpen(false);
                    }}
                    className={`flex flex-col gap-1 rounded-sm border p-2 text-left transition ${
                      isCur
                        ? 'border-[#f0b43b] bg-[#211a0d]'
                        : 'border-white/12 bg-[#141c29] hover:border-[#63b6ff]'
                    }`}
                  >
                    <VehiclePreviewArt spec={v} livery={liv} className="h-11 w-full" />
                    <div className="truncate text-xs font-extrabold text-white">{v.name}</div>
                    <div className="flex items-center justify-between text-[10px] text-[#9fb1c9]">
                      <span className="truncate">{v.badge}</span>
                      <span className="font-mono-num text-[#f0b43b]">{v.topSpeedKmh}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ============================ INTERACTIVE NEPALI BAZAAR & ROADSIDE SHOP ============================ */}
      {shopOpen && hud.phase === 'racing' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-sm border border-[#f0b43b]/60 bg-[#14110b] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#231a0c] px-4 py-3">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#ffd466]">
                  {hud.nearbyShop?.subtitle ??
                    `${customLocationName || originCity?.name || 'Nepal'} · Local Market & Tea Stall`}
                </div>
                <h3 className="text-base font-black text-white">
                  {hud.nearbyShop?.name ?? 'Nepali Bazaar, Chiya Pasal & Ride Stand'}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-xs font-bold text-[#ffd466]">
                  {garage.credits.toLocaleString()} CR
                </span>
                <button
                  type="button"
                  onClick={() => setShopOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-sm border border-white/15 bg-black/30 text-white hover:border-[#f0b43b]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="max-h-[75vh] space-y-2.5 overflow-y-auto p-3.5">
              {([
                {
                  id: 'chiya',
                  title:
                    hud.nearbyShop?.kind === 'fuel'
                      ? 'Full Petrol / Diesel & Nitro Tank'
                      : 'Himalayan Masala Chiya & Sel Roti',
                  desc: 'Instantly refills 100% Nitro, Stamina & Twin-Turbo reserves',
                  cost: 25,
                  kind: 'refill' as const,
                  en: 'Refilled and energized! Ready to roll.',
                  ne: 'चिया र सेलरोटी तयार छ! अब अगाडि बढ्नुहोस्।',
                },
                {
                  id: 'momo',
                  title: 'Hot Everest Momo Plate & Thukpa',
                  desc: 'Restores health + triggers a burst of highway turbo speed',
                  cost: 60,
                  kind: 'boost' as const,
                  en: 'Delicious Momo! Turbo speed activated.',
                  ne: 'मीठो म:म! टर्बो स्पिड सुरु भयो।',
                },
                {
                  id: 'repair',
                  title: 'Roadside Workshop Repair & Full Service',
                  desc: 'Restores 100% Health, Armor & Vehicle Durability',
                  cost: 45,
                  kind: 'repair' as const,
                  en: 'Vehicle serviced and shining like new!',
                  ne: 'गाडी मर्मत भयो, अब ढुक्क भएर चलाउनुहोस्।',
                },
                {
                  id: 'khata',
                  title: 'Thamel Trekking Kit & Blessing Khata',
                  desc: 'Full Nitro/Turbo refill + clears police wanted stars',
                  cost: 95,
                  kind: 'bless' as const,
                  en: 'Safe travels across Nepal! All fines cleared.',
                  ne: 'शुभ यात्रा! सबै जरिवाना माफ भयो।',
                },
              ]).map((item) => {
                const canAfford = garage.credits >= item.cost;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-sm border border-white/12 bg-[#1c160e] p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white">{item.title}</div>
                      <div className="text-[10px] text-[#c7b99b]">{item.desc}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => {
                        setGarage((g) => {
                          const next = { ...g, credits: Math.max(0, g.credits - item.cost) };
                          saveGarage(next);
                          return next;
                        });
                        if (item.kind === 'repair') {
                          engineRef.current?.restoreVitals('all');
                        } else {
                          engineRef.current?.applyShopPurchaseEffect(item.kind, item.en, item.ne);
                        }
                        setShopOpen(false);
                      }}
                      className={`shrink-0 rounded-sm px-3 py-1.5 text-[11px] font-black transition ${
                        canAfford
                          ? 'bg-[#f0b43b] text-[#141009] hover:bg-[#ffd066]'
                          : 'cursor-not-allowed bg-white/10 text-white/35'
                      }`}
                    >
                      Buy · {item.cost} CR
                    </button>
                  </div>
                );
              })}

              {/* Instant Local Nepal Ride Switcher right inside the Bazaar */}
              <div className="border-t border-white/10 pt-2.5">
                <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#7ef2c2]">
                  Local Street Rides · Instant Switch
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {BIKE_FLEET.filter(
                    (b) =>
                      b.style === 'tempo' ||
                      b.style === 'rickshaw' ||
                      b.style === 'cycle'
                  ).map((ride) => (
                    <button
                      key={ride.id}
                      type="button"
                      onClick={() => {
                        setSelectedBike(ride);
                        engineRef.current?.summonVehicleNow(
                          ride,
                          garage.liveries[ride.id],
                          garage.upgrades[ride.id]
                        );
                        setShopOpen(false);
                      }}
                      className={`rounded-sm border px-2 py-2 text-center transition ${
                        selectedBike.id === ride.id
                          ? 'border-[#4ec898] bg-[#10291e] text-[#86efac]'
                          : 'border-white/12 bg-[#1c160e] text-white hover:border-[#4ec898]'
                      }`}
                    >
                      <div className="text-[11px] font-extrabold">{ride.name}</div>
                      <div className="text-[9px] text-white/55">{ride.badge}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================ GTA V-STYLE WASTED / HOSPITAL RESPAWN ============================ */}
      {hud.wastedState !== 'none' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#1a0505]/82 p-4 text-center">
          <div className="font-display text-6xl font-black italic tracking-[0.18em] text-[#ef4444] drop-shadow-[0_10px_28px_rgba(239,68,68,0.6)] sm:text-7xl">
            {hud.wastedState === 'busted' ? 'BUSTED' : 'WASTED'}
          </div>
          <p className="mt-2 text-sm font-semibold text-white/80">
            Emergency team dispatched — Bir Hospital / Regional Health Post
          </p>
          <button
            type="button"
            onClick={() => engineRef.current?.respawnAtHospital()}
            className="mt-6 rounded-sm border border-[#f0b43b] bg-[#f0b43b] px-6 py-2.5 text-xs font-black uppercase tracking-[0.16em] text-[#141009] shadow-xl transition hover:bg-[#ffd066]"
          >
            Respawn at Hospital Helipad
          </button>
        </div>
      )}

      {snapToast && (
        <div className="pointer-events-none fixed left-1/2 top-24 z-50 -translate-x-1/2 rounded-lg border border-[#38bdf8]/60 bg-[#0d1f30]/95 px-4 py-2 text-xs font-bold text-[#bae6fd] shadow-2xl">
          {snapToast}
        </div>
      )}

      {/* ============================ GTA V-STYLE ACTION WHEEL & GADGETS (Y) ============================ */}
      <ActionWheelModal
        isOpen={wheelOpen && hud.phase === 'racing'}
        onClose={() => setWheelOpen(false)}
        droneMode={hud.droneMode}
        cruiseControl={hud.cruiseControl}
        headlightsBoost={hud.headlightsBoost}
        slowMo={hud.slowMo}
        onFoot={hud.onFoot}
        onAction={(action: GadgetAction) => {
          const eng = engineRef.current;
          if (!eng) return;
          if (action === 'photo') {
            const url = eng.capturePhotoDataUrl();
            if (url) {
              const a = document.createElement('a');
              a.href = url;
              a.download = `himalaya-apex-${Date.now()}.png`;
              a.click();
              setOpenWorldSave((s) => {
                const next = { ...s, photosTaken: s.photosTaken + 1 };
                saveOpenWorldSave(next);
                return next;
              });
              setSnapToast('Snapmatic photo saved!');
              window.setTimeout(() => setSnapToast(null), 2600);
            }
          } else if (action === 'drone') eng.toggleDroneMode();
          else if (action === 'cruise') eng.toggleCruiseControl();
          else if (action === 'headlights') eng.toggleHeadlightsBoost();
          else if (action === 'flare') eng.dropAirFlare();
          else if (action === 'smoke') eng.deploySmokeScreen();
          else if (action === 'superjump') eng.launchSuperJump();
          else if (action === 'dash') eng.triggerNitroDash();
          else if (action === 'slowmo') eng.toggleSlowMo();
          else if (action === 'repair') eng.restoreVitals('all');
          else if (action === 'spawn-wave') eng.spawnGoldenRelicNearby();
          else eng.triggerEmote(action);
        }}
      />

      {/* ============================ GTA V-STYLE NEPALPHONE SMARTPHONE ============================ */}
      <NepalPhoneModal
        isOpen={phoneOpen && hud.phase === 'racing'}
        onClose={() => setPhoneOpen(false)}
        credits={garage.credits}
        health={hud.health}
        armor={hud.armor}
        stamina={hud.stamina}
        repXp={hud.repXp}
        respectLevel={hud.respectLevel}
        missionsCompleted={hud.missionsCompleted}
        wantedLevel={hud.wantedLevel}
        discoveredCount={hud.discoveredCount}
        totalLandmarks={hud.totalLandmarks}
        godMode={hud.godMode}
        lowGravity={hud.lowGravity}
        slowMo={hud.slowMo}
        onFoot={hud.onFoot}
        droneMode={hud.droneMode}
        cruiseControl={hud.cruiseControl}
        headlightsBoost={hud.headlightsBoost}
        weatherOverride={weatherOverride}
        musicTrack={musicTrack}
        activeMission={hud.activeMission}
        gpsLat={hud.gpsLat}
        gpsLng={hud.gpsLng}
        currentVehicleId={selectedBike.id}
        saveState={openWorldSave}
        stockPrices={stockPrices}
        stockChanges={stockChanges}
        totalDistanceKm={hud.totalDistanceKm}
        collectiblesFound={hud.collectiblesFound}
        stuntBonusCount={hud.stuntBonusCount}
        onStartMission={(id) => {
          engineRef.current?.startOpenWorldMission(id);
          setPhoneOpen(false);
        }}
        onStartCustomMission={(tpl) => {
          engineRef.current?.startCustomMission(tpl);
          setPhoneOpen(false);
        }}
        onCancelMission={() => engineRef.current?.cancelMission()}
        onServiceAction={(action) => {
          if (action === 'walk') {
            engineRef.current?.toggleOnFoot();
            return;
          }
          if (action === 'namaste') {
            engineRef.current?.triggerNamasteEmote();
            return;
          }
          if (action === 'air-rescue') {
            engineRef.current?.spawnAtAirport();
            setPhoneOpen(false);
            return;
          }
          const cost =
            action === 'repair'
              ? 100
              : action === 'medkit'
              ? 75
              : action === 'armor'
              ? 150
              : hud.wantedLevel * 120;
          if (garage.credits < cost) return;
          setGarage((g) => {
            const next = { ...g, credits: Math.max(0, g.credits - cost) };
            saveGarage(next);
            return next;
          });
          if (action === 'clear-wanted') {
            engineRef.current?.payPoliceFine();
          } else {
            engineRef.current?.restoreVitals(action);
          }
        }}
        onSummonVehicle={(bike) => {
          setSelectedBike(bike);
          engineRef.current?.summonVehicleNow(
            bike,
            garage.liveries[bike.id],
            garage.upgrades[bike.id]
          );
          setPhoneOpen(false);
        }}
        onToggleGodMode={() => engineRef.current?.setGodMode(!hud.godMode)}
        onToggleLowGravity={() => engineRef.current?.setLowGravity(!hud.lowGravity)}
        onToggleSlowMo={() => engineRef.current?.toggleSlowMo()}
        onToggleDrone={() => engineRef.current?.toggleDroneMode()}
        onToggleCruise={() => engineRef.current?.toggleCruiseControl()}
        onToggleHeadlights={() => engineRef.current?.toggleHeadlightsBoost()}
        onSnapPhoto={() => {
          const url = engineRef.current?.capturePhotoDataUrl();
          if (url) {
            const a = document.createElement('a');
            a.href = url;
            a.download = `himalaya-apex-${Date.now()}.png`;
            a.click();
            setOpenWorldSave((s) => {
              const next = { ...s, photosTaken: s.photosTaken + 1 };
              saveOpenWorldSave(next);
              return next;
            });
            setSnapToast('Snapmatic photo saved!');
            window.setTimeout(() => setSnapToast(null), 2600);
          }
        }}
        onSpawnRelic={() => {
          engineRef.current?.spawnGoldenRelicNearby();
          setPhoneOpen(false);
        }}
        onAdjustWanted={(delta) => engineRef.current?.adjustWantedLevel(delta)}
        onChangeWeather={handleChangeWeatherOverride}
        onChangeMusic={(tr) => {
          setMusicTrack(tr);
          engineRef.current?.setMusicTrack(tr);
        }}
        onBankTransfer={(kind, amount) => {
          if (kind === 'deposit') {
            const amt = Math.min(amount, garage.credits);
            if (amt <= 0) return;
            setGarage((g) => {
              const next = { ...g, credits: g.credits - amt };
              saveGarage(next);
              return next;
            });
            setOpenWorldSave((s) => {
              const next = { ...s, bankBalanceCr: s.bankBalanceCr + amt };
              saveOpenWorldSave(next);
              return next;
            });
          } else {
            const amt = Math.min(amount, openWorldSave.bankBalanceCr);
            if (amt <= 0) return;
            setOpenWorldSave((s) => {
              const next = { ...s, bankBalanceCr: s.bankBalanceCr - amt };
              saveOpenWorldSave(next);
              return next;
            });
            setGarage((g) => {
              const next = { ...g, credits: g.credits + amt };
              saveGarage(next);
              return next;
            });
          }
        }}
        onTradeStock={(symbol, action, qty) => {
          const price = stockPrices[symbol] ?? 200;
          if (action === 'buy') {
            const total = price * qty;
            if (garage.credits < total) return;
            setGarage((g) => {
              const next = { ...g, credits: g.credits - total };
              saveGarage(next);
              return next;
            });
            setOpenWorldSave((s) => {
              const prev = s.stockHoldings[symbol] ?? { shares: 0, avgCost: 0 };
              const nextShares = prev.shares + qty;
              const avgCost = Math.round((prev.shares * prev.avgCost + total) / nextShares);
              const next = {
                ...s,
                stockHoldings: { ...s.stockHoldings, [symbol]: { shares: nextShares, avgCost } },
              };
              saveOpenWorldSave(next);
              return next;
            });
          } else {
            const prev = openWorldSave.stockHoldings[symbol];
            if (!prev || prev.shares < qty) return;
            const total = price * qty;
            setOpenWorldSave((s) => {
              const cur = s.stockHoldings[symbol] ?? { shares: 0, avgCost: 0 };
              const next = {
                ...s,
                stockHoldings: {
                  ...s.stockHoldings,
                  [symbol]: { shares: Math.max(0, cur.shares - qty), avgCost: cur.avgCost },
                },
              };
              saveOpenWorldSave(next);
              return next;
            });
            setGarage((g) => {
              const next = { ...g, credits: g.credits + total };
              saveGarage(next);
              return next;
            });
          }
        }}
        onBuyProperty={(propertyId) => {
          const prop = NEPAL_PROPERTIES.find((p) => p.id === propertyId);
          if (!prop || openWorldSave.ownedProperties.includes(propertyId)) return;
          if (garage.credits < prop.priceCr) return;
          setGarage((g) => {
            const next = { ...g, credits: g.credits - prop.priceCr };
            saveGarage(next);
            return next;
          });
          setOpenWorldSave((s) => {
            const next = { ...s, ownedProperties: [...s.ownedProperties, propertyId] };
            saveOpenWorldSave(next);
            return next;
          });
          setSnapToast(`Purchased ${prop.name}!`);
          window.setTimeout(() => setSnapToast(null), 2600);
        }}
        onCollectRent={() => {
          const payout = openWorldSave.pendingRentCr;
          if (payout <= 0) return;
          setGarage((g) => {
            const next = { ...g, credits: g.credits + payout };
            saveGarage(next);
            return next;
          });
          setOpenWorldSave((s) => {
            const next = { ...s, pendingRentCr: 0 };
            saveOpenWorldSave(next);
            return next;
          });
          setSnapToast(`Collected +${payout} CR Empire rent!`);
          window.setTimeout(() => setSnapToast(null), 2400);
        }}
        onUpdateTuning={(patch: Partial<TuningState>, costCr: number) => {
          if (costCr > 0 && garage.credits < costCr) return;
          if (costCr > 0) {
            setGarage((g) => {
              const next = { ...g, credits: g.credits - costCr };
              saveGarage(next);
              return next;
            });
          }
          setOpenWorldSave((s) => {
            const tuning = { ...s.tuning, ...patch };
            const next = { ...s, tuning };
            saveOpenWorldSave(next);
            engineRef.current?.applyTuningVisuals(
              tuning.paintHex,
              tuning.underglowHex,
              {
                engine: tuning.engine,
                brakes: tuning.brakes,
                turbo: tuning.turbo,
                armor: tuning.armor,
                tires: tuning.tires,
              },
              tuning.plateText
            );
            return next;
          });
        }}
        onEquipOrBuyOutfit={(outfitId) => {
          const fit = WARDROBE_OUTFITS.find((o) => o.id === outfitId);
          if (!fit) return;
          const owned = openWorldSave.ownedOutfits.includes(outfitId);
          if (!owned) {
            if (garage.credits < fit.priceCr) return;
            setGarage((g) => {
              const next = { ...g, credits: g.credits - fit.priceCr };
              saveGarage(next);
              return next;
            });
          }
          setOpenWorldSave((s) => {
            const next: OpenWorldSaveState = {
              ...s,
              ownedOutfits: owned ? s.ownedOutfits : [...s.ownedOutfits, outfitId],
              activeOutfitId: outfitId,
            };
            saveOpenWorldSave(next);
            return next;
          });
          engineRef.current?.setAvatarOutfit(fit.primaryHex, fit.secondaryHex, fit.accentHex);
          setSnapToast(`Outfit equipped: ${fit.name}`);
          window.setTimeout(() => setSnapToast(null), 2200);
        }}
        onTriggerEmote={(em) => {
          engineRef.current?.triggerEmote(em);
          setPhoneOpen(false);
        }}
        onClaimAchievement={(achievementId) => {
          const ach = ACHIEVEMENTS_CATALOG.find((a) => a.id === achievementId);
          if (!ach || openWorldSave.claimedAchievements.includes(achievementId)) return;
          setGarage((g) => {
            const next = { ...g, credits: g.credits + ach.rewardCr };
            saveGarage(next);
            return next;
          });
          setOpenWorldSave((s) => {
            const next = {
              ...s,
              claimedAchievements: [...s.claimedAchievements, achievementId],
            };
            saveOpenWorldSave(next);
            return next;
          });
          setSnapToast(`Achievement claimed: +${ach.rewardCr} CR!`);
          window.setTimeout(() => setSnapToast(null), 2400);
        }}
        onLaunchActivity={(item: WorldActivityItem, quickClaim?: boolean) => {
          if (quickClaim) {
            if (openWorldSave.claimedActivities.includes(item.id)) return;
            setGarage((g) => {
              const next = { ...g, credits: g.credits + item.rewardCr };
              saveGarage(next);
              return next;
            });
            setOpenWorldSave((s) => {
              const next = {
                ...s,
                claimedActivities: [...s.claimedActivities, item.id],
              };
              saveOpenWorldSave(next);
              return next;
            });
            setSnapToast(`+${item.rewardCr} CR from ${item.title}`);
            window.setTimeout(() => setSnapToast(null), 2200);
          } else {
            engineRef.current?.startCustomMission({
              id: item.id,
              type: item.missionType,
              title: item.title,
              subtitle: item.summary,
              rewardCr: item.rewardCr,
              repReward: item.repReward,
              durationSec: item.missionType === 'escape' ? 24 : 95,
              minSpeedKmh: item.missionType === 'radar' ? 120 : item.missionType === 'stunt' ? 90 : undefined,
              minAltM: item.missionType === 'sky' ? 25 : undefined,
            });
            setPhoneOpen(false);
          }
        }}
      />
    </div>
  );

  if (!GOOGLE_MAPS_KEY) {
    return appShell;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_KEY}
      libraries={['maps', 'maps3d', 'marker', 'routes', 'streetView']}
      language="en"
      region="NP"
      onError={() => setQuotaExceeded(true)}
    >
      {appShell}
    </APIProvider>
  );
}
