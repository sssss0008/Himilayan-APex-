export type TerrainBiome = 'terai' | 'hills' | 'himalaya';

export interface NepalCity {
  id: string;
  name: string;
  nepaliName: string;
  province: string;
  biome: TerrainBiome;
  lat: number;
  lng: number;
  defaultElevationM: number;
  highwayTag: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  accentColor: string;
}

export interface LiveCityWeather {
  cityId: string;
  temperatureC: number;
  apparentTempC: number;
  humidityPct: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windGustsKmh: number;
  precipitationMm: number;
  cloudCoverPct: number;
  weatherCode: number;
  conditionLabel: string;
  conditionGroup: 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';
  isDay: boolean;
  elevationM: number;
  updatedAt: string;
}

export type RaceMode = 'sprint' | 'circuit';

export interface RaceStage {
  id: string;
  name: string;
  originId: string;
  destinationId: string;
  biome: TerrainBiome;
  laps: number;
  mode?: RaceMode;
  approxDistanceKm: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  highway: string;
}

export type DecalStyle = 'heritage' | 'dakar' | 'minimal' | 'chevron';
export type PaintFinish = 'gloss' | 'matte';
export type VisorTint = 'smoke' | 'clear' | 'gold' | 'glacier';
export type ExhaustStyle = 'stock' | 'rally' | 'dual';
export type HelmetStyle = 'full' | 'adv' | 'open';
export type RiderPresetId =
  | 'pokhara-boy'
  | 'sherpa'
  | 'mustang-nomad'
  | 'ktm-pro'
  | 'gorkha'
  | 'lumbini';
export type WeatherOverride = 'live' | 'dawn' | 'golden' | 'monsoon' | 'night' | 'snow';
export type MedalTier = 'gold' | 'silver' | 'bronze' | 'none';

export interface RiderPreset {
  id: RiderPresetId;
  name: string;
  region: string;
  skinColor: string;
  browColor: string;
  hasStubble: boolean;
  suitColor: string;
  gloveColor: string;
  scarfColor: string;
  helmetStyle: HelmetStyle;
  helmetColor: string;
  visorTint: VisorTint;
  accentColor: string;
}

export interface BikeLivery {
  primaryColor: string;
  accentColor: string;
  frameColor: string;
  rimColor: string;
  decalStyle: DecalStyle;
  finish: PaintFinish;
  visorTint: VisorTint;
  riderSuitColor?: string;
  riderPreset?: RiderPresetId;
  helmetStyle?: HelmetStyle;
  helmetColor?: string;
  gloveColor?: string;
  scarfColor?: string;
  numberPlate?: string;
  exhaustStyle?: ExhaustStyle;
  panniers?: boolean;
  suspensionStiffness?: number; // 0.7..1.3
  finalDrive?: number; // 0.85..1.15 (lower = accel, higher = top speed)
}

export interface BikeUpgrades {
  engine: number; // 0..3
  handling: number; // 0..3
  nitro: number; // 0..3
}

export type VehicleClass = 'bike' | 'car' | 'suv' | 'truck' | 'bus' | 'plane' | 'heli' | 'jet';

export interface CoinMission {
  level: number;
  title: string;
  targetCoins: number;
  rewardCr: number;
}

export interface BikeSpec {
  id:
    | 'himalaya-adv'
    | 'everest-rr'
    | 'mustang-scrambler'
    | 'annapurna-classic'
    | 'khumbu-enduro'
    | 'trishuli-gt'
    | 'apex-gt-car'
    | 'pokhara-rally-car'
    | 'mustang-4x4-suv'
    | 'dakar-turbo-truck'
    | 'pokhara-coach-bus'
    | 'sajha-ev-bus'
    | 'yeti-twin-otter'
    | 'phewa-seaplane'
    | 'everest-rescue-heli'
    | 'annapurna-mi17-heli'
    | 'himalaya-viper-jet'
    | 'kathmandu-safa-tempo'
    | 'pokhara-auto-rickshaw'
    | 'himalaya-mtb-cycle';
  name: string;
  badge: string;
  primaryColor: string;
  accentColor: string;
  frameColor: string;
  topSpeedKmh: number;
  acceleration: number;
  handling: number;
  nitroCapacity: number;
  style:
    | 'adv'
    | 'sport'
    | 'scrambler'
    | 'cruiser'
    | 'enduro'
    | 'tourer'
    | 'supercar'
    | 'rallycar'
    | 'suv'
    | 'truck'
    | 'bus'
    | 'plane'
    | 'heli'
    | 'jet'
    | 'tempo'
    | 'rickshaw'
    | 'cycle';
  vehicleClass?: VehicleClass;
}

export interface GhostSample {
  t: number;
  s: number;
  lane: number;
  lean: number;
  airY: number;
}

export interface RouteLatLng {
  lat: number;
  lng: number;
}

export interface RouteElevationPoint {
  distKm: number;
  elevationM: number;
}

export interface RouteMetrics {
  distanceMeters: number;
  durationMillis: number;
  originId: string;
  destinationId: string;
  path?: RouteLatLng[];
  elevationProfile?: RouteElevationPoint[];
}

export interface StageRecord {
  bestTimeSec: number;
  bestPosition: number;
  wins: number;
  plays: number;
  medal?: MedalTier;
  ghost?: GhostSample[];
}

export interface TourEvent {
  id: string;
  index: number;
  division: 'Terai Plains' | 'Mid-Hills' | 'High Himalaya';
  stage: RaceStage;
  goldTimeSec: number;
  silverTimeSec: number;
  bronzeTimeSec: number;
  rewardCr: number;
}

export interface DailyChallenge {
  dateKey: string;
  title: string;
  stage: RaceStage;
  lockedBikeId: BikeSpec['id'];
  weatherOverride: Exclude<WeatherOverride, 'live'>;
  targetTimeSec: number;
  bonusCredits: number;
  rulesLabel: string;
}

export interface PlayerGarageState {
  credits: number;
  liveries: Record<string, BikeLivery>;
  upgrades: Record<string, BikeUpgrades>;
  completedDailyKey?: string;
}

