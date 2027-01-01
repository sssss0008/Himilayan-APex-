import { useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  Camera,
  Car,
  Compass,
  Heart,
  Landmark,
  Music,
  Palette,
  Plane,
  Search,
  Shield,
  Shirt,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
  TrendingDown,
  TrendingUp,
  User,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  BIKE_FLEET,
  type BikeSpec,
  type WeatherOverride,
} from '../data/nepalCities';
import type { MusicTrack } from '../game/audio';
import {
  OPEN_WORLD_MISSIONS,
  type ActiveMissionSnapshot,
  type OpenWorldMissionTemplate,
  type OpenWorldMissionType,
} from '../game/openWorldMissions';
import {
  ACHIEVEMENTS_CATALOG,
  NEON_SWATCHES,
  NEPAL_PROPERTIES,
  NEPSE_STOCKS,
  PAINT_SWATCHES,
  WARDROBE_OUTFITS,
  getProceduralMissions,
  getUpgradeCost,
  getWorldActivitiesCatalog,
  type OpenWorldSaveState,
  type TuningState,
  type WorldActivityItem,
} from '../game/openWorldCatalog';

type PhoneApp =
  | 'home'
  | 'bank'
  | 'jobs'
  | 'stocks'
  | 'empire'
  | 'customs'
  | 'style'
  | 'fleet'
  | 'activities'
  | 'awards'
  | 'sandbox'
  | 'stats';

interface NepalPhoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  credits: number;
  health: number;
  armor: number;
  stamina: number;
  repXp: number;
  respectLevel: number;
  missionsCompleted: number;
  wantedLevel: number;
  discoveredCount: number;
  totalLandmarks: number;
  godMode: boolean;
  lowGravity: boolean;
  slowMo: boolean;
  onFoot: boolean;
  droneMode: boolean;
  cruiseControl: boolean;
  headlightsBoost: boolean;
  weatherOverride: WeatherOverride;
  musicTrack: MusicTrack;
  activeMission: ActiveMissionSnapshot | null;
  gpsLat: number;
  gpsLng: number;
  currentVehicleId: string;
  saveState: OpenWorldSaveState;
  stockPrices: Record<string, number>;
  stockChanges: Record<string, number>;
  totalDistanceKm: number;
  collectiblesFound: number;
  stuntBonusCount: number;
  onStartMission: (missionId: string) => void;
  onStartCustomMission: (tpl: OpenWorldMissionTemplate) => void;
  onCancelMission: () => void;
  onServiceAction: (
    action: 'medkit' | 'armor' | 'repair' | 'clear-wanted' | 'air-rescue' | 'walk' | 'namaste'
  ) => void;
  onSummonVehicle: (bike: BikeSpec) => void;
  onToggleGodMode: () => void;
  onToggleLowGravity: () => void;
  onToggleSlowMo: () => void;
  onToggleDrone: () => void;
  onToggleCruise: () => void;
  onToggleHeadlights: () => void;
  onSnapPhoto: () => void;
  onSpawnRelic: () => void;
  onAdjustWanted: (delta: number) => void;
  onChangeWeather: (ov: WeatherOverride) => void;
  onChangeMusic: (tr: MusicTrack) => void;
  onBankTransfer: (kind: 'deposit' | 'withdraw', amount: number) => void;
  onTradeStock: (symbol: string, action: 'buy' | 'sell', qty: number) => void;
  onBuyProperty: (propertyId: string) => void;
  onCollectRent: () => void;
  onUpdateTuning: (next: Partial<TuningState>, costCr: number) => void;
  onEquipOrBuyOutfit: (outfitId: string) => void;
  onTriggerEmote: (emote: 'namaste' | 'salute' | 'victory' | 'dance' | 'wave') => void;
  onClaimAchievement: (achievementId: string) => void;
  onLaunchActivity: (item: WorldActivityItem, quickClaim?: boolean) => void;
}

const MUSIC_STATIONS: Array<{ id: MusicTrack; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'bansuri', label: 'Bansuri Flute' },
  { id: 'selo', label: 'Tamang Selo' },
  { id: 'dhime', label: 'Newari Dhime' },
  { id: 'tharu', label: 'Tharu Dhol' },
  { id: 'sherpa', label: 'Sherpa Chime' },
  { id: 'dohori', label: 'Lok Dohori' },
  { id: 'thamel', label: 'Thamel Folk' },
];

const SANDBOX_WEATHER: Array<{ id: WeatherOverride; label: string }> = [
  { id: 'live', label: 'Live' },
  { id: 'dawn', label: 'Dawn' },
  { id: 'golden', label: 'Golden' },
  { id: 'monsoon', label: 'Monsoon' },
  { id: 'night', label: 'Night' },
  { id: 'snow', label: 'Snow' },
];

