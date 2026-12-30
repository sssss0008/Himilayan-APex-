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

// Mount Vite in dev or serve built assets in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT || 3000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(port, '0.0.0.0', () => {
    console.log(`Himalaya Apex server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