export const DEFAULT_LIVERIES: Record<string, BikeLivery> = {
  'himalaya-adv': {
    primaryColor: '#a92d22',
    accentColor: '#d49428',
    frameColor: '#252930',
    rimColor: '#9fa6b2',
    decalStyle: 'heritage',
    finish: 'matte',
    visorTint: 'smoke',
    riderSuitColor: '#1f2329',
    numberPlate: '07',
    exhaustStyle: 'rally',
    panniers: true,
    suspensionStiffness: 1.0,
    finalDrive: 1.0,
  },
  'everest-rr': {
    primaryColor: '#1f4f73',
    accentColor: '#e2e5ea',
    frameColor: '#1e2228',
    rimColor: '#cbd0d8',
    decalStyle: 'chevron',
    finish: 'gloss',
    visorTint: 'glacier',
    riderSuitColor: '#1a2029',
    numberPlate: '24',
    exhaustStyle: 'dual',
    panniers: false,
    suspensionStiffness: 1.15,
    finalDrive: 1.06,
  },
  'mustang-scrambler': {
    primaryColor: '#b06d24',
    accentColor: '#202226',
    frameColor: '#363940',
    rimColor: '#a68750',
    decalStyle: 'dakar',
    finish: 'matte',
    visorTint: 'gold',
    riderSuitColor: '#2e261f',
    numberPlate: '55',
    exhaustStyle: 'rally',
    panniers: false,
    suspensionStiffness: 0.92,
    finalDrive: 0.96,
  },
  'annapurna-classic': {
    primaryColor: '#35503b',
    accentColor: '#c9973e',
    frameColor: '#222426',
    rimColor: '#c5cbd3',
    decalStyle: 'minimal',
    finish: 'gloss',
    visorTint: 'clear',
    riderSuitColor: '#3c2a1e',
    numberPlate: '35',
    exhaustStyle: 'stock',
    panniers: true,
    suspensionStiffness: 0.88,
    finalDrive: 0.94,
  },
  'khumbu-enduro': {
    primaryColor: '#8f442e',
    accentColor: '#d8dbe0',
    frameColor: '#292d34',
    rimColor: '#2b2e33',
    decalStyle: 'dakar',
    finish: 'matte',
    visorTint: 'gold',
    riderSuitColor: '#232830',
    numberPlate: '18',
    exhaustStyle: 'rally',
    panniers: false,
    suspensionStiffness: 0.82,
    finalDrive: 0.9,
  },
  'trishuli-gt': {
    primaryColor: '#374151',
    accentColor: '#b93126',
    frameColor: '#1b1d22',
    rimColor: '#b4bac4',
    decalStyle: 'heritage',
    finish: 'gloss',
    visorTint: 'smoke',
    riderSuitColor: '#1b1d22',
    numberPlate: '90',
    exhaustStyle: 'dual',
    panniers: true,
    suspensionStiffness: 1.08,
    finalDrive: 1.08,
  },
  'apex-gt-car': {
    primaryColor: '#c9261e',
    accentColor: '#f0b43b',
    frameColor: '#14171d',
    rimColor: '#d0d5dd',
    decalStyle: 'heritage',
    finish: 'gloss',
    visorTint: 'smoke',
    numberPlate: '01',
    exhaustStyle: 'dual',
    panniers: false,
    suspensionStiffness: 1.2,
    finalDrive: 1.1,
  },
  'pokhara-rally-car': {
    primaryColor: '#1c5385',
    accentColor: '#eab308',
    frameColor: '#1c2026',
    rimColor: '#e5e7eb',
    decalStyle: 'chevron',
    finish: 'gloss',
    visorTint: 'glacier',
    numberPlate: '42',
    exhaustStyle: 'rally',
    panniers: false,
    suspensionStiffness: 1.05,
    finalDrive: 0.98,
  },
  'mustang-4x4-suv': {
    primaryColor: '#485942',
    accentColor: '#c99334',
    frameColor: '#1f2329',
    rimColor: '#2d3138',
    decalStyle: 'dakar',
    finish: 'matte',
    visorTint: 'smoke',
    numberPlate: '77',
    exhaustStyle: 'rally',
    panniers: true,
    suspensionStiffness: 0.88,
    finalDrive: 0.95,
  },
  'dakar-turbo-truck': {
    primaryColor: '#d97706',
    accentColor: '#181c22',
    frameColor: '#1c1f24',
    rimColor: '#4b5563',
    decalStyle: 'dakar',
    finish: 'matte',
    visorTint: 'gold',
    numberPlate: '501',
    exhaustStyle: 'dual',
    panniers: false,
    suspensionStiffness: 0.84,
    finalDrive: 0.94,
  },
  'pokhara-coach-bus': {
    primaryColor: '#e8ebef',
    accentColor: '#b92d22',
    frameColor: '#1d222b',
    rimColor: '#adb6c4',
    decalStyle: 'heritage',
    finish: 'gloss',
    visorTint: 'smoke',
    numberPlate: '108',
    exhaustStyle: 'stock',
    panniers: true,
    suspensionStiffness: 0.82,
    finalDrive: 0.95,
  },
  'yeti-twin-otter': {
    primaryColor: '#eef2f6',
    accentColor: '#c9261e',
    frameColor: '#1a2738',
    rimColor: '#c7cfd9',
    decalStyle: 'chevron',
    finish: 'gloss',
    visorTint: 'glacier',
    numberPlate: '9NA',
    exhaustStyle: 'dual',
    panniers: false,
    suspensionStiffness: 1.0,
    finalDrive: 1.08,
  },
  'everest-rescue-heli': {
    primaryColor: '#c9261e',
    accentColor: '#f3f5f8',
    frameColor: '#1f2630',
    rimColor: '#b9c2ce',
    decalStyle: 'heritage',
    finish: 'gloss',
    visorTint: 'smoke',
    numberPlate: '9N-H1',
    exhaustStyle: 'dual',
    panniers: false,
    suspensionStiffness: 1.0,
    finalDrive: 1.0,
  },
  'annapurna-mi17-heli': {
    primaryColor: '#3b4e38',
    accentColor: '#d49e2a',
    frameColor: '#1c211c',
    rimColor: '#768273',
    decalStyle: 'dakar',
    finish: 'matte',
    visorTint: 'gold',
    numberPlate: 'NP-17',
    exhaustStyle: 'dual',
    panniers: true,
    suspensionStiffness: 0.9,
    finalDrive: 0.98,
  },
  'himalaya-viper-jet': {
    primaryColor: '#4e5866',
    accentColor: '#e6392e',
    frameColor: '#181e28',
    rimColor: '#b8c3d1',
    decalStyle: 'chevron',
    finish: 'matte',
    visorTint: 'gold',
    numberPlate: 'AF-01',
    exhaustStyle: 'dual',
    panniers: false,
    suspensionStiffness: 1.2,
    finalDrive: 1.15,
  },
  'sajha-ev-bus': {
    primaryColor: '#1f7a4c',
    accentColor: '#f5f7f8',
    frameColor: '#1b2621',
    rimColor: '#cbd5e1',
    decalStyle: 'heritage',
    finish: 'gloss',
    visorTint: 'glacier',
    numberPlate: 'EV-01',
    exhaustStyle: 'stock',
    panniers: false,
    suspensionStiffness: 0.9,
    finalDrive: 1.0,
  },
  'phewa-seaplane': {
    primaryColor: '#1b5e96',
    accentColor: '#f0b43b',
    frameColor: '#182430',
    rimColor: '#d0d7e2',
    decalStyle: 'dakar',
    finish: 'gloss',
    visorTint: 'glacier',
    numberPlate: '9N-HY',
    exhaustStyle: 'dual',
    panniers: false,
    suspensionStiffness: 0.95,
    finalDrive: 1.06,
  },
  'kathmandu-safa-tempo': {
    primaryColor: '#1d6fa5',
    accentColor: '#f3f5f8',
    frameColor: '#1e2730',
    rimColor: '#c4cbd4',
    decalStyle: 'heritage',
    finish: 'gloss',
    visorTint: 'clear',
    numberPlate: 'BA 1 HA',
    exhaustStyle: 'stock',
    panniers: false,
    suspensionStiffness: 0.85,
    finalDrive: 0.92,
  },
  'pokhara-auto-rickshaw': {
    primaryColor: '#196f3d',
    accentColor: '#f1c40f',
    frameColor: '#1b221e',
    rimColor: '#cfd6de',
    decalStyle: 'heritage',
    finish: 'gloss',
    visorTint: 'clear',
    numberPlate: 'GA 1 HA',
    exhaustStyle: 'stock',
    panniers: false,
    suspensionStiffness: 0.84,
    finalDrive: 0.94,
  },
  'himalaya-mtb-cycle': {
    primaryColor: '#d93829',
    accentColor: '#f0b43b',
    frameColor: '#22262e',
    rimColor: '#b9c0ca',
    decalStyle: 'minimal',
    finish: 'matte',
    visorTint: 'clear',
    numberPlate: 'MTB',
    exhaustStyle: 'stock',
    panniers: false,
    suspensionStiffness: 0.78,
    finalDrive: 0.85,
  },
};