/** Expanded GTA V-style NepalOS smartphone with 12 integrated apps, NEPSE stock market, real estate empire, LS Customs, 126 playable contracts, and 2,400+ open-world activities. */
export function NepalPhoneModal(props: NepalPhoneModalProps) {
  const {
    isOpen,
    onClose,
    credits,
    health,
    armor,
    stamina,
    repXp,
    respectLevel,
    missionsCompleted,
    wantedLevel,
    discoveredCount,
    totalLandmarks,
    godMode,
    lowGravity,
    slowMo,
    onFoot,
    droneMode,
    cruiseControl,
    headlightsBoost,
    weatherOverride,
    musicTrack,
    activeMission,
    gpsLat,
    gpsLng,
    currentVehicleId,
    saveState,
    stockPrices,
    stockChanges,
    totalDistanceKm,
    collectiblesFound,
    stuntBonusCount,
    onStartMission,
    onStartCustomMission,
    onCancelMission,
    onServiceAction,
    onSummonVehicle,
    onToggleGodMode,
    onToggleLowGravity,
    onToggleSlowMo,
    onToggleDrone,
    onToggleCruise,
    onToggleHeadlights,
    onSnapPhoto,
    onSpawnRelic,
    onAdjustWanted,
    onChangeWeather,
    onChangeMusic,
    onBankTransfer,
    onTradeStock,
    onBuyProperty,
    onCollectRent,
    onUpdateTuning,
    onEquipOrBuyOutfit,
    onTriggerEmote,
    onClaimAchievement,
    onLaunchActivity,
  } = props;

  const [app, setApp] = useState<PhoneApp>('home');
  const [jobFilter, setJobFilter] = useState<'all' | OpenWorldMissionType>('all');
  const [actSearch, setActSearch] = useState('');
  const [actCategory, setActCategory] = useState<'ALL' | WorldActivityItem['category']>('ALL');
  const [actPage, setActPage] = useState(0);
  const [plateDraft, setPlateDraft] = useState(saveState.tuning.plateText);

  const allMissions = useMemo(
    () => [...OPEN_WORLD_MISSIONS, ...getProceduralMissions()],
    []
  );
  const filteredMissions = useMemo(
    () => (jobFilter === 'all' ? allMissions : allMissions.filter((m) => m.type === jobFilter)),
    [allMissions, jobFilter]
  );

  const allActivities = useMemo(() => getWorldActivitiesCatalog(), []);
  const filteredActivities = useMemo(() => {
    const q = actSearch.trim().toLowerCase();
    return allActivities.filter((a) => {
      if (actCategory !== 'ALL' && a.category !== actCategory) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [allActivities, actCategory, actSearch]);

  const pageItems = filteredActivities.slice(actPage * 20, actPage * 20 + 20);
  const maxPage = Math.max(0, Math.ceil(filteredActivities.length / 20) - 1);

  const portfolioValue = useMemo(() => {
    return Object.entries(saveState.stockHoldings).reduce((sum, [sym, pos]) => {
      return sum + (stockPrices[sym] ?? 0) * pos.shares;
    }, 0);
  }, [saveState.stockHoldings, stockPrices]);

  const netWorth = credits + saveState.bankBalanceCr + portfolioValue;

  const getMetricValue = (metric: (typeof ACHIEVEMENTS_CATALOG)[number]['metric']): number => {
    switch (metric) {
      case 'missions': return missionsCompleted;
      case 'credits': return netWorth;
      case 'respect': return respectLevel;
      case 'properties': return saveState.ownedProperties.length;
      case 'stocksOwned': return Object.values(saveState.stockHoldings).filter((p) => p.shares > 0).length;
      case 'collectibles': return collectiblesFound + saveState.collectiblesFound;
      case 'stunts': return stuntBonusCount + saveState.stuntBonusCount;
      case 'photos': return saveState.photosTaken;
      case 'outfits': return saveState.ownedOutfits.length;
      case 'distanceKm': return totalDistanceKm + saveState.totalDistanceKm;
      case 'activitiesClaimed': return saveState.claimedActivities.length;
      case 'wantedPeak': return Math.max(wantedLevel, saveState.wantedPeak);
      default: return 0;
    }
  };

  if (!isOpen) return null;

  const APP_GRID: Array<{ id: PhoneApp; label: string; icon: typeof Smartphone; tone: string; badge?: string }> = [
    { id: 'jobs', label: 'Jobs', icon: Briefcase, tone: 'bg-[#3b290c] text-[#facc15]', badge: '126' },
    { id: 'activities', label: 'Explore', icon: Compass, tone: 'bg-[#0e2a3b] text-[#38bdf8]', badge: '2.4K' },
    { id: 'stocks', label: 'NEPSE', icon: TrendingUp, tone: 'bg-[#0f2e1d] text-[#4ade80]' },
    { id: 'empire', label: 'Empire', icon: Building2, tone: 'bg-[#2a1c3d] text-[#c084fc]', badge: `${saveState.ownedProperties.length}/12` },
    { id: 'customs', label: 'Customs', icon: Palette, tone: 'bg-[#3b1925] text-[#fb7185]' },
    { id: 'style', label: 'Style', icon: Shirt, tone: 'bg-[#1a293a] text-[#93c5fd]' },
    { id: 'fleet', label: 'Fleet', icon: Car, tone: 'bg-[#152a36] text-[#67e8f9]', badge: `${BIKE_FLEET.length}` },
    { id: 'bank', label: 'Bank', icon: Landmark, tone: 'bg-[#163022] text-[#34d399]' },
    { id: 'awards', label: 'Awards', icon: Award, tone: 'bg-[#33270d] text-[#fbbf24]', badge: `${saveState.claimedAchievements.length}/24` },
    { id: 'sandbox', label: 'Cheats', icon: Sliders, tone: 'bg-[#331616] text-[#f87171]' },
    { id: 'stats', label: 'Radio', icon: Music, tone: 'bg-[#172838] text-[#60a5fa]' },
    { id: 'home', label: 'Home', icon: Smartphone, tone: 'bg-[#1e2636] text-white' },
  ];

  return (
    <div className="pointer-events-auto fixed bottom-24 right-4 z-50 flex w-[340px] max-w-[94vw] flex-col overflow-hidden rounded-[22px] border-2 border-[#3f4e63] bg-[#0a0f18]/97 shadow-[0_20px_55px_rgba(0,0,0,0.88)]">
      {/* Top Status Bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#121a28] px-3.5 py-2">
        <div className="flex items-center gap-1.5 text-[10px] font-black text-[#9cd4ff]">
          {app !== 'home' && (
            <button
              type="button"
              onClick={() => setApp('home')}
              className="mr-0.5 rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-white hover:bg-[#f0b43b] hover:text-black"
            >
              Apps
            </button>
          )}
          <Smartphone className="h-3.5 w-3.5 text-[#f0b43b]" />
          <span>NEPAL OS PRO</span>
        </div>
        <div className="h-1.5 w-10 rounded-full bg-white/15" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Nepal Phone"
          className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-[#e6392e] hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      {/* Live Cash, Bank & Wanted Strip */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0d1420] px-3 py-1.5 text-[10px]">
        <span className="font-mono-num font-black text-[#4ade80]">
          {credits.toLocaleString()} CR
        </span>
        <span className="font-mono-num text-[9px] font-bold text-[#38bdf8]">
          VAULT {saveState.bankBalanceCr.toLocaleString()}
        </span>
        <span className="font-bold text-[#f0b43b]">LVL {respectLevel}</span>
        <span className="flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className={`h-2.5 w-2.5 ${s <= wantedLevel ? 'fill-[#f0b43b] text-[#f0b43b]' : 'text-white/15'}`}
            />
          ))}
        </span>
      </div>

      {/* Main Scrollable Screen */}
      <div className="apex-scroll h-[360px] overflow-y-auto p-3 text-xs">
        {app === 'home' && (
          <div className="space-y-3">
            {/* Smartphone App Launcher Grid */}
            <div className="grid grid-cols-4 gap-1.5">
              {APP_GRID.filter((a) => a.id !== 'home').map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setApp(item.id)}
                    className="relative flex flex-col items-center rounded-xl border border-white/10 bg-[#121a28] px-1 py-2 text-center transition hover:border-[#f0b43b]/70"
                  >
                    {item.badge && (
                      <span className="absolute -right-1 -top-1 rounded-full bg-[#f0b43b] px-1 text-[8px] font-black text-black">
                        {item.badge}
                      </span>
                    )}
                    <div className={`mb-1 flex h-8 w-8 items-center justify-center rounded-lg ${item.tone}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="text-[9px] font-bold text-white/90">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {saveState.pendingRentCr > 0 && (
              <button
                type="button"
                onClick={onCollectRent}
                className="flex w-full items-center justify-between rounded-lg border border-[#4ade80]/50 bg-[#102b1c] px-2.5 py-2 text-left text-[10px] font-bold text-[#86efac]"
              >
                <span>Empire Rent Ready to Collect</span>
                <span className="font-mono-num font-black">+{saveState.pendingRentCr} CR</span>
              </button>
            )}

            <div className="space-y-1.5">
              <div className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/45">
                Quick Dispatch &amp; Contacts
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" onClick={() => onServiceAction('repair')} className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141d2c] px-2 py-2 text-left hover:border-[#f0b43b]">
                  <Wrench className="h-3.5 w-3.5 text-[#f0b43b]" />
                  <div>
                    <div className="text-[10px] font-bold text-white">Mechanic</div>
                    <div className="text-[8px] text-[#4ade80]">100 CR</div>
                  </div>
                </button>
                <button type="button" onClick={() => onServiceAction('medkit')} className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141d2c] px-2 py-2 text-left hover:border-[#4ade80]">
                  <Heart className="h-3.5 w-3.5 text-[#4ade80]" />
                  <div>
                    <div className="text-[10px] font-bold text-white">First Aid</div>
                    <div className="text-[8px] text-[#4ade80]">75 CR</div>
                  </div>
                </button>
                <button type="button" onClick={() => onServiceAction('armor')} className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#141d2c] px-2 py-2 text-left hover:border-[#60a5fa]">
                  <Shield className="h-3.5 w-3.5 text-[#60a5fa]" />
                  <div>
                    <div className="text-[10px] font-bold text-white">Armor Vest</div>
                    <div className="text-[8px] text-[#60a5fa]">150 CR</div>
                  </div>
                </button>
                <button type="button" onClick={() => onServiceAction('air-rescue')} className="flex items-center gap-1.5 rounded-lg border border-[#3b6a94]/50 bg-[#102033] px-2 py-2 text-left hover:border-[#63b6ff]">
                  <Plane className="h-3.5 w-3.5 text-[#63b6ff]" />
                  <div>
                    <div className="text-[10px] font-bold text-white">Air Rescue</div>
                    <div className="text-[8px] text-[#7dd3fc]">FREE</div>
                  </div>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" onClick={() => onServiceAction('clear-wanted')} disabled={wantedLevel === 0} className="rounded-lg border border-white/10 bg-[#141d2c] py-1.5 text-[10px] font-bold text-[#fca5a5] disabled:opacity-40">
                  Clear Stars ({wantedLevel * 120} CR)
                </button>
                <button type="button" onClick={() => onServiceAction('walk')} className="rounded-lg border border-white/15 bg-[#151e2c] py-1.5 text-[10px] font-bold text-[#e2e8f0]">
                  {onFoot ? 'Enter Vehicle (U)' : 'Step Out (U)'}
                </button>
              </div>
            </div>
          </div>
        )}

        {app === 'bank' && (
          <div className="space-y-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#34d399]">
              Nabil Bank Vault &amp; Net Worth
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="rounded-lg border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Wallet Cash</div>
                <div className="font-mono-num text-sm font-black text-[#4ade80]">{credits.toLocaleString()}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Safe Bank Vault</div>
                <div className="font-mono-num text-sm font-black text-[#38bdf8]">{saveState.bankBalanceCr.toLocaleString()}</div>
              </div>
              <div className="col-span-2 rounded-lg border border-[#f0b43b]/30 bg-[#1b1810] p-2">
                <div className="flex justify-between">
                  <span className="text-white/60">Total Net Worth (Cash + Vault + NEPSE)</span>
                  <span className="font-mono-num font-black text-[#f0b43b]">{Math.round(netWorth).toLocaleString()} CR</span>
                </div>
              </div>
            </div>
            <div className="text-[10px] font-bold text-white/60">Deposit Cash → Vault</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[250, 1000, 5000].map((amt) => (
                <button key={`d-${amt}`} type="button" onClick={() => onBankTransfer('deposit', amt)} className="rounded border border-[#4ade80]/40 bg-[#10291a] py-1.5 text-[10px] font-bold text-[#86efac]">
                  +{amt}
                </button>
              ))}
            </div>
            <div className="text-[10px] font-bold text-white/60">Withdraw Vault → Cash</div>
            <div className="grid grid-cols-3 gap-1.5">
              {[250, 1000, 5000].map((amt) => (
                <button key={`w-${amt}`} type="button" onClick={() => onBankTransfer('withdraw', amt)} className="rounded border border-[#38bdf8]/40 bg-[#102336] py-1.5 text-[10px] font-bold text-[#7dd3fc]">
                  -{amt}
                </button>
              ))}
            </div>
          </div>
        )}

        {app === 'jobs' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#facc15]">
                Contracts ({filteredMissions.length})
              </span>
              {activeMission && (
                <button type="button" onClick={onCancelMission} className="text-[10px] font-bold text-[#f87171] hover:underline">
                  Cancel Active
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1">
              {(['all', 'taxi', 'cargo', 'radar', 'escape', 'sky', 'stunt'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setJobFilter(t)}
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                    jobFilter === t ? 'bg-[#f0b43b] text-black' : 'bg-white/10 text-white/65'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            {filteredMissions.slice(0, 35).map((m) => {
              const isActive = activeMission?.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    OPEN_WORLD_MISSIONS.some((x) => x.id === m.id)
                      ? onStartMission(m.id)
                      : onStartCustomMission(m)
                  }
                  className={`w-full rounded-lg border px-2.5 py-1.5 text-left transition ${
                    isActive ? 'border-[#f0b43b] bg-[#2a200d]' : 'border-white/10 bg-[#141d2c] hover:border-[#f0b43b]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold text-white">{m.title}</span>
                    <span className="shrink-0 font-mono-num text-[10px] font-black text-[#4ade80]">+{m.rewardCr}</span>
                  </div>
                  <div className="text-[9px] text-white/55">{m.subtitle}</div>
                </button>
              );
            })}
          </div>
        )}

        {app === 'stocks' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#4ade80]">
                NEPSE Live Market
              </span>
              <span className="font-mono-num text-[10px] font-bold text-[#fde047]">
                Port: {Math.round(portfolioValue).toLocaleString()} CR
              </span>
            </div>
            {NEPSE_STOCKS.map((st) => {
              const price = stockPrices[st.symbol] ?? st.basePrice;
              const chg = stockChanges[st.symbol] ?? 0;
              const held = saveState.stockHoldings[st.symbol]?.shares ?? 0;
              const up = chg >= 0;
              return (
                <div key={st.symbol} className="rounded-lg border border-white/10 bg-[#141d2c] p-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-black text-white">{st.symbol}</span>
                      <span className="ml-1.5 text-[9px] text-white/50">{st.sector}</span>
                    </div>
                    <div className={`flex items-center gap-0.5 font-mono-num text-[10px] font-bold ${up ? 'text-[#4ade80]' : 'text-[#f87171]'}`}>
                      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {price} ({up ? '+' : ''}{chg.toFixed(1)}%)
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <span className="text-[9px] text-white/60">Owned: {held} sh</span>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => onTradeStock(st.symbol, 'buy', 1)} className="rounded bg-[#14532d] px-1.5 py-0.5 text-[9px] font-bold text-[#86efac]">
                        Buy 1
                      </button>
                      <button type="button" onClick={() => onTradeStock(st.symbol, 'sell', 1)} disabled={held <= 0} className="rounded bg-[#7f1d1d] px-1.5 py-0.5 text-[9px] font-bold text-[#fca5a5] disabled:opacity-35">
                        Sell 1
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {app === 'empire' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#c084fc]">
                Nepal Real Estate ({saveState.ownedProperties.length}/12)
              </span>
              {saveState.pendingRentCr > 0 && (
                <button type="button" onClick={onCollectRent} className="rounded bg-[#15803d] px-2 py-0.5 text-[9px] font-black text-white">
                  Collect +{saveState.pendingRentCr}
                </button>
              )}
            </div>
            {NEPAL_PROPERTIES.map((prop) => {
              const owned = saveState.ownedProperties.includes(prop.id);
              return (
                <div key={prop.id} className={`rounded-lg border p-2 ${owned ? 'border-[#c084fc]/60 bg-[#211533]' : 'border-white/10 bg-[#141d2c]'}`}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-bold text-white">{prop.name}</span>
                    <span className="shrink-0 text-[9px] font-bold text-[#4ade80]">+{prop.incomePerTick}/tick</span>
                  </div>
                  <div className="text-[9px] text-white/55">{prop.city} · {prop.kind} · {prop.description}</div>
                  <div className="mt-1 flex justify-end">
                    {owned ? (
                      <span className="rounded bg-[#c084fc]/20 px-2 py-0.5 text-[9px] font-bold text-[#e9d5ff]">OWNED</span>
                    ) : (
                      <button type="button" onClick={() => onBuyProperty(prop.id)} className="rounded bg-[#f0b43b] px-2 py-0.5 text-[9px] font-black text-black">
                        Buy {prop.priceCr.toLocaleString()} CR
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {app === 'customs' && (
          <div className="space-y-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#fb7185]">
              LS Customs Tuning &amp; Neon
            </div>
            <div>
              <div className="mb-1 text-[9px] font-bold text-white/60">Paint Finish</div>
              <div className="grid grid-cols-6 gap-1">
                {PAINT_SWATCHES.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    title={`${sw.name} (${sw.priceCr} CR)`}
                    onClick={() => onUpdateTuning({ paintHex: sw.hex }, saveState.tuning.paintHex === sw.hex ? 0 : sw.priceCr)}
                    className={`h-6 rounded border-2 ${saveState.tuning.paintHex === sw.hex ? 'border-white' : 'border-white/15'}`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1 text-[9px] font-bold text-white/60">Neon Underglow</div>
              <div className="grid grid-cols-4 gap-1">
                {NEON_SWATCHES.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => onUpdateTuning({ underglowHex: sw.hex }, saveState.tuning.underglowHex === sw.hex ? 0 : sw.priceCr)}
                    className={`rounded border px-1 py-1 text-[8px] font-bold ${saveState.tuning.underglowHex === sw.hex ? 'border-white bg-white/15 text-white' : 'border-white/10 bg-[#141d2c] text-white/70'}`}
                  >
                    {sw.name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1 text-[9px] font-bold text-white/60">Custom Nepal Plate</div>
              <div className="flex gap-1">
                <input
                  value={plateDraft}
                  onChange={(e) => setPlateDraft(e.target.value.toUpperCase().slice(0, 15))}
                  className="flex-1 rounded border border-white/15 bg-[#141d2c] px-2 py-1 font-mono-num text-[10px] font-bold text-white outline-none"
                />
                <button type="button" onClick={() => onUpdateTuning({ plateText: plateDraft }, 0)} className="rounded bg-[#f0b43b] px-2 py-1 text-[9px] font-black text-black">
                  Save
                </button>
              </div>
            </div>
            <div className="space-y-1">
              {(['engine', 'brakes', 'turbo', 'armor', 'tires'] as const).map((k) => {
                const lv = saveState.tuning[k];
                const cost = getUpgradeCost(lv);
                return (
                  <div key={k} className="flex items-center justify-between rounded border border-white/10 bg-[#141d2c] px-2 py-1.5">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-white">{k}</span>
                      <span className="ml-1.5 text-[9px] text-[#facc15]">LVL {lv}/5</span>
                    </div>
                    <button
                      type="button"
                      disabled={lv >= 5}
                      onClick={() => onUpdateTuning({ [k]: lv + 1 }, cost)}
                      className="rounded bg-[#15803d] px-2 py-0.5 text-[9px] font-bold text-white disabled:opacity-40"
                    >
                      {lv >= 5 ? 'MAX' : `${cost} CR`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {app === 'style' && (
          <div className="space-y-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#93c5fd]">
              Emotes &amp; 3D Avatar Wardrobe
            </div>
            <div className="grid grid-cols-5 gap-1">
              {(['namaste', 'salute', 'victory', 'dance', 'wave'] as const).map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => onTriggerEmote(em)}
                  className="rounded border border-white/15 bg-[#141d2c] py-1.5 text-[8px] font-bold capitalize text-[#fde68a] hover:border-[#f0b43b]"
                >
                  {em}
                </button>
              ))}
            </div>
            <div className="space-y-1">
              {WARDROBE_OUTFITS.map((fit) => {
                const owned = saveState.ownedOutfits.includes(fit.id);
                const equipped = saveState.activeOutfitId === fit.id;
                return (
                  <button
                    key={fit.id}
                    type="button"
                    onClick={() => onEquipOrBuyOutfit(fit.id)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2 py-1.5 text-left ${equipped ? 'border-[#38bdf8] bg-[#12263b]' : 'border-white/10 bg-[#141d2c]'}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="h-4 w-4 rounded-full border border-white/30" style={{ backgroundColor: fit.primaryHex }} />
                      <div>
                        <div className="text-[10px] font-bold text-white">{fit.name}</div>
                        <div className="text-[8px] text-white/50">{fit.role}</div>
                      </div>
                    </div>
                    <span className="text-[9px] font-black text-[#4ade80]">
                      {equipped ? 'WORN' : owned ? 'EQUIP' : `${fit.priceCr} CR`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {app === 'fleet' && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#67e8f9]">
              Instant Vehicle Delivery ({BIKE_FLEET.length})
            </div>
            {BIKE_FLEET.map((bike) => {
              const active = bike.id === currentVehicleId;
              return (
                <button
                  key={bike.id}
                  type="button"
                  onClick={() => onSummonVehicle(bike)}
                  className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition ${
                    active ? 'border-[#63b6ff] bg-[#12263b]' : 'border-white/10 bg-[#141d2c] hover:border-[#63b6ff]/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">{bike.name}</div>
                    <div className="text-[9px] uppercase tracking-wider text-white/50">
                      {bike.vehicleClass ?? 'bike'} · {bike.topSpeedKmh} km/h
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-[#9cd4ff]">
                    {active ? 'ACTIVE' : 'SPAWN'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {app === 'activities' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#38bdf8]">
                2,400+ Nepal Activities
              </span>
              <span className="text-[9px] font-bold text-[#4ade80]">
                {saveState.claimedActivities.length} done
              </span>
            </div>
            <div className="flex items-center gap-1 rounded border border-white/15 bg-[#141d2c] px-2 py-1">
              <Search className="h-3 w-3 text-white/45" />
              <input
                placeholder="Search city, bounty, photo..."
                value={actSearch}
                onChange={(e) => {
                  setActSearch(e.target.value);
                  setActPage(0);
                }}
                className="w-full bg-transparent text-[10px] text-white outline-none placeholder:text-white/35"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {(['ALL', 'Daily Quest', 'Street Event', 'Photo Spot', 'Radio Dispatch', 'Stunt Line', 'Bounty', 'Hidden Cache'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setActCategory(cat);
                    setActPage(0);
                  }}
                  className={`rounded px-1.5 py-0.5 text-[8px] font-bold ${actCategory === cat ? 'bg-[#38bdf8] text-black' : 'bg-white/10 text-white/65'}`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="space-y-1">
              {pageItems.map((item) => {
                const claimed = saveState.claimedActivities.includes(item.id);
                return (
                  <div key={item.id} className="rounded-lg border border-white/10 bg-[#141d2c] p-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[10px] font-bold text-white">{item.title}</span>
                      <span className="shrink-0 text-[9px] font-black text-[#4ade80]">+{item.rewardCr}</span>
                    </div>
                    <div className="text-[8px] text-white/55">{item.city} · {item.category} · +{item.repReward} REP</div>
                    <div className="mt-1 flex gap-1">
                      <button type="button" onClick={() => onLaunchActivity(item, false)} className="flex-1 rounded bg-[#1d4ed8] py-0.5 text-[8px] font-bold text-white">
                        Launch Beacon
                      </button>
                      <button
                        type="button"
                        disabled={claimed}
                        onClick={() => onLaunchActivity(item, true)}
                        className="rounded bg-[#15803d] px-2 py-0.5 text-[8px] font-bold text-white disabled:opacity-40"
                      >
                        {claimed ? 'Claimed' : 'Quick Claim'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between pt-1 text-[9px] text-white/65">
              <button type="button" disabled={actPage <= 0} onClick={() => setActPage((p) => p - 1)} className="rounded bg-white/10 px-2 py-0.5 disabled:opacity-35">
                Prev
              </button>
              <span>Page {actPage + 1}/{maxPage + 1} ({filteredActivities.length})</span>
              <button type="button" disabled={actPage >= maxPage} onClick={() => setActPage((p) => p + 1)} className="rounded bg-white/10 px-2 py-0.5 disabled:opacity-35">
                Next
              </button>
            </div>
          </div>
        )}

        {app === 'awards' && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#fbbf24]">
              Achievements ({saveState.claimedAchievements.length}/{ACHIEVEMENTS_CATALOG.length})
            </div>
            {ACHIEVEMENTS_CATALOG.map((ach) => {
              const cur = getMetricValue(ach.metric);
              const done = cur >= ach.target;
              const claimed = saveState.claimedAchievements.includes(ach.id);
              const pct = Math.min(100, Math.round((cur / ach.target) * 100));
              return (
                <div key={ach.id} className="rounded-lg border border-white/10 bg-[#141d2c] p-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-white">{ach.title}</span>
                    {claimed ? (
                      <span className="text-[8px] font-black text-[#4ade80]">DONE</span>
                    ) : done ? (
                      <button type="button" onClick={() => onClaimAchievement(ach.id)} className="rounded bg-[#f0b43b] px-1.5 py-0.5 text-[8px] font-black text-black">
                        Claim +{ach.rewardCr}
                      </button>
                    ) : (
                      <span className="text-[8px] text-white/50">{Math.floor(cur)}/{ach.target}</span>
                    )}
                  </div>
                  <div className="text-[8px] text-white/55">{ach.description}</div>
                  <div className="mt-1 h-1 overflow-hidden rounded bg-white/10">
                    <div className="h-full bg-[#f0b43b]" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {app === 'sandbox' && (
          <div className="space-y-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#f87171]">
              Director &amp; Sandbox Tools
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button type="button" onClick={onToggleGodMode} className={`rounded-lg border px-1 py-2 text-[9px] font-extrabold ${godMode ? 'border-[#4ade80] bg-[#12331f] text-[#86efac]' : 'border-white/12 bg-[#141d2c] text-white/75'}`}>
                <Shield className="mx-auto mb-0.5 h-3.5 w-3.5" /> Invincible
              </button>
              <button type="button" onClick={onToggleLowGravity} className={`rounded-lg border px-1 py-2 text-[9px] font-extrabold ${lowGravity ? 'border-[#a78bfa] bg-[#24183b] text-[#d8b4fe]' : 'border-white/12 bg-[#141d2c] text-white/75'}`}>
                <Sparkles className="mx-auto mb-0.5 h-3.5 w-3.5" /> Low Grav
              </button>
              <button type="button" onClick={onToggleSlowMo} className={`rounded-lg border px-1 py-2 text-[9px] font-extrabold ${slowMo ? 'border-[#f0b43b] bg-[#2b200d] text-[#fde68a]' : 'border-white/12 bg-[#141d2c] text-white/75'}`}>
                <Zap className="mx-auto mb-0.5 h-3.5 w-3.5" /> Slow-Mo
              </button>
              <button type="button" onClick={onToggleDrone} className={`rounded-lg border px-1 py-2 text-[9px] font-extrabold ${droneMode ? 'border-[#38bdf8] bg-[#10263a] text-[#7dd3fc]' : 'border-white/12 bg-[#141d2c] text-white/75'}`}>
                Drone Cam
              </button>
              <button type="button" onClick={onToggleCruise} className={`rounded-lg border px-1 py-2 text-[9px] font-extrabold ${cruiseControl ? 'border-[#4ade80] bg-[#12331f] text-[#86efac]' : 'border-white/12 bg-[#141d2c] text-white/75'}`}>
                Cruise Ctrl
              </button>
              <button type="button" onClick={onToggleHeadlights} className={`rounded-lg border px-1 py-2 text-[9px] font-extrabold ${headlightsBoost ? 'border-[#fde047] bg-[#2b250d] text-[#fef08a]' : 'border-white/12 bg-[#141d2c] text-white/75'}`}>
                High Beam
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={onSnapPhoto} className="flex items-center justify-center gap-1 rounded border border-[#38bdf8]/40 bg-[#102438] py-1.5 text-[9px] font-bold text-[#7dd3fc]">
                <Camera className="h-3 w-3" /> Snapmatic PNG
              </button>
              <button type="button" onClick={onSpawnRelic} className="rounded border border-[#f0b43b]/40 bg-[#2a200d] py-1.5 text-[9px] font-bold text-[#fde68a]">
                Drop Golden Relic
              </button>
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => onAdjustWanted(-1)} className="flex-1 rounded border border-white/15 bg-[#141d2c] py-1.5 text-[10px] font-bold text-white">-1 Star</button>
              <button type="button" onClick={() => onAdjustWanted(1)} className="flex-1 rounded border border-white/15 bg-[#141d2c] py-1.5 text-[10px] font-bold text-[#fca5a5]">+1 Star</button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {SANDBOX_WEATHER.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onChangeWeather(w.id)}
                  className={`rounded border py-1 text-[9px] font-bold ${weatherOverride === w.id ? 'border-[#f0b43b] bg-[#2a200d] text-[#fde68a]' : 'border-white/10 bg-[#141d2c] text-white/65'}`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {app === 'stats' && (
          <div className="space-y-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#60a5fa]">
              Profile &amp; Cultural Folk Radio
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="rounded border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Health / Armor</div>
                <div className="font-mono-num font-black text-[#4ade80]">{Math.round(health)}% / {Math.round(armor)}%</div>
              </div>
              <div className="rounded border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Stamina / Dist</div>
                <div className="font-mono-num font-black text-[#f0b43b]">{Math.round(stamina)}% · {(totalDistanceKm + saveState.totalDistanceKm).toFixed(1)}km</div>
              </div>
              <div className="rounded border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Respect (XP)</div>
                <div className="font-mono-num font-black text-[#a78bfa]">LVL {respectLevel} ({repXp})</div>
              </div>
              <div className="rounded border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Jobs / Places</div>
                <div className="font-mono-num font-black text-[#9cd4ff]">{missionsCompleted} / {discoveredCount}/{totalLandmarks}</div>
              </div>
            </div>
            <div className="rounded border border-white/10 bg-[#141d2c] px-2 py-1 font-mono-num text-[9px] text-white/70">
              Plate: {saveState.tuning.plateText} · GPS {gpsLat.toFixed(4)}°N, {gpsLng.toFixed(4)}°E
            </div>
            <div className="grid grid-cols-2 gap-1">
              {MUSIC_STATIONS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onChangeMusic(st.id)}
                  className={`rounded border px-1.5 py-1.5 text-[9px] font-bold ${musicTrack === st.id ? 'border-[#4ade80] bg-[#10301c] text-[#86efac]' : 'border-white/10 bg-[#141d2c] text-white/65'}`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Compact Dock */}
      <div className="grid grid-cols-6 border-t border-white/12 bg-[#0d1420] px-1 py-1.5">
        {([
          { id: 'home', label: 'Apps', icon: Smartphone },
          { id: 'jobs', label: 'Jobs', icon: Briefcase },
          { id: 'activities', label: '2.4K', icon: Compass },
          { id: 'stocks', label: 'NEPSE', icon: TrendingUp },
          { id: 'empire', label: 'Land', icon: Building2 },
          { id: 'stats', label: 'Stats', icon: User },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = app === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setApp(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded py-0.5 text-[8px] font-bold transition ${active ? 'text-[#f0b43b]' : 'text-white/50 hover:text-white'}`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
