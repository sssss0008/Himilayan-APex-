import { NEPAL_CITIES } from '../data/nepalCities';
import type { OpenWorldMissionTemplate, OpenWorldMissionType } from './openWorldMissions';

export interface StockSpec {
  symbol: string;
  name: string;
  sector: string;
  basePrice: number;
  volatility: number;
  dividendPct: number;
}

export interface PropertySpec {
  id: string;
  name: string;
  city: string;
  kind: 'Homestay' | 'Garage' | 'Helipad' | 'Cafe' | 'Resort' | 'Tea Estate' | 'Arcade' | 'Tower';
  priceCr: number;
  incomePerTick: number;
  description: string;
}

export interface PaintSwatch {
  id: string;
  name: string;
  hex: string;
  priceCr: number;
}

export interface NeonSwatch {
  id: string;
  name: string;
  hex: string;
  priceCr: number;
}

export interface OutfitSpec {
  id: string;
  name: string;
  role: string;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  priceCr: number;
}

export interface AchievementSpec {
  id: string;
  title: string;
  description: string;
  rewardCr: number;
  repReward: number;
  target: number;
  metric:
    | 'missions'
    | 'credits'
    | 'respect'
    | 'properties'
    | 'stocksOwned'
    | 'collectibles'
    | 'stunts'
    | 'photos'
    | 'outfits'
    | 'distanceKm'
    | 'activitiesClaimed'
    | 'wantedPeak';
}

export interface WorldActivityItem {
  id: string;
  index: number;
  category:
    | 'Daily Quest'
    | 'Street Event'
    | 'Photo Spot'
    | 'Radio Dispatch'
    | 'Stunt Line'
    | 'Tourist Tip'
    | 'Bounty'
    | 'Hidden Cache';
  city: string;
  title: string;
  summary: string;
  rewardCr: number;
  repReward: number;
  missionType: OpenWorldMissionType;
}

export interface TuningState {
  engine: number; // 0..5
  brakes: number; // 0..5
  turbo: number; // 0..5
  armor: number; // 0..5
  tires: number; // 0..5
  paintHex: string;
  underglowHex: string;
  plateText: string;
}

export interface OpenWorldSaveState {
  bankBalanceCr: number;
  stockHoldings: Record<string, { shares: number; avgCost: number }>;
  ownedProperties: string[];
  ownedOutfits: string[];
  activeOutfitId: string;
  tuning: TuningState;
  claimedActivities: string[];
  claimedAchievements: string[];
  collectiblesFound: number;
  stuntBonusCount: number;
  photosTaken: number;
  totalDistanceKm: number;
  wantedPeak: number;
  activeBountyIds: string[];
  pendingRentCr: number;
  lastSavedAt: number;
}

export const NEPSE_STOCKS: StockSpec[] = [
  { symbol: 'NABIL', name: 'Nabil Bank Ltd.', sector: 'Banking', basePrice: 540, volatility: 0.042, dividendPct: 1.4 },
  { symbol: 'NTC', name: 'Nepal Telecom', sector: 'Telecom', basePrice: 890, volatility: 0.031, dividendPct: 1.8 },
  { symbol: 'CHCL', name: 'Chilime Hydropower', sector: 'Energy', basePrice: 485, volatility: 0.056, dividendPct: 1.1 },
  { symbol: 'HIMAL', name: 'Himalaya Airlines Corp', sector: 'Aviation', basePrice: 320, volatility: 0.072, dividendPct: 0.6 },
  { symbol: 'EVR', name: 'Everest Summit Tours', sector: 'Tourism', basePrice: 670, volatility: 0.064, dividendPct: 1.2 },
  { symbol: 'THML', name: 'Thamel Hospitality', sector: 'Hotels', basePrice: 245, volatility: 0.058, dividendPct: 0.9 },
  { symbol: 'APEX', name: 'Apex Moto Nepal', sector: 'Automotive', basePrice: 410, volatility: 0.068, dividendPct: 1.0 },
  { symbol: 'ILAM', name: 'Ilam Tea Syndicate', sector: 'Agri', basePrice: 195, volatility: 0.039, dividendPct: 1.5 },
];