export const PAINT_SWATCHES = [
  { name: 'Vermilion Rally', hex: '#a92d22' },
  { name: 'Slate Graphite', hex: '#374151' },
  { name: 'Mustang Ochre', hex: '#b06d24' },
  { name: 'Alpine Steel', hex: '#1f4f73' },
  { name: 'Obsidian Matte', hex: '#1b1d22' },
  { name: 'Chalk Pearl', hex: '#d8dbe0' },
  { name: 'Pine Olive', hex: '#35503b' },
  { name: 'Terracotta', hex: '#8f442e' },
];

export const ACCENT_SWATCHES = [
  { name: 'Weathered Brass', hex: '#d49428' },
  { name: 'Raw Aluminum', hex: '#d1d5db' },
  { name: 'Charcoal', hex: '#1f2329' },
  { name: 'Signal Amber', hex: '#d97706' },
  { name: 'Crimson Stripe', hex: '#b93126' },
  { name: 'Ice Slate', hex: '#7eb2c9' },
];

export const RIM_SWATCHES = [
  { name: 'Brushed Alloy', hex: '#b4bac4' },
  { name: 'Gunmetal', hex: '#4b525c' },
  { name: 'Satin Bronze', hex: '#9e7d46' },
  { name: 'Matte Black', hex: '#1c1f24' },
];

export const RIDER_SUIT_SWATCHES = [
  { name: 'Graphite Cordura', hex: '#1f2329' },
  { name: 'Saddle Leather', hex: '#4a3222' },
  { name: 'Olive Field', hex: '#334232' },
  { name: 'Rally Red', hex: '#7a251d' },
  { name: 'Alpine Slate', hex: '#283d4f' },
  { name: 'Sandstone', hex: '#7a6852' },
];

export const FRAME_SWATCHES = [
  { name: 'Stealth Steel', hex: '#252930' },
  { name: 'Raw Titanium', hex: '#7b828e' },
  { name: 'Rally Crimson', hex: '#8f241c' },
  { name: 'Bronze Alloy', hex: '#8c6936' },
  { name: 'Alpine Blue', hex: '#234a6e' },
  { name: 'Matte Graphite', hex: '#3b3f47' },
];

export const GLOVE_SWATCHES = [
  { name: 'Carbon Black', hex: '#1a1d22' },
  { name: 'Oxblood Leather', hex: '#6e231c' },
  { name: 'Tan Touring', hex: '#8c6239' },
  { name: 'Alpine Blue', hex: '#285278' },
  { name: 'Hi-Vis Amber', hex: '#c98a1c' },
  { name: 'Olive Cordura', hex: '#394f3a' },
];

export const SCARF_SWATCHES = [
  { name: 'Dhaka Crimson', hex: '#9e2620' },
  { name: 'Khata White', hex: '#e5e0d5' },
  { name: 'Saffron Gold', hex: '#c98f24' },
  { name: 'Glacier Blue', hex: '#3b6d8c' },
  { name: 'Pine Green', hex: '#30543b' },
  { name: 'Charcoal Wool', hex: '#2b2f36' },
];

