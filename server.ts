import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  NEPAL_CITIES,
  mapWmoWeatherCode,
  type LiveCityWeather,
} from './src/data/nepalCities.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

// Shared server-side Gemini client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta audio client for Gemini 3.8 Flash Lite TTS (native Nepali & English voices)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface LiveWeatherCache {
  fetchedAt: number;
  cities: Record<string, LiveCityWeather>;
  source: string;
}

let weatherCache: LiveWeatherCache | null = null;
const WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;

async function fetchOpenMeteoBatch(): Promise<Record<string, LiveCityWeather>> {
  const lats = NEPAL_CITIES.map((c) => c.lat.toFixed(4)).join(',');
  const lngs = NEPAL_CITIES.map((c) => c.lng.toFixed(4)).join(',');
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lngs}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&timezone=Asia%2FKathmandu`;

  const response = await fetch(url, {
    headers: { 'User-Agent': 'HimalayaApex-NepalRally/1.0' },
  });
  if (!response.ok) {
    throw new Error(`Live weather feed error: ${response.status} ${response.statusText}`);
  }

  const payload = await response.json();
  const entries = Array.isArray(payload) ? payload : [payload];
  const result: Record<string, LiveCityWeather> = {};

  NEPAL_CITIES.forEach((city, idx) => {
    const entry = entries[idx];
    const current = entry?.current;
    if (!current) return;
    const code = Number(current.weather_code ?? 0);
    const mapped = mapWmoWeatherCode(code);
    result[city.id] = {
      cityId: city.id,
      temperatureC: Number(current.temperature_2m ?? 18),
      apparentTempC: Number(current.apparent_temperature ?? current.temperature_2m ?? 18),
      humidityPct: Math.round(Number(current.relative_humidity_2m ?? 50)),
      windSpeedKmh: Number(current.wind_speed_10m ?? 6),
      windDirectionDeg: Math.round(Number(current.wind_direction_10m ?? 0)),
      windGustsKmh: Number(current.wind_gusts_10m ?? current.wind_speed_10m ?? 8),
      precipitationMm: Number(current.precipitation ?? 0),
      cloudCoverPct: Math.round(Number(current.cloud_cover ?? 15)),
      weatherCode: code,
      conditionLabel: mapped.label,
      conditionGroup: mapped.group,
      isDay: Number(current.is_day ?? 1) === 1,
      elevationM:
        typeof entry.elevation === 'number' && Number.isFinite(entry.elevation)
          ? Math.round(entry.elevation)
          : city.defaultElevationM,
      updatedAt: String(current.time ?? new Date().toISOString()),
    };
  });

  return result;
}

app.get('/api/nepal-live', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';
  if (
    !forceRefresh &&
    weatherCache &&
    Date.now() - weatherCache.fetchedAt < WEATHER_CACHE_TTL_MS
  ) {
    res.json({
      source: weatherCache.source,
      fetchedAt: new Date(weatherCache.fetchedAt).toISOString(),
      cities: weatherCache.cities,
    });
    return;
  }

  try {
    const cities = await fetchOpenMeteoBatch();
    weatherCache = {
      fetchedAt: Date.now(),
      cities,
      source: 'Open-Meteo Live Meteorological Feed',
    };
    res.json({
      source: weatherCache.source,
      fetchedAt: new Date(weatherCache.fetchedAt).toISOString(),
      cities,
    });
  } catch (err) {
    console.error('Failed to fetch live Nepal telemetry:', err);
    if (weatherCache) {
      res.json({
        source: `${weatherCache.source} (cached)`,
        fetchedAt: new Date(weatherCache.fetchedAt).toISOString(),
        cities: weatherCache.cities,
      });
      return;
    }
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach live Nepal weather service.',
    });
  }
});

// Sample real elevation profile along a route (uses Open-Meteo free elevation API so demo Maps quota is preserved)
app.post('/api/route-elevation', async (req, res) => {
  const { points } = req.body ?? {};
  if (!Array.isArray(points) || points.length < 2) {
    res.status(400).json({ error: 'Provide at least 2 route points.' });
    return;
  }

  // Downsample up to 18 evenly spaced samples
  const maxSamples = 18;
  const sampled: Array<{ lat: number; lng: number }> = [];
  if (points.length <= maxSamples) {
    points.forEach((p) => sampled.push({ lat: Number(p.lat), lng: Number(p.lng) }));
  } else {
    for (let i = 0; i < maxSamples; i++) {
      const idx = Math.round((i / (maxSamples - 1)) * (points.length - 1));
      const p = points[idx];
      sampled.push({ lat: Number(p.lat), lng: Number(p.lng) });
    }
  }

  try {
    const lats = sampled.map((p) => p.lat.toFixed(4)).join(',');
    const lngs = sampled.map((p) => p.lng.toFixed(4)).join(',');
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`;
    const response = await fetch(url, {
      headers: { 'User-Agent': 'HimalayaApex-NepalRally/1.0' },
    });
    if (!response.ok) {
      throw new Error(`Elevation feed error: ${response.status}`);
    }
    const data = await response.json();
    const elevations: number[] = Array.isArray(data?.elevation) ? data.elevation : [];

    let cumulativeKm = 0;
    const profile = sampled.map((p, idx) => {
      if (idx > 0) {
        const prev = sampled[idx - 1];
        const dLat = ((p.lat - prev.lat) * Math.PI) / 180;
        const dLng = ((p.lng - prev.lng) * Math.PI) / 180;
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos((prev.lat * Math.PI) / 180) *
            Math.cos((p.lat * Math.PI) / 180) *
            Math.sin(dLng / 2) ** 2;
        cumulativeKm += 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      }
      return {
        distKm: Number(cumulativeKm.toFixed(1)),
        elevationM: Math.round(Number(elevations[idx] ?? 0)),
      };
    });

    res.json({ profile });
  } catch (err) {
    console.error('Elevation profile error:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to fetch elevation profile.',
    });
  }
});