export const NEPAL_PROPERTIES: PropertySpec[] = [
  { id: 'thamel-garage', name: 'Thamel Underground Garage', city: 'Kathmandu', kind: 'Garage', priceCr: 1200, incomePerTick: 95, description: 'Safe-house bay & custom tuning workshop.' },
  { id: 'pokhara-cafe', name: 'Lakeside Chiya & Momo Lounge', city: 'Pokhara', kind: 'Cafe', priceCr: 950, incomePerTick: 80, description: 'Popular lakeside biker hangout earning steady cash.' },
  { id: 'lukla-helipad', name: 'Tenzing Ridge Helipad', city: 'Lukla', kind: 'Helipad', priceCr: 3400, incomePerTick: 240, description: 'High-altitude chopper charter hub & rescue base.' },
  { id: 'nagarkot-resort', name: 'Nagarkot Sunrise Resort', city: 'Nagarkot', kind: 'Resort', priceCr: 2800, incomePerTick: 195, description: 'Panoramic Everest view luxury suites.' },
  { id: 'chitwan-homestay', name: 'Sauraha Jungle Homestay', city: 'Chitwan', kind: 'Homestay', priceCr: 1500, incomePerTick: 115, description: 'Safari gateway lodges with jeep tours.' },
  { id: 'ilam-tea', name: 'Kanyam Emerald Tea Estate', city: 'Ilam', kind: 'Tea Estate', priceCr: 2100, incomePerTick: 150, description: 'Orthodox export tea fields in the eastern hills.' },
  { id: 'mustang-outpost', name: 'Lo Manthang Nomad Inn', city: 'Jomsom', kind: 'Homestay', priceCr: 1850, incomePerTick: 135, description: 'Desert canyon rally stop & fuel depot.' },
  { id: 'lumbini-arcade', name: 'Mayadevi Souvenir Plaza', city: 'Lumbini', kind: 'Arcade', priceCr: 1650, incomePerTick: 125, description: 'Pilgrimage market row with daily foot traffic.' },
  { id: 'namche-hub', name: 'Namche Sky Bazaar Lodge', city: 'Namche', kind: 'Resort', priceCr: 4200, incomePerTick: 310, description: 'Premier Sherpa expedition headquarters.' },
  { id: 'janakpur-tower', name: 'Mithila Trade Tower', city: 'Janakpur', kind: 'Tower', priceCr: 3100, incomePerTick: 220, description: 'Commercial Terai office & retail block.' },
  { id: 'birat-garage', name: 'Biratnagar Fleet Depot', city: 'Biratnagar', kind: 'Garage', priceCr: 1750, incomePerTick: 130, description: 'Industrial cargo & truck logistics yard.' },
  { id: 'patan-cafe', name: 'Patan Durbar Art Courtyard', city: 'Lalitpur', kind: 'Cafe', priceCr: 1350, incomePerTick: 105, description: 'Heritage Newari courtyard roastery.' },
];

export const PAINT_SWATCHES: PaintSwatch[] = [
  { id: 'crimson', name: 'Crimson Nepal', hex: '#e6392e', priceCr: 0 },
  { id: 'gold', name: 'Swayambhu Gold', hex: '#f0b43b', priceCr: 120 },
  { id: 'everest', name: 'Everest Pearl', hex: '#e2e8f0', priceCr: 100 },
  { id: 'obsidian', name: 'Midnight Obsidian', hex: '#111827', priceCr: 140 },
  { id: 'glacier', name: 'Glacier Cyan', hex: '#0ea5e9', priceCr: 160 },
  { id: 'emerald', name: 'Ilam Emerald', hex: '#10b981', priceCr: 150 },
  { id: 'cobalt', name: 'Royal Cobalt', hex: '#2563eb', priceCr: 160 },
  { id: 'sunset', name: 'Pokhara Sunset', hex: '#f97316', priceCr: 180 },
  { id: 'orchid', name: 'Rhododendron Pink', hex: '#ec4899', priceCr: 190 },
  { id: 'violet', name: 'Mustang Dusk', hex: '#8b5cf6', priceCr: 200 },
  { id: 'chrome', name: 'Liquid Chrome', hex: '#cbd5e1', priceCr: 320 },
  { id: 'army', name: 'Gurkha Olive', hex: '#4d7c0f', priceCr: 140 },
];