export const RIDER_PRESETS: RiderPreset[] = [
  {
    id: 'pokhara-boy',
    name: 'Pokhara Street',
    region: 'Lakeside · Kaski',
    skinColor: '#c9936d',
    browColor: '#231a15',
    hasStubble: false,
    suitColor: '#20364a',
    gloveColor: '#c98a1c',
    scarfColor: '#9e2620',
    helmetStyle: 'open',
    helmetColor: '#d8dbe0',
    visorTint: 'clear',
    accentColor: '#d49428',
  },
  {
    id: 'sherpa',
    name: 'Khumbu Sherpa',
    region: 'Namche · Solukhumbu',
    skinColor: '#bf8560',
    browColor: '#1d1612',
    hasStubble: true,
    suitColor: '#7a251d',
    gloveColor: '#1a1d22',
    scarfColor: '#e5e0d5',
    helmetStyle: 'adv',
    helmetColor: '#a92d22',
    visorTint: 'glacier',
    accentColor: '#d49428',
  },
  {
    id: 'mustang-nomad',
    name: 'Mustang Nomad',
    region: 'Jomsom · Upper Mustang',
    skinColor: '#b57b56',
    browColor: '#211914',
    hasStubble: true,
    suitColor: '#6b533b',
    gloveColor: '#8c6239',
    scarfColor: '#c98f24',
    helmetStyle: 'adv',
    helmetColor: '#b06d24',
    visorTint: 'gold',
    accentColor: '#1f2329',
  },
  {
    id: 'ktm-pro',
    name: 'Kathmandu Pro',
    region: 'Ring Rd · Bagmati',
    skinColor: '#cc9874',
    browColor: '#1a1512',
    hasStubble: false,
    suitColor: '#1f2329',
    gloveColor: '#6e231c',
    scarfColor: '#9e2620',
    helmetStyle: 'full',
    helmetColor: '#1b1d22',
    visorTint: 'smoke',
    accentColor: '#b93126',
  },
  {
    id: 'gorkha',
    name: 'Gorkha Trail',
    region: 'Manaslu · Gandaki',
    skinColor: '#b8815d',
    browColor: '#1f1813',
    hasStubble: true,
    suitColor: '#334232',
    gloveColor: '#394f3a',
    scarfColor: '#30543b',
    helmetStyle: 'open',
    helmetColor: '#35503b',
    visorTint: 'clear',
    accentColor: '#d49428',
  },
  {
    id: 'lumbini',
    name: 'Lumbini Tourer',
    region: 'Rupandehi · Terai',
    skinColor: '#b67d57',
    browColor: '#1c1511',
    hasStubble: false,
    suitColor: '#d4c9b8',
    gloveColor: '#8c6239',
    scarfColor: '#c98f24',
    helmetStyle: 'open',
    helmetColor: '#c98f24',
    visorTint: 'clear',
    accentColor: '#7a251d',
  },
];

export const RIDER_PRESET_BY_ID: Record<RiderPresetId, RiderPreset> = Object.fromEntries(
  RIDER_PRESETS.map((r) => [r.id, r])
) as Record<RiderPresetId, RiderPreset>;