// Cached server-side satellite imagery, real DEM elevation & OSM proxies for photorealistic 3D Nepal terrain draping & live minimap
const satTileCache = new Map<string, { buf: Buffer; contentType: string; ts: number }>();
const MAX_SAT_CACHE = 640;

async function proxyArcGisTile(
  res: express.Response,
  cachePrefix: string,
  urlBuilder: (z: number, x: number, y: number) => string,
  zRaw: string,
  xRaw: string,
  yRaw: string
) {
  const z = Number(zRaw);
  const x = Number(xRaw);
  const y = Number(yRaw);
  if (
    !Number.isInteger(z) ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    z < 5 ||
    z > 17 ||
    x < 0 ||
    y < 0
  ) {
    res.status(400).send('Invalid tile coordinates');
    return;
  }
  const key = `${cachePrefix}:${z}/${x}/${y}`;
  const hit = satTileCache.get(key);
  if (hit && Date.now() - hit.ts < 6 * 60 * 60 * 1000) {
    res.setHeader('Content-Type', hit.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(hit.buf);
    return;
  }

  try {
    const url = urlBuilder(z, x, y);
    const response = await fetch(url, {
      headers: { 'User-Agent': 'HimalayaApex-NepalRally/1.0' },
    });
    if (!response.ok) {
      res.status(response.status).send('Upstream tile error');
      return;
    }
    const contentType = response.headers.get('content-type') || 'image/jpeg';
    const arrBuf = await response.arrayBuffer();
    const buf = Buffer.from(arrBuf);
    if (satTileCache.size >= MAX_SAT_CACHE) {
      const oldestKey = satTileCache.keys().next().value;
      if (oldestKey) satTileCache.delete(oldestKey);
    }
    satTileCache.set(key, { buf, contentType, ts: Date.now() });
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  } catch (err) {
    console.error(`Tile proxy error (${cachePrefix}):`, err);
    res.status(502).send('Tile unavailable');
  }
}

app.get('/api/sat-tile/:z/:x/:y', (req, res) => {
  void proxyArcGisTile(
    res,
    'img',
    (z, x, y) =>
      `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
    req.params.z,
    req.params.x,
    req.params.y
  );
});

app.get('/api/sat-road/:z/:x/:y', (req, res) => {
  void proxyArcGisTile(
    res,
    'road',
    (z, x, y) =>
      `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/${z}/${y}/${x}`,
    req.params.z,
    req.params.x,
    req.params.y
  );
});

app.get('/api/sat-label/:z/:x/:y', (req, res) => {
  void proxyArcGisTile(
    res,
    'lbl',
    (z, x, y) =>
      `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${z}/${y}/${x}`,
    req.params.z,
    req.params.x,
    req.params.y
  );
});

app.get('/api/dem-tile/:z/:x/:y', (req, res) => {
  void proxyArcGisTile(
    res,
    'dem',
    (z, x, y) =>
      `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
    req.params.z,
    req.params.x,
    req.params.y
  );
});

app.get('/api/osm-tile/:z/:x/:y', (req, res) => {
  void proxyArcGisTile(
    res,
    'osm',
    (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    req.params.z,
    req.params.x,
    req.params.y
  );
});

// Cached live OpenStreetMap Overpass proxy returning REAL Nepal building footprints,
// named shops/temples/hotels/cafes, and forest/park zones for authentic 3D world placement
interface OsmWorldPayload {
  centerLat: number;
  centerLng: number;
  buildings: Array<{
    pts: Array<[number, number]>;
    height: number;
    kind: string;
    name?: string;
  }>;
  places: Array<{
    lat: number;
    lng: number;
    name: string;
    kind: string;
  }>;
  forests: Array<{
    pts: Array<[number, number]>;
  }>;
}

const osmWorldCache = new Map<string, { data: OsmWorldPayload; ts: number }>();

app.get('/api/osm-world', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const radius = Math.min(900, Math.max(250, Number(req.query.radius || 580)));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 25 || lat > 31 || lng < 79 || lng > 89) {
    res.status(400).json({ error: 'Invalid Nepal lat/lng' });
    return;
  }
  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}:${Math.round(radius)}`;
  const hit = osmWorldCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < 24 * 60 * 60 * 1000) {
    res.json(hit.data);
    return;
  }

  const query = `[out:json][timeout:12];
    way(around:${radius},${lat.toFixed(5)},${lng.toFixed(5)})["building"];out geom 110;
    way(around:${Math.round(radius * 1.3)},${lat.toFixed(5)},${lng.toFixed(5)})["natural"="wood"];out geom 15;
    way(around:${Math.round(radius * 1.3)},${lat.toFixed(5)},${lng.toFixed(5)})["landuse"="forest"];out geom 15;
    way(around:${Math.round(radius * 1.3)},${lat.toFixed(5)},${lng.toFixed(5)})["leisure"="park"];out geom 12;
    (
      node(around:${Math.round(radius * 1.05)},${lat.toFixed(5)},${lng.toFixed(5)})["name"]["amenity"];
      node(around:${Math.round(radius * 1.05)},${lat.toFixed(5)},${lng.toFixed(5)})["name"]["shop"];
      node(around:${Math.round(radius * 1.05)},${lat.toFixed(5)},${lng.toFixed(5)})["name"]["tourism"];
    );out 28;`;

  try {
    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': 'HimalayaApex-NepalRally/1.0',
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!response.ok) {
      res.status(502).json({ error: `Overpass HTTP ${response.status}` });
      return;
    }
    const json = (await response.json()) as {
      elements?: Array<{
        type: string;
        lat?: number;
        lon?: number;
        tags?: Record<string, string>;
        geometry?: Array<{ lat: number; lon: number }>;
      }>;
    };
    const elements = json.elements ?? [];
    const buildings: OsmWorldPayload['buildings'] = [];
    const places: OsmWorldPayload['places'] = [];
    const forests: OsmWorldPayload['forests'] = [];
    const seenNames = new Set<string>();

    for (const el of elements) {
      const tags = el.tags ?? {};
      if (el.type === 'way' && el.geometry && el.geometry.length >= 4 && tags.building && buildings.length < 130) {
        const levels = Number(tags['building:levels'] || 0);
        const hTag = Number(String(tags.height || '').replace(/[^0-9.]/g, ''));
        const height =
          Number.isFinite(hTag) && hTag >= 3
            ? Math.min(34, hTag)
            : Number.isFinite(levels) && levels >= 1
            ? Math.min(32, levels * 3.35)
            : 6.5 + (buildings.length % 4) * 3.1;
        buildings.push({
          pts: el.geometry.slice(0, 12).map((p) => [p.lat, p.lon]),
          height,
          kind: tags.building || 'yes',
          name: tags.name,
        });
      } else if (
        el.type === 'way' &&
        el.geometry &&
        el.geometry.length >= 4 &&
        (tags.natural === 'wood' || tags.landuse === 'forest' || tags.leisure === 'park') &&
        forests.length < 30
      ) {
        forests.push({ pts: el.geometry.slice(0, 16).map((p) => [p.lat, p.lon]) });
      } else if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number' && tags.name && places.length < 28) {
        const cleanName = tags.name.trim();
        if (cleanName.length >= 2 && cleanName.length <= 36 && !seenNames.has(cleanName.toLowerCase())) {
          seenNames.add(cleanName.toLowerCase());
          places.push({
            lat: el.lat,
            lng: el.lon,
            name: cleanName,
            kind: tags.amenity || tags.shop || tags.tourism || 'place',
          });
        }
      }
    }

    const payload: OsmWorldPayload = { centerLat: lat, centerLng: lng, buildings, places, forests };
    if (osmWorldCache.size > 60) {
      const oldest = osmWorldCache.keys().next().value;
      if (oldest) osmWorldCache.delete(oldest);
    }
    osmWorldCache.set(cacheKey, { data: payload, ts: Date.now() });
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.json(payload);
  } catch (err) {
    console.error('OSM Overpass fetch error:', err);
    res.status(502).json({ error: 'Overpass unavailable' });
  }
});

// Optional live city intel powered by Gemini API with Google Maps Grounding
const cityIntelCache: Record<string, { fetchedAt: number; payload: unknown }> = {};

app.post('/api/city-intel', async (req, res) => {
  const { cityId } = req.body ?? {};
  const city = NEPAL_CITIES.find((c) => c.id === String(cityId ?? ''));
  if (!city) {
    res.status(400).json({ error: 'Unknown cityId.' });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'Live Maps Grounding is not configured on this server.',
    });
    return;
  }

  const cached = cityIntelCache[city.id];
  if (cached && Date.now() - cached.fetchedAt < 30 * 60 * 1000) {
    res.json(cached.payload);
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input:
        `Give a concise motorcycle rider briefing (3 short bullet points, under 110 words total) for riding around ${city.name}, Nepal (${city.province} Province). Mention 2 notable real landmarks or scenic viewpoints riders pass and 1 highway/terrain tip.`,
      tools: [
        {
          type: 'google_maps',
          latitude: city.lat,
          longitude: city.lng,
        },
      ],
      store: false,
    });

    const placesMap: Record<
      string,
      { name?: string; url: string; reviewSnippets?: unknown[] }
    > = {};

    for (const step of interaction.steps ?? []) {
      if (step.type === 'google_maps_result') {
        for (const resultItem of step.result ?? []) {
          for (const place of resultItem.places ?? []) {
            if (place.url) {
              placesMap[place.url] = {
                name: place.name,
                url: place.url,
                reviewSnippets: place.review_snippets,
              };
            }
          }
        }
      } else if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (
                ann.type === 'place_citation' &&
                ann.url &&
                !placesMap[ann.url]
              ) {
                placesMap[ann.url] = {
                  name: ann.name,
                  url: ann.url,
                  reviewSnippets: ann.review_snippets,
                };
              } else if (
                ann.type === 'url_citation' &&
                ann.url &&
                !placesMap[ann.url]
              ) {
                placesMap[ann.url] = {
                  name: ann.title,
                  url: ann.url,
                };
              }
            }
          }
        }
      }
    }

    const payload = {
      cityId: city.id,
      summary: interaction.output_text?.trim() || '',
      places: Object.values(placesMap).slice(0, 6),
    };
    cityIntelCache[city.id] = { fetchedAt: Date.now(), payload };
    res.json(payload);
  } catch (err) {
    console.error('City intel grounding error:', err);
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Failed to retrieve live Google Maps intel.',
    });
  }
});

// Cached Native Nepali & English Voice Commentary powered by Gemini 3.8 Flash Lite TTS
const ttsCache = new Map<string, Buffer>();
const TTS_CACHE_MAX = 80;

app.post('/api/tts', async (req, res) => {
  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const lang = req.body?.lang === 'ne-NP' ? 'ne-NP' : 'en-US';
  if (!rawText || rawText.length > 260) {
    res.status(400).json({ error: 'Provide commentary text (1-260 chars).' });
    return;
  }
  const cacheKey = `${lang}:${rawText}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(cached);
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'TTS API key unavailable.' });
    return;
  }
  try {
    const isNepali = lang === 'ne-NP';
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: rawText,
          annotations: [
            {
              type: 'speech_metadata',
              style: isNepali
                ? 'Warm, natural native Nepali radio broadcaster speaking authentic Kathmandu Nepali clearly and enthusiastically'
                : 'Crisp, enthusiastic motorsport rally race announcer',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: lang,
            voice: isNepali ? 'Puck' : 'Kore',
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'No audio returned by TTS model.' });
      return;
    }
    const wavBuffer = Buffer.from(audio.data, 'base64');
    if (ttsCache.size >= TTS_CACHE_MAX) {
      const oldestKey = ttsCache.keys().next().value;
      if (oldestKey) ttsCache.delete(oldestKey);
    }
    ttsCache.set(cacheKey, wavBuffer);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(wavBuffer);
  } catch (err) {
    console.error('Gemini TTS error:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'TTS generation failed.',
    });
  }
});

// Mount Vite in dev or serve built assets in production
function readCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const pref = `${flag}=`;
  const eq = process.argv.find((a) => a.startsWith(pref));
  return eq ? eq.slice(pref.length) : undefined;
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const cliPort = readCliArg('--port');
  const cliHost = readCliArg('--host');
  const port = Number(cliPort || process.env.PORT || 3000);
  const host = cliHost || '0.0.0.0';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, host, () => {
    console.log(`Himalaya Apex server listening on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