export const NEON_SWATCHES: NeonSwatch[] = [
  { id: 'none', name: 'Off', hex: '', priceCr: 0 },
  { id: 'cyan', name: 'Ice Cyan', hex: '#22d3ee', priceCr: 150 },
  { id: 'gold', name: 'Amber Gold', hex: '#facc15', priceCr: 150 },
  { id: 'lime', name: 'Neon Lime', hex: '#4ade80', priceCr: 150 },
  { id: 'pink', name: 'Thamel Pink', hex: '#f43f5e', priceCr: 175 },
  { id: 'violet', name: 'UV Violet', hex: '#a855f7', priceCr: 175 },
  { id: 'blue', name: 'Police Blue', hex: '#3b82f6', priceCr: 175 },
  { id: 'orange', name: 'Magma Orange', hex: '#fb923c', priceCr: 175 },
];

export const WARDROBE_OUTFITS: OutfitSpec[] = [
  { id: 'daura-classic', name: 'Daura Suruwal', role: 'Heritage', primaryHex: '#f1f5f9', secondaryHex: '#1e293b', accentHex: '#e6392e', priceCr: 0 },
  { id: 'thamel-biker', name: 'Thamel Street Biker', role: 'Rider', primaryHex: '#18181b', secondaryHex: '#27272a', accentHex: '#f0b43b', priceCr: 180 },
  { id: 'sherpa-climber', name: 'Everest Sherpa Parka', role: 'Alpine', primaryHex: '#ea580c', secondaryHex: '#0f172a', accentHex: '#fde047', priceCr: 240 },
  { id: 'sky-pilot', name: 'Himalayan Aviator', role: 'Pilot', primaryHex: '#1e3a8a', secondaryHex: '#0f172a', accentHex: '#38bdf8', priceCr: 300 },
  { id: 'royal-gurkha', name: 'Gurkha Tactical', role: 'Tactical', primaryHex: '#3f6212', secondaryHex: '#1a2e05', accentHex: '#d9f99d', priceCr: 360 },
  { id: 'neon-racer', name: 'Apex Neon Suit', role: 'Pro', primaryHex: '#0284c7', secondaryHex: '#0f172a', accentHex: '#22d3ee', priceCr: 320 },
  { id: 'festival-kurta', name: 'Dashain Festival Silk', role: 'Festive', primaryHex: '#be123c', secondaryHex: '#f59e0b', accentHex: '#fef08a', priceCr: 220 },
  { id: 'mustang-nomad', name: 'Mustang Desert Cloak', role: 'Explorer', primaryHex: '#92400e', secondaryHex: '#451a03', accentHex: '#fbbf24', priceCr: 260 },
  { id: 'night-shadow', name: 'Shadow Operative', role: 'Stealth', primaryHex: '#09090b', secondaryHex: '#18181b', accentHex: '#a855f7', priceCr: 450 },
  { id: 'everest-gold', name: 'Apex Champion Gold', role: 'Legend', primaryHex: '#eab308', secondaryHex: '#1e293b', accentHex: '#ffffff', priceCr: 900 },
];