export const NEPAL_CITIES: NepalCity[] = [
  // Mid-Hills & Valleys
  {
    id: 'kathmandu',
    name: 'Kathmandu',
    nepaliName: 'काठमाडौं',
    province: 'Bagmati',
    biome: 'hills',
    lat: 27.7172,
    lng: 85.324,
    defaultElevationM: 1400,
    highwayTag: 'H02 / Ring Rd',
    difficulty: 2,
    accentColor: '#e11d48',
  },
  {
    id: 'pokhara',
    name: 'Pokhara',
    nepaliName: 'पोखरा',
    province: 'Gandaki',
    biome: 'hills',
    lat: 28.2096,
    lng: 83.9856,
    defaultElevationM: 822,
    highwayTag: 'Prithvi Hwy',
    difficulty: 2,
    accentColor: '#0ea5e9',
  },
  {
    id: 'lalitpur',
    name: 'Lalitpur',
    nepaliName: 'ललितपुर',
    province: 'Bagmati',
    biome: 'hills',
    lat: 27.6644,
    lng: 85.3188,
    defaultElevationM: 1350,
    highwayTag: 'Araniko Link',
    difficulty: 2,
    accentColor: '#f59e0b',
  },
  {
    id: 'bhaktapur',
    name: 'Bhaktapur',
    nepaliName: 'भक्तपुर',
    province: 'Bagmati',
    biome: 'hills',
    lat: 27.671,
    lng: 85.4298,
    defaultElevationM: 1401,
    highwayTag: 'Araniko Hwy',
    difficulty: 2,
    accentColor: '#d97706',
  },
  {
    id: 'dhulikhel',
    name: 'Dhulikhel',
    nepaliName: 'धुलिखेल',
    province: 'Bagmati',
    biome: 'hills',
    lat: 27.6221,
    lng: 85.5428,
    defaultElevationM: 1550,
    highwayTag: 'BP Hwy',
    difficulty: 3,
    accentColor: '#ea580c',
  },
  {
    id: 'nagarkot',
    name: 'Nagarkot',
    nepaliName: 'नगरकोट',
    province: 'Bagmati',
    biome: 'hills',
    lat: 27.7174,
    lng: 85.5244,
    defaultElevationM: 2175,
    highwayTag: 'Ridge Switchbacks',
    difficulty: 4,
    accentColor: '#f97316',
  },
  {
    id: 'bandipur',
    name: 'Bandipur',
    nepaliName: 'बन्दीपुर',
    province: 'Gandaki',
    biome: 'hills',
    lat: 27.9383,
    lng: 84.4055,
    defaultElevationM: 1030,
    highwayTag: 'Dumre Spur',
    difficulty: 3,
    accentColor: '#eab308',
  },
  {
    id: 'tansen',
    name: 'Tansen',
    nepaliName: 'तानसेन',
    province: 'Lumbini',
    biome: 'hills',
    lat: 27.8673,
    lng: 83.5467,
    defaultElevationM: 1372,
    highwayTag: 'Siddhartha Hwy',
    difficulty: 3,
    accentColor: '#dc2626',
  },
  {
    id: 'ilam',
    name: 'Ilam',
    nepaliName: 'इलाम',
    province: 'Koshi',
    biome: 'hills',
    lat: 26.9094,
    lng: 87.9282,
    defaultElevationM: 1208,
    highwayTag: 'Mechi Hwy',
    difficulty: 3,
    accentColor: '#16a34a',
  },
  {
    id: 'dhankuta',
    name: 'Dhankuta',
    nepaliName: 'धनकुटा',
    province: 'Koshi',
    biome: 'hills',
    lat: 26.9833,
    lng: 87.3458,
    defaultElevationM: 1150,
    highwayTag: 'Koshi Hwy',
    difficulty: 3,
    accentColor: '#22c55e',
  },
  {
    id: 'birendranagar',
    name: 'Birendranagar',
    nepaliName: 'वीरेन्द्रनगर',
    province: 'Karnali',
    biome: 'hills',
    lat: 28.5994,
    lng: 81.6339,
    defaultElevationM: 720,
    highwayTag: 'Ratna Hwy',
    difficulty: 3,
    accentColor: '#a855f7',
  },

  // High Himalaya Passes
  {
    id: 'jomsom',
    name: 'Jomsom',
    nepaliName: 'जोमसोम',
    province: 'Gandaki',
    biome: 'himalaya',
    lat: 28.784,
    lng: 83.723,
    defaultElevationM: 2743,
    highwayTag: 'Kali Gandaki Corridor',
    difficulty: 5,
    accentColor: '#38bdf8',
  },
  {
    id: 'manang',
    name: 'Manang',
    nepaliName: 'मनाङ',
    province: 'Gandaki',
    biome: 'himalaya',
    lat: 28.6667,
    lng: 84.0167,
    defaultElevationM: 3519,
    highwayTag: 'Marsyangdi Pass',
    difficulty: 5,
    accentColor: '#22d3ee',
  },
  {
    id: 'lukla',
    name: 'Lukla',
    nepaliName: 'लुक्ला',
    province: 'Koshi',
    biome: 'himalaya',
    lat: 27.6869,
    lng: 86.7295,
    defaultElevationM: 2860,
    highwayTag: 'Khumbu Trail',
    difficulty: 5,
    accentColor: '#67e8f9',
  },
  {
    id: 'namche',
    name: 'Namche Bazaar',
    nepaliName: 'नाम्चे बजार',
    province: 'Koshi',
    biome: 'himalaya',
    lat: 27.8069,
    lng: 86.714,
    defaultElevationM: 3440,
    highwayTag: 'Everest Skyway',
    difficulty: 5,
    accentColor: '#7dd3fc',
  },
  {
    id: 'jumla',
    name: 'Jumla',
    nepaliName: 'जुम्ला',
    province: 'Karnali',
    biome: 'himalaya',
    lat: 29.2753,
    lng: 82.1833,
    defaultElevationM: 2514,
    highwayTag: 'Karnali Hwy',
    difficulty: 4,
    accentColor: '#818cf8',
  },
  {
    id: 'salleri',
    name: 'Salleri',
    nepaliName: 'सल्लेरी',
    province: 'Koshi',
    biome: 'himalaya',
    lat: 27.5083,
    lng: 86.5886,
    defaultElevationM: 2390,
    highwayTag: 'Sagarmatha Hwy',
    difficulty: 4,
    accentColor: '#60a5fa',
  },

  // Terai Plains & Heritage Corridors
  {
    id: 'chitwan',
    name: 'Bharatpur',
    nepaliName: 'भरतपुर',
    province: 'Bagmati',
    biome: 'terai',
    lat: 27.6833,
    lng: 84.4333,
    defaultElevationM: 208,
    highwayTag: 'East-West Hwy',
    difficulty: 1,
    accentColor: '#10b981',
  },
  {
    id: 'lumbini',
    name: 'Lumbini',
    nepaliName: 'लुम्बिनी',
    province: 'Lumbini',
    biome: 'terai',
    lat: 27.4698,
    lng: 83.2757,
    defaultElevationM: 150,
    highwayTag: 'Lumbini Circuit',
    difficulty: 1,
    accentColor: '#f59e0b',
  },
  {
    id: 'butwal',
    name: 'Butwal',
    nepaliName: 'बुटवल',
    province: 'Lumbini',
    biome: 'terai',
    lat: 27.7006,
    lng: 83.4483,
    defaultElevationM: 152,
    highwayTag: 'Mahendra Hwy',
    difficulty: 1,
    accentColor: '#f97316',
  },
  {
    id: 'biratnagar',
    name: 'Biratnagar',
    nepaliName: 'विराटनगर',
    province: 'Koshi',
    biome: 'terai',
    lat: 26.4525,
    lng: 87.2718,
    defaultElevationM: 80,
    highwayTag: 'Koshi Plains',
    difficulty: 1,
    accentColor: '#14b8a6',
  },
  {
    id: 'janakpur',
    name: 'Janakpur',
    nepaliName: 'जनकपुर',
    province: 'Madhesh',
    biome: 'terai',
    lat: 26.7288,
    lng: 85.9263,
    defaultElevationM: 74,
    highwayTag: 'Mithila Corridor',
    difficulty: 1,
    accentColor: '#fbbf24',
  },
  {
    id: 'birgunj',
    name: 'Birgunj',
    nepaliName: 'वीरगन्ज',
    province: 'Madhesh',
    biome: 'terai',
    lat: 27.0104,
    lng: 84.8774,
    defaultElevationM: 91,
    highwayTag: 'Tribhuvan Hwy',
    difficulty: 1,
    accentColor: '#34d399',
  },
  {
    id: 'dhangadhi',
    name: 'Dhangadhi',
    nepaliName: 'धनगढी',
    province: 'Sudurpashchim',
    biome: 'terai',
    lat: 28.6852,
    lng: 80.5881,
    defaultElevationM: 170,
    highwayTag: 'Far-West Straight',
    difficulty: 2,
    accentColor: '#fb923c',
  },
];

export const CITY_BY_ID: Record<string, NepalCity> = Object.fromEntries(
  NEPAL_CITIES.map((city) => [city.id, city])
);

