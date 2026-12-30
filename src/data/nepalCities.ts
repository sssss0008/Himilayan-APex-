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

export interface RaceStage {
  id: string;
  name: string;
  originId: string;
  destinationId: string;
  biome: TerrainBiome;
  laps: number;
  approxDistanceKm: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  highway: string;
}

export interface BikeSpec {
  id: 'himalaya-adv' | 'everest-rr' | 'mustang-scrambler';
  name: string;
  badge: string;
  primaryColor: string;
  accentColor: string;
  frameColor: string;
  topSpeedKmh: number;
  acceleration: number;
  handling: number;
  nitroCapacity: number;
  style: 'adv' | 'sport' | 'scrambler';
}

export interface RouteMetrics {
  distanceMeters: number;
  durationMillis: number;
  originId: string;
  destinationId: string;
}

export interface StageRecord {
  bestTimeSec: number;
  bestPosition: number;
  wins: number;
  plays: number;
}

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
    primaryColor: '#d93829', // Nepali crimson
    accentColor: '#f5b700', // Brass gold
    frameColor: '#262d38',
    topSpeedKmh: 222,
    acceleration: 0.96,
    handling: 1.08,
    nitroCapacity: 100,
    style: 'adv',
  },
  {
    id: 'everest-rr',
    name: 'Everest RR-X',
    badge: 'APEX SPORT',
    primaryColor: '#0284c7', // Glacier blue
    accentColor: '#f8fafc', // Snow white
    frameColor: '#1e293b',
    topSpeedKmh: 248,
    acceleration: 1.08,
    handling: 0.96,
    nitroCapacity: 112,
    style: 'sport',
  },
  {
    id: 'mustang-scrambler',
    name: 'Mustang 500',
    badge: 'SCRAMBLER',
    primaryColor: '#d97706', // Ochre saffron
    accentColor: '#18181b',
    frameColor: '#3f3f46',
    topSpeedKmh: 214,
    acceleration: 1.12,
    handling: 1.18,
    nitroCapacity: 94,
    style: 'scrambler',
  },
];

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
  routeMetrics?: RouteMetrics | null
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
    laps: 2,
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