export const ACHIEVEMENTS_CATALOG: AchievementSpec[] = [
  { id: 'first-job', title: 'First Contract', description: 'Complete 1 open-world contract', rewardCr: 200, repReward: 80, target: 1, metric: 'missions' },
  { id: 'job-pro', title: 'Kathmandu Hustler', description: 'Complete 5 contracts', rewardCr: 500, repReward: 150, target: 5, metric: 'missions' },
  { id: 'job-legend', title: 'Boss of the Valley', description: 'Complete 15 contracts', rewardCr: 1500, repReward: 400, target: 15, metric: 'missions' },
  { id: 'cash-2k', title: 'Side Hustle Cash', description: 'Hold 2,000+ CR total wealth', rewardCr: 250, repReward: 60, target: 2000, metric: 'credits' },
  { id: 'cash-10k', title: 'Durbar Millionaire', description: 'Hold 10,000+ CR total wealth', rewardCr: 1000, repReward: 250, target: 10000, metric: 'credits' },
  { id: 'cash-50k', title: 'Himalayan Tycoon', description: 'Hold 50,000+ CR total wealth', rewardCr: 5000, repReward: 800, target: 50000, metric: 'credits' },
  { id: 'rep-3', title: 'Street Known', description: 'Reach Respect Level 3', rewardCr: 300, repReward: 100, target: 3, metric: 'respect' },
  { id: 'rep-7', title: 'Valley Legend', description: 'Reach Respect Level 7', rewardCr: 850, repReward: 220, target: 7, metric: 'respect' },
  { id: 'rep-12', title: 'Apex Kingpin', description: 'Reach Respect Level 12', rewardCr: 2000, repReward: 500, target: 12, metric: 'respect' },
  { id: 'prop-1', title: 'First Keys', description: 'Buy 1 Nepal property', rewardCr: 300, repReward: 120, target: 1, metric: 'properties' },
  { id: 'prop-4', title: 'Empire Builder', description: 'Own 4 properties', rewardCr: 1200, repReward: 320, target: 4, metric: 'properties' },
  { id: 'prop-12', title: 'Nepal Monopoly', description: 'Own all 12 properties', rewardCr: 6000, repReward: 1200, target: 12, metric: 'properties' },
  { id: 'stock-1', title: 'NEPSE Trader', description: 'Own shares in 1 company', rewardCr: 200, repReward: 60, target: 1, metric: 'stocksOwned' },
  { id: 'stock-5', title: 'Market Wolf', description: 'Hold shares in 5+ companies', rewardCr: 900, repReward: 240, target: 5, metric: 'stocksOwned' },
  { id: 'col-3', title: 'Prayer Seeker', description: 'Find 3 Golden Collectibles', rewardCr: 250, repReward: 90, target: 3, metric: 'collectibles' },
  { id: 'col-15', title: 'Relic Hunter', description: 'Find 15 Golden Collectibles', rewardCr: 900, repReward: 260, target: 15, metric: 'collectibles' },
  { id: 'stunt-3', title: 'Air Time', description: 'Land 3 stunt jumps', rewardCr: 260, repReward: 100, target: 3, metric: 'stunts' },
  { id: 'stunt-12', title: 'Cliff Daredevil', description: 'Land 12 stunt jumps', rewardCr: 950, repReward: 300, target: 12, metric: 'stunts' },
  { id: 'photo-1', title: 'Snapmatic Tourist', description: 'Capture 1 in-game photo', rewardCr: 150, repReward: 50, target: 1, metric: 'photos' },
  { id: 'photo-5', title: 'NatGeo Nepal', description: 'Capture 5 in-game photos', rewardCr: 500, repReward: 150, target: 5, metric: 'photos' },
  { id: 'outfit-3', title: 'Thamel Drip', description: 'Unlock 3 outfits', rewardCr: 300, repReward: 80, target: 3, metric: 'outfits' },
  { id: 'dist-5', title: 'Highway Drifter', description: 'Travel 5 km total', rewardCr: 280, repReward: 90, target: 5, metric: 'distanceKm' },
  { id: 'act-10', title: 'Busy Explorer', description: 'Claim 10 world activities', rewardCr: 450, repReward: 180, target: 10, metric: 'activitiesClaimed' },
  { id: 'wanted-5', title: 'Most Wanted', description: 'Reach a 5-star police chase', rewardCr: 1200, repReward: 400, target: 5, metric: 'wantedPeak' },
];

const ARCHETYPES: Array<{
  type: OpenWorldMissionType;
  prefixes: string[];
  nouns: string[];
  minSpeedKmh?: number;
  minAltM?: number;
  baseReward: number;
  baseRep: number;
  baseDur: number;
}> = [
  { type: 'taxi', prefixes: ['Pathao', 'Tootle', 'VIP Ride', 'Night Fare', 'Express'], nouns: ['Airport Pickup', 'Tourist Drop', 'Hotel Transfer', 'Temple Run', 'Market Fare'], baseReward: 310, baseRep: 75, baseDur: 90 },
  { type: 'cargo', prefixes: ['Momo', 'Chiya', 'Medical', 'Expedition', 'Royal'], nouns: ['Crate Dash', 'Supply Drop', 'Relief Haul', 'Courier Run', 'Convoy Box'], baseReward: 410, baseRep: 95, baseDur: 80 },
  { type: 'radar', prefixes: ['Highway', 'Ring Road', 'Canyon', 'Bridge', 'Ridge'], nouns: ['Speed Trap', 'Radar Blitz', 'Apex Gun', 'Nitro Camera', 'Turbo Gate'], minSpeedKmh: 125, baseReward: 350, baseRep: 90, baseDur: 78 },
  { type: 'escape', prefixes: ['Police', 'Midnight', 'Bazaar', 'Siren', 'Outlaw'], nouns: ['Pursuit Evasion', 'Chase Escape', 'Roadblock Run', 'Heat Survivor', 'Star Shakeoff'], baseReward: 520, baseRep: 145, baseDur: 24 },
  { type: 'sky', prefixes: ['Everest', 'Valley', 'Cloudline', 'Thermal', 'Glacier'], nouns: ['Sky Recon', 'Heli Survey', 'Air Patrol', 'Peak Flyover', 'Radar Sweep'], minAltM: 28, baseReward: 580, baseRep: 160, baseDur: 105 },
  { type: 'stunt', prefixes: ['Cliffside', 'Terrace', 'Summit', 'Gorge', 'Hairpin'], nouns: ['Stunt Run', 'Jump Line', 'Daredevil Leap', 'Ridge Launch', 'Freefall Rush'], minSpeedKmh: 95, baseReward: 360, baseRep: 105, baseDur: 85 },
];