export const CURATED_STAGES: RaceStage[] = [
  {
    id: 'ktm-pkr',
    name: 'Prithvi Valley Sprint',
    originId: 'kathmandu',
    destinationId: 'pokhara',
    biome: 'hills',
    laps: 2,
    approxDistanceKm: 204,
    difficulty: 2,
    highway: 'Prithvi Hwy (H04)',
  },
  {
    id: 'pkr-jom',
    name: 'Mustang Sky Corridor',
    originId: 'pokhara',
    destinationId: 'jomsom',
    biome: 'himalaya',
    laps: 2,
    approxDistanceKm: 158,
    difficulty: 5,
    highway: 'Kali Gandaki Hwy',
  },
  {
    id: 'ktm-nag',
    name: 'Nagarkot Dawn Ridge',
    originId: 'bhaktapur',
    destinationId: 'nagarkot',
    biome: 'hills',
    laps: 2,
    approxDistanceKm: 21,
    difficulty: 4,
    highway: 'Ridge Switchbacks',
  },
  {
    id: 'btw-lum',
    name: 'Lumbini Sunset Straight',
    originId: 'butwal',
    destinationId: 'lumbini',
    biome: 'terai',
    laps: 2,
    approxDistanceKm: 42,
    difficulty: 1,
    highway: 'Mahendra Hwy (H01)',
  },
  {
    id: 'brt-ilm',
    name: 'Ilam Tea Garden Climb',
    originId: 'biratnagar',
    destinationId: 'ilam',
    biome: 'hills',
    laps: 2,
    approxDistanceKm: 145,
    difficulty: 3,
    highway: 'Mechi Hwy',
  },
  {
    id: 'luk-nam',
    name: 'Everest Alpine Rush',
    originId: 'lukla',
    destinationId: 'namche',
    biome: 'himalaya',
    laps: 2,
    approxDistanceKm: 18,
    difficulty: 5,
    highway: 'Khumbu Skyway',
  },
  {
    id: 'cht-ban',
    name: 'Trishuli River Run',
    originId: 'chitwan',
    destinationId: 'bandipur',
    biome: 'hills',
    laps: 2,
    approxDistanceKm: 78,
    difficulty: 3,
    highway: 'Mugling Link',
  },
  {
    id: 'brn-jum',
    name: 'Karnali Canyon Rally',
    originId: 'birendranagar',
    destinationId: 'jumla',
    biome: 'himalaya',
    laps: 2,
    approxDistanceKm: 232,
    difficulty: 4,
    highway: 'Karnali Hwy',
  },
];

export const BIKE_FLEET: BikeSpec[] = [
  {
    id: 'himalaya-adv',
    name: 'Himalaya 650',
    badge: 'ADV RALLY',
    primaryColor: '#a92d22',
    accentColor: '#d49428',
    frameColor: '#252930',
    topSpeedKmh: 224,
    acceleration: 0.96,
    handling: 1.08,
    nitroCapacity: 100,
    style: 'adv',
  },
  {
    id: 'everest-rr',
    name: 'Everest RR-X',
    badge: 'APEX SPORT',
    primaryColor: '#1f4f73',
    accentColor: '#e2e5ea',
    frameColor: '#1e2228',
    topSpeedKmh: 252,
    acceleration: 1.08,
    handling: 0.98,
    nitroCapacity: 112,
    style: 'sport',
  },
  {
    id: 'mustang-scrambler',
    name: 'Mustang 500',
    badge: 'SCRAMBLER',
    primaryColor: '#b06d24',
    accentColor: '#202226',
    frameColor: '#363940',
    topSpeedKmh: 216,
    acceleration: 1.12,
    handling: 1.18,
    nitroCapacity: 94,
    style: 'scrambler',
  },
  {
    id: 'annapurna-classic',
    name: 'Annapurna 350',
    badge: 'CLASSIC',
    primaryColor: '#35503b',
    accentColor: '#c9973e',
    frameColor: '#222426',
    topSpeedKmh: 204,
    acceleration: 0.91,
    handling: 1.12,
    nitroCapacity: 105,
    style: 'cruiser',
  },
  {
    id: 'khumbu-enduro',
    name: 'Khumbu 250',
    badge: 'ENDURO DIRT',
    primaryColor: '#8f442e',
    accentColor: '#d8dbe0',
    frameColor: '#292d34',
    topSpeedKmh: 208,
    acceleration: 1.2,
    handling: 1.28,
    nitroCapacity: 90,
    style: 'enduro',
  },
  {
    id: 'trishuli-gt',
    name: 'Trishuli 900',
    badge: 'GRAND TOURER',
    primaryColor: '#374151',
    accentColor: '#b93126',
    frameColor: '#1b1d22',
    topSpeedKmh: 244,
    acceleration: 1.03,
    handling: 1.02,
    nitroCapacity: 122,
    style: 'tourer',
    vehicleClass: 'bike',
  },
  {
    id: 'apex-gt-car',
    name: 'Apex GT-R V10',
    badge: 'SUPERCAR',
    primaryColor: '#c9261e',
    accentColor: '#f0b43b',
    frameColor: '#14171d',
    topSpeedKmh: 308,
    acceleration: 1.24,
    handling: 1.14,
    nitroCapacity: 132,
    style: 'supercar',
    vehicleClass: 'car',
  },
  {
    id: 'pokhara-rally-car',
    name: 'Pokhara WRC',
    badge: 'RALLY COUPE',
    primaryColor: '#1c5385',
    accentColor: '#eab308',
    frameColor: '#1c2026',
    topSpeedKmh: 268,
    acceleration: 1.18,
    handling: 1.24,
    nitroCapacity: 118,
    style: 'rallycar',
    vehicleClass: 'car',
  },
  {
    id: 'mustang-4x4-suv',
    name: 'Mustang 4×4',
    badge: 'EXPEDITION SUV',
    primaryColor: '#485942',
    accentColor: '#c99334',
    frameColor: '#1f2329',
    topSpeedKmh: 238,
    acceleration: 1.05,
    handling: 1.06,
    nitroCapacity: 128,
    style: 'suv',
    vehicleClass: 'suv',
  },
  {
    id: 'dakar-turbo-truck',
    name: 'Dakar Titan',
    badge: 'RACE TRUCK',
    primaryColor: '#d97706',
    accentColor: '#181c22',
    frameColor: '#1c1f24',
    topSpeedKmh: 222,
    acceleration: 0.94,
    handling: 0.92,
    nitroCapacity: 150,
    style: 'truck',
    vehicleClass: 'truck',
  },
  {
    id: 'pokhara-coach-bus',
    name: 'Pokhara Coach',
    badge: 'TOURIST BUS',
    primaryColor: '#e8ebef',
    accentColor: '#b92d22',
    frameColor: '#1d222b',
    topSpeedKmh: 196,
    acceleration: 0.88,
    handling: 0.86,
    nitroCapacity: 145,
    style: 'bus',
    vehicleClass: 'bus',
  },
  {
    id: 'yeti-twin-otter',
    name: 'Twin Otter',
    badge: 'STOL AIRCRAFT',
    primaryColor: '#eef2f6',
    accentColor: '#c9261e',
    frameColor: '#1a2738',
    topSpeedKmh: 342,
    acceleration: 1.28,
    handling: 1.12,
    nitroCapacity: 160,
    style: 'plane',
    vehicleClass: 'plane',
  },
  {
    id: 'everest-rescue-heli',
    name: 'Rescue H125',
    badge: 'ALPINE HELI',
    primaryColor: '#c9261e',
    accentColor: '#f3f5f8',
    frameColor: '#1f2630',
    topSpeedKmh: 288,
    acceleration: 1.32,
    handling: 1.36,
    nitroCapacity: 155,
    style: 'heli',
    vehicleClass: 'heli',
  },
  {
    id: 'annapurna-mi17-heli',
    name: 'Mi-17 Heavy',
    badge: 'ARMY CHOPPER',
    primaryColor: '#3b4e38',
    accentColor: '#d49e2a',
    frameColor: '#1c211c',
    topSpeedKmh: 256,
    acceleration: 1.14,
    handling: 1.18,
    nitroCapacity: 175,
    style: 'heli',
    vehicleClass: 'heli',
  },
  {
    id: 'himalaya-viper-jet',
    name: 'Viper F-16',
    badge: 'FIGHTER JET',
    primaryColor: '#4e5866',
    accentColor: '#e6392e',
    frameColor: '#181e28',
    topSpeedKmh: 460,
    acceleration: 1.65,
    handling: 1.4,
    nitroCapacity: 200,
    style: 'jet',
    vehicleClass: 'jet',
  },
  {
    id: 'sajha-ev-bus',
    name: 'Sajha EV',
    badge: 'ELECTRIC BUS',
    primaryColor: '#1f7a4c',
    accentColor: '#f5f7f8',
    frameColor: '#1b2621',
    topSpeedKmh: 188,
    acceleration: 1.16,
    handling: 0.94,
    nitroCapacity: 165,
    style: 'bus',
    vehicleClass: 'bus',
  },
  {
    id: 'phewa-seaplane',
    name: 'Phewa Hydro',
    badge: 'SEAPLANE',
    primaryColor: '#1b5e96',
    accentColor: '#f0b43b',
    frameColor: '#182430',
    topSpeedKmh: 312,
    acceleration: 1.24,
    handling: 1.18,
    nitroCapacity: 165,
    style: 'plane',
    vehicleClass: 'plane',
  },
  {
    id: 'kathmandu-safa-tempo',
    name: 'Safa Tempo',
    badge: 'EV TEMPO',
    primaryColor: '#1d6fa5',
    accentColor: '#f3f5f8',
    frameColor: '#1e2730',
    topSpeedKmh: 96,
    acceleration: 0.95,
    handling: 1.22,
    nitroCapacity: 110,
    style: 'tempo',
    vehicleClass: 'car',
  },
  {
    id: 'pokhara-auto-rickshaw',
    name: 'Nepal Auto',
    badge: 'RICKSHAW',
    primaryColor: '#196f3d',
    accentColor: '#f1c40f',
    frameColor: '#1b221e',
    topSpeedKmh: 108,
    acceleration: 1.02,
    handling: 1.26,
    nitroCapacity: 105,
    style: 'rickshaw',
    vehicleClass: 'car',
  },
  {
    id: 'himalaya-mtb-cycle',
    name: 'Himalaya MTB',
    badge: 'CYCLE',
    primaryColor: '#d93829',
    accentColor: '#f0b43b',
    frameColor: '#22262e',
    topSpeedKmh: 72,
    acceleration: 0.88,
    handling: 1.38,
    nitroCapacity: 95,
    style: 'cycle',
    vehicleClass: 'bike',
  },
];

export const COIN_MISSIONS: CoinMission[] = [
  { level: 1, title: 'Rookie Collector', targetCoins: 20, rewardCr: 300 },
  { level: 2, title: 'Ring Rd Runner', targetCoins: 55, rewardCr: 500 },
  { level: 3, title: 'Prithvi Gold Rush', targetCoins: 100, rewardCr: 750 },
  { level: 4, title: 'Mustang Prospector', targetCoins: 160, rewardCr: 1000 },
  { level: 5, title: 'Annapurna Hunter', targetCoins: 240, rewardCr: 1400 },
  { level: 6, title: 'Sherpa Treasurer', targetCoins: 350, rewardCr: 1800 },
  { level: 7, title: 'Everest Mogul', targetCoins: 500, rewardCr: 2400 },
  { level: 8, title: 'Himalaya Legend', targetCoins: 700, rewardCr: 3200 },
  { level: 9, title: 'Apex Billionaire', targetCoins: 950, rewardCr: 4500 },
  { level: 10, title: 'Nepal Grandmaster', targetCoins: 1300, rewardCr: 6500 },
];

export const WEATHER_OVERRIDE_OPTIONS: Array<{ id: WeatherOverride; label: string }> = [
  { id: 'live', label: 'Live' },
  { id: 'dawn', label: 'Dawn' },
  { id: 'golden', label: 'Golden Hr' },
  { id: 'monsoon', label: 'Monsoon' },
  { id: 'night', label: 'Night' },
  { id: 'snow', label: 'Snow Pass' },
];