const CITY_NAMES = NEPAL_CITIES.map((c) => c.name);

let cachedProceduralMissions: OpenWorldMissionTemplate[] | null = null;

/** Generates 120 unique playable open-world contracts spanning Nepal's cities and 6 core archetypes. */
export function getProceduralMissions(): OpenWorldMissionTemplate[] {
  if (cachedProceduralMissions) return cachedProceduralMissions;
  const list: OpenWorldMissionTemplate[] = [];
  for (let i = 0; i < 120; i++) {
    const arch = ARCHETYPES[i % ARCHETYPES.length];
    const pfx = arch.prefixes[Math.floor(i / 6) % arch.prefixes.length];
    const noun = arch.nouns[Math.floor(i / 11) % arch.nouns.length];
    const city = CITY_NAMES[(i * 7 + 3) % CITY_NAMES.length];
    const tier = 1 + (i % 5);
    list.push({
      id: `proc-${arch.type}-${i + 1}`,
      type: arch.type,
      title: `${city} ${pfx} ${noun}`,
      subtitle:
        arch.type === 'sky'
          ? `Fly above ${(arch.minAltM ?? 28) + tier * 4}m through the beacon`
          : arch.type === 'radar'
          ? `Blast past the speed trap above ${(arch.minSpeedKmh ?? 125) + tier * 6} km/h`
          : arch.type === 'stunt'
          ? `Hit the ridge beacon above ${(arch.minSpeedKmh ?? 95) + tier * 5} km/h`
          : arch.type === 'escape'
          ? `Survive the pursuit chase for ${arch.baseDur + tier * 2}s`
          : `Reach the ${city} sector beacon before time expires`,
      rewardCr: arch.baseReward + tier * 65 + (i % 4) * 20,
      repReward: arch.baseRep + tier * 20,
      durationSec: arch.baseDur + (arch.type === 'escape' ? tier * 2 : 0),
      minSpeedKmh: arch.minSpeedKmh ? arch.minSpeedKmh + tier * 5 : undefined,
      minAltM: arch.minAltM ? arch.minAltM + tier * 4 : undefined,
    });
  }
  cachedProceduralMissions = list;
  return list;
}

const ACTIVITY_CATEGORIES: WorldActivityItem['category'][] = [
  'Daily Quest',
  'Street Event',
  'Photo Spot',
  'Radio Dispatch',
  'Stunt Line',
  'Tourist Tip',
  'Bounty',
  'Hidden Cache',
];

const ACTIVITY_VERBS = [
  'Intercept', 'Escort', 'Photograph', 'Inspect', 'Deliver', 'Beat', 'Explore', 'Scout', 'Rescue', 'Collect',
  'Track', 'Outrun', 'Broadcast', 'Flag', 'Repair', 'Guard', 'Chart', 'Clear', 'Rally', 'Survey',
];

const ACTIVITY_TARGETS = [
  'Prayer Flag Ridge', 'Riverbank Suspension Bridge', 'Chiya Stall Corner', 'Old Durbar Gate',
  'Airport Taxiway', 'Pine Forest Switchback', 'Monsoon Drain Turn', 'Stupa Overlook',
  'Yak Grazing Meadow', 'Night Market Alley', 'Terrace Farm Bend', 'Bus Park Exit',
  'Hydro Dam Crest', 'Helipad Apron', 'Watchtower Spur', 'Sherpa Tea House',
  'Stone Spout Square', 'Ropeway Valley', 'Border Highway Post', 'Canyon Hairpin',
  'Bazaar Fountain', 'Suspension Walk', 'Bamboo Grove Trail', 'Glacier Viewpoint',
  'Temple Bell Courtyard', 'Cloud Forest Arch', 'Red Soil Hairpin', 'Gurkha Memorial',
];

const ACTIVITY_MODIFIERS = [
  'Dawn Shift', 'Golden Hour', 'Monsoon Mist', 'Midnight Pulse', 'Rush Hour', 'Festival Day',
  'High Wind', 'Silent Run', 'Express Tier', 'Hardcore', 'VIP Guest', 'Local Legend',
  'Double Pay', 'Time Attack', 'Scenic Route', 'Off-Road', 'Turbo Only', 'Solo Mode',
];

let cachedActivities: WorldActivityItem[] | null = null;

/** Deterministic catalog of 2,400 distinct open-world activities, bounties, photo spots, dispatches & daily quests. */
export function getWorldActivitiesCatalog(): WorldActivityItem[] {
  if (cachedActivities) return cachedActivities;
  const out: WorldActivityItem[] = [];
  for (let i = 0; i < 2400; i++) {
    const category = ACTIVITY_CATEGORIES[i % ACTIVITY_CATEGORIES.length];
    const city = CITY_NAMES[(i * 5 + 1) % CITY_NAMES.length];
    const verb = ACTIVITY_VERBS[(i * 3) % ACTIVITY_VERBS.length];
    const target = ACTIVITY_TARGETS[(i * 7 + Math.floor(i / 28)) % ACTIVITY_TARGETS.length];
    const mod = ACTIVITY_MODIFIERS[(i * 11 + Math.floor(i / 17)) % ACTIVITY_MODIFIERS.length];
    const tier = 1 + (i % 5);
    const missionType: OpenWorldMissionType =
      category === 'Bounty'
        ? 'escape'
        : category === 'Stunt Line'
        ? 'stunt'
        : category === 'Photo Spot'
        ? 'sky'
        : category === 'Radio Dispatch'
        ? 'radar'
        : category === 'Hidden Cache'
        ? 'cargo'
        : 'taxi';
    out.push({
      id: `act-${i + 1}`,
      index: i + 1,
      category,
      city,
      title: `${verb} ${target} (${mod})`,
      summary: `${category} #${i + 1} · ${city} sector · Tier ${tier} objective with live beacon option.`,
      rewardCr: 90 + tier * 45 + (i % 6) * 15,
      repReward: 25 + tier * 15,
      missionType,
    });
  }
  cachedActivities = out;
  return out;
}

const SAVE_KEY = 'himalaya-apex-openworld-v1';

export const DEFAULT_OPENWORLD_SAVE: OpenWorldSaveState = {
  bankBalanceCr: 1500,
  stockHoldings: {},
  ownedProperties: [],
  ownedOutfits: ['daura-classic'],
  activeOutfitId: 'daura-classic',
  tuning: {
    engine: 0,
    brakes: 0,
    turbo: 0,
    armor: 0,
    tires: 0,
    paintHex: '#e6392e',
    underglowHex: '',
    plateText: 'BA 01 CHA 8848',
  },
  claimedActivities: [],
  claimedAchievements: [],
  collectiblesFound: 0,
  stuntBonusCount: 0,
  photosTaken: 0,
  totalDistanceKm: 0,
  wantedPeak: 0,
  activeBountyIds: [],
  pendingRentCr: 0,
  lastSavedAt: Date.now(),
};

export function loadOpenWorldSave(): OpenWorldSaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_OPENWORLD_SAVE };
    const parsed = JSON.parse(raw) as Partial<OpenWorldSaveState>;
    return {
      ...DEFAULT_OPENWORLD_SAVE,
      ...parsed,
      tuning: { ...DEFAULT_OPENWORLD_SAVE.tuning, ...(parsed.tuning ?? {}) },
      stockHoldings: parsed.stockHoldings ?? {},
      ownedProperties: parsed.ownedProperties ?? [],
      ownedOutfits: parsed.ownedOutfits ?? ['daura-classic'],
      claimedActivities: parsed.claimedActivities ?? [],
      claimedAchievements: parsed.claimedAchievements ?? [],
      activeBountyIds: parsed.activeBountyIds ?? [],
    };
  } catch {
    return { ...DEFAULT_OPENWORLD_SAVE };
  }
}

export function saveOpenWorldSave(state: OpenWorldSaveState) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, lastSavedAt: Date.now() }));
  } catch {
    // ignore quota errors
  }
}

export function getUpgradeCost(level: number): number {
  return 220 + level * 260;
}