// 24-city progressive Nepal Tour Championship grouped across all 3 geographical belts
export const TOUR_CHAMPIONSHIP: TourEvent[] = (() => {
  const orderedCityIds = [
    // Terai Plains (7 cities -> 4 rounds using all 7 + link)
    ['biratnagar', 'janakpur', 'Terai Plains'],
    ['janakpur', 'birgunj', 'Terai Plains'],
    ['birgunj', 'chitwan', 'Terai Plains'],
    ['chitwan', 'butwal', 'Terai Plains'],
    ['butwal', 'lumbini', 'Terai Plains'],
    ['lumbini', 'dhangadhi', 'Terai Plains'],
    // Mid-Hills (11 cities)
    ['dhangadhi', 'birendranagar', 'Mid-Hills'],
    ['birendranagar', 'tansen', 'Mid-Hills'],
    ['tansen', 'pokhara', 'Mid-Hills'],
    ['pokhara', 'bandipur', 'Mid-Hills'],
    ['bandipur', 'kathmandu', 'Mid-Hills'],
    ['kathmandu', 'lalitpur', 'Mid-Hills'],
    ['lalitpur', 'bhaktapur', 'Mid-Hills'],
    ['bhaktapur', 'dhulikhel', 'Mid-Hills'],
    ['dhulikhel', 'nagarkot', 'Mid-Hills'],
    ['nagarkot', 'dhankuta', 'Mid-Hills'],
    ['dhankuta', 'ilam', 'Mid-Hills'],
    // High Himalaya (6 cities)
    ['ilam', 'salleri', 'High Himalaya'],
    ['salleri', 'lukla', 'High Himalaya'],
    ['lukla', 'namche', 'High Himalaya'],
    ['namche', 'manang', 'High Himalaya'],
    ['manang', 'jomsom', 'High Himalaya'],
    ['jomsom', 'jumla', 'High Himalaya'],
  ] as const;

  return orderedCityIds.map(([origId, destId, division], idx) => {
    const orig = CITY_BY_ID[origId];
    const dest = CITY_BY_ID[destId];
    const stage = buildStageFromCities(orig, dest, null, idx % 2 === 0 ? 'sprint' : 'circuit');
    stage.id = `tour-${String(idx + 1).padStart(2, '0')}-${origId}-${destId}`;
    const baseSec = stage.mode === 'sprint' ? 28 + stage.difficulty * 3.5 : 54 + stage.difficulty * 5;
    return {
      id: stage.id,
      index: idx + 1,
      division,
      stage,
      goldTimeSec: Math.round(baseSec),
      silverTimeSec: Math.round(baseSec * 1.18),
      bronzeTimeSec: Math.round(baseSec * 1.38),
      rewardCr: 180 + stage.difficulty * 45 + (division === 'High Himalaya' ? 120 : 0),
    };
  });
})();

export function getDailyChallenge(date = new Date()): DailyChallenge {
  const dateKey = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate()
  ).padStart(2, '0')}`;
  let seed = 0;
  for (let i = 0; i < dateKey.length; i++) {
    seed = (seed * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const stagePool = CURATED_STAGES;
  const baseStage = stagePool[seed % stagePool.length];
  const bikePool: BikeSpec['id'][] = [
    'annapurna-classic',
    'khumbu-enduro',
    'mustang-scrambler',
    'himalaya-adv',
    'trishuli-gt',
    'everest-rr',
  ];
  const weatherPool: Exclude<WeatherOverride, 'live'>[] = [
    'monsoon',
    'night',
    'golden',
    'snow',
    'dawn',
  ];
  const lockedBikeId = bikePool[(seed >>> 3) % bikePool.length];
  const weatherOverride = weatherPool[(seed >>> 6) % weatherPool.length];
  const mode: RaceMode = seed % 2 === 0 ? 'sprint' : 'circuit';
  const stage: RaceStage = {
    ...baseStage,
    id: `daily-${dateKey}`,
    mode,
    laps: mode === 'sprint' ? 1 : 2,
  };
  const bikeSpec = BIKE_FLEET.find((b) => b.id === lockedBikeId) ?? BIKE_FLEET[0];
  const targetTimeSec = mode === 'sprint' ? 32 : 58;
  return {
    dateKey,
    title: `${baseStage.name} Daily`,
    stage,
    lockedBikeId,
    weatherOverride,
    targetTimeSec,
    bonusCredits: 450,
    rulesLabel: `Locked: ${bikeSpec.name} · ${weatherOverride.toUpperCase()} · ${mode.toUpperCase()}`,
  };
}

export function mapWmoWeatherCode(code: number): {
  label: string;
  group: LiveCityWeather['conditionGroup'];
} {
  if (code === 0) return { label: 'Clear Sky', group: 'clear' };
  if (code === 1 || code === 2) return { label: 'Partly Cloudy', group: 'clear' };
  if (code === 3) return { label: 'Overcast', group: 'cloudy' };
  if (code === 45 || code === 48) return { label: 'Mountain Fog', group: 'fog' };
  if (code >= 51 && code <= 57) return { label: 'Light Drizzle', group: 'rain' };
  if (code >= 61 && code <= 67) return { label: 'Rain Showers', group: 'rain' };
  if (code >= 71 && code <= 77) return { label: 'Snowfall', group: 'snow' };
  if (code >= 80 && code <= 82) return { label: 'Heavy Rain', group: 'rain' };
  if (code >= 85 && code <= 86) return { label: 'Snow Showers', group: 'snow' };
  if (code >= 95) return { label: 'Thunderstorm', group: 'storm' };
  return { label: 'Alpine Haze', group: 'cloudy' };
}

export function buildStageFromCities(
  origin: NepalCity,
  destination: NepalCity,
  routeMetrics?: RouteMetrics | null,
  mode: RaceMode = 'circuit'
): RaceStage {
  const distKm = routeMetrics
    ? Math.max(8, Math.round(routeMetrics.distanceMeters / 1000))
    : Math.max(
        10,
        Math.round(
          haversineKm(origin.lat, origin.lng, destination.lat, destination.lng) * 1.45
        )
      );
  const highestElev = Math.max(origin.defaultElevationM, destination.defaultElevationM);
  const biome: TerrainBiome =
    origin.biome === 'himalaya' || destination.biome === 'himalaya' || highestElev >= 2200
      ? 'himalaya'
      : origin.biome === 'terai' && destination.biome === 'terai'
      ? 'terai'
      : 'hills';
  const diff = Math.min(
    5,
    Math.max(1, Math.round((origin.difficulty + destination.difficulty) / 2))
  ) as 1 | 2 | 3 | 4 | 5;
  return {
    id: `custom-${origin.id}-${destination.id}`,
    name: `${origin.name} → ${destination.name}`,
    originId: origin.id,
    destinationId: destination.id,
    biome,
    mode,
    laps: mode === 'sprint' ? 1 : 2,
    approxDistanceKm: distKm,
    difficulty: diff,
    highway: `${origin.highwayTag} Link`,
  };
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
