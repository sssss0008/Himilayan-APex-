import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Navigation } from 'lucide-react';
import type { LiveCityWeather, NepalCity } from '../data/nepalCities';

interface LiveSatelliteNepalMapProps {
  cities: NepalCity[];
  origin: NepalCity;
  destination: NepalCity;
  selectedCityId: string;
  weatherMap: Record<string, LiveCityWeather>;
  onSelectCity: (cityId: string) => void;
}

const TILE_SIZE = 256;

function lngToWorldX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * TILE_SIZE * 2 ** zoom;
}

function latToWorldY(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
    TILE_SIZE *
    2 ** zoom
  );
}

function worldXToLng(wx: number, zoom: number): number {
  return (wx / (TILE_SIZE * 2 ** zoom)) * 360 - 180;
}

function worldYToLat(wy: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * wy) / (TILE_SIZE * 2 ** zoom);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function getDotColor(biome: NepalCity['biome']) {
  if (biome === 'himalaya') return '#9fd4f5';
  if (biome === 'terai') return '#98d66b';
  return '#e8c454';
}

/**
 * Real interactive satellite imagery slippy map powered by live ArcGIS World Imagery
 * tiles via /api/sat-tile/:z/:x/:y, with drag pan, wheel zoom, live GPS readout,
 * clickable pins for all 24 Nepal cities, and active route corridor line.
 */
export function LiveSatelliteNepalMap({
  cities,
  origin,
  destination,
  selectedCityId,
  weatherMap,
  onSelectCity,
}: LiveSatelliteNepalMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 800, h: 520 });
  const [zoom, setZoom] = useState(7);
  const [center, setCenter] = useState<{ lat: number; lng: number }>({
    lat: 28.25,
    lng: 84.15,
  });
  const [cursorGps, setCursorGps] = useState<{ lat: number; lng: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ w: rect.width, h: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Center softly between origin & destination when route changes
  useEffect(() => {
    setCenter({
      lat: (origin.lat + destination.lat) / 2,
      lng: (origin.lng + destination.lng) / 2,
    });
  }, [origin.id, destination.id, origin.lat, origin.lng, destination.lat, destination.lng]);

  const centerWorldX = lngToWorldX(center.lng, zoom);
  const centerWorldY = latToWorldY(center.lat, zoom);
  const topLeftX = centerWorldX - size.w / 2;
  const topLeftY = centerWorldY - size.h / 2;

  const tiles = useMemo(() => {
    const maxTile = 2 ** zoom - 1;
    const minTx = Math.max(0, Math.floor(topLeftX / TILE_SIZE));
    const maxTx = Math.min(maxTile, Math.floor((topLeftX + size.w) / TILE_SIZE));
    const minTy = Math.max(0, Math.floor(topLeftY / TILE_SIZE));
    const maxTy = Math.min(maxTile, Math.floor((topLeftY + size.h) / TILE_SIZE));
    const out: Array<{ key: string; tx: number; ty: number; left: number; top: number }> = [];
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        out.push({
          key: `${zoom}-${tx}-${ty}`,
          tx,
          ty,
          left: tx * TILE_SIZE - topLeftX,
          top: ty * TILE_SIZE - topLeftY,
        });
      }
    }
    return out;
  }, [zoom, topLeftX, topLeftY, size.w, size.h]);

  const project = (lat: number, lng: number) => ({
    x: lngToWorldX(lng, zoom) - topLeftX,
    y: latToWorldY(lat, zoom) - topLeftY,
  });

  const oPt = project(origin.lat, origin.lng);
  const dPt = project(destination.lat, destination.lng);
  const midPt = {
    x: (oPt.x + dPt.x) / 2,
    y: (oPt.y + dPt.y) / 2 - Math.min(48, Math.hypot(dPt.x - oPt.x, dPt.y - oPt.y) * 0.14),
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      cx: centerWorldX,
      cy: centerWorldY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) {
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setCursorGps({
        lat: worldYToLat(topLeftY + my, zoom),
        lng: worldXToLng(topLeftX + mx, zoom),
      });
    }
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextLng = Math.min(89.5, Math.max(79.5, worldXToLng(dragRef.current.cx - dx, zoom)));
    const nextLat = Math.min(31.2, Math.max(25.8, worldYToLat(dragRef.current.cy - dy, zoom)));
    setCenter({ lat: nextLat, lng: nextLng });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    setZoom((z) => Math.min(13, Math.max(6, z + (e.deltaY < 0 ? 1 : -1))));
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
      className="relative h-full w-full cursor-grab overflow-hidden bg-[#142029] select-none active:cursor-grabbing"
    >
      {/* Live ArcGIS World Imagery Satellite Tiles */}
      {tiles.map((t) => (
        <img
          key={t.key}
          src={`/api/sat-tile/${zoom}/${t.tx}/${t.ty}`}
          alt=""
          draggable={false}
          style={{
            position: 'absolute',
            left: `${t.left}px`,
            top: `${t.top}px`,
            width: `${TILE_SIZE}px`,
            height: `${TILE_SIZE}px`,
          }}
          className="pointer-events-none"
        />
      ))}

      {/* Subtle atmospheric contrast tint & route corridor SVG */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="nepalRouteGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4ade80" />
            <stop offset="50%" stopColor="#f0b43b" />
            <stop offset="100%" stopColor="#f87171" />
          </linearGradient>
        </defs>
        <path
          d={`M ${oPt.x} ${oPt.y} Q ${midPt.x} ${midPt.y} ${dPt.x} ${dPt.y}`}
          fill="none"
          stroke="rgba(0,0,0,0.65)"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d={`M ${oPt.x} ${oPt.y} Q ${midPt.x} ${midPt.y} ${dPt.x} ${dPt.y}`}
          fill="none"
          stroke="url(#nepalRouteGrad)"
          strokeWidth="3.2"
          strokeDasharray="8 6"
          strokeLinecap="round"
        />
      </svg>

      {/* Live Clickable Pins for All 24 Nepal Cities */}
      {cities.map((city) => {
        const pt = project(city.lat, city.lng);
        if (pt.x < -80 || pt.x > size.w + 80 || pt.y < -40 || pt.y > size.h + 40) return null;
        const w = weatherMap[city.id];
        const isOrig = city.id === origin.id;
        const isDest = city.id === destination.id;
        const isSel = city.id === selectedCityId;
        return (
          <button
            key={city.id}
            type="button"
            onClick={() => onSelectCity(city.id)}
            style={{
              left: `${pt.x}px`,
              top: `${pt.y}px`,
              transform: 'translate(-50%, -50%)',
              zIndex: isOrig || isDest ? 30 : isSel ? 20 : 10,
            }}
            className={`absolute flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-bold shadow-lg transition whitespace-nowrap ${
              isOrig
                ? 'scale-110 border-[#79bd8f] bg-[#173f26]/95 text-[#f0f7f2]'
                : isDest
                ? 'scale-110 border-[#df7c73] bg-[#7a1e16]/95 text-[#fdf2f1]'
                : isSel
                ? 'scale-105 border-[#f0b43b] bg-[#141922]/95 text-[#ffd97d]'
                : 'border-white/25 bg-[#0e131b]/88 text-[#e4e8ee] hover:border-[#f0b43b]'
            }`}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor: isOrig ? '#7ef2a6' : isDest ? '#ff8b80' : getDotColor(city.biome),
              }}
            />
            <span>{city.name}</span>
            {w && (
              <span className="tabular-nums text-[#f0b43b]">{Math.round(w.temperatureC)}°</span>
            )}
          </button>
        );
      })}

      {/* Live Satellite Controls & GPS Readout */}
      <div className="absolute left-3 top-3 z-40 flex items-center gap-2 rounded-sm border border-white/20 bg-[#0b1018]/90 px-2.5 py-1.5 text-[10px] font-bold text-[#e6edf5] shadow-xl">
        <Navigation className="h-3.5 w-3.5 text-[#4ade80]" />
        <span className="uppercase tracking-wider text-[#9cd4ff]">Live Satellite GPS</span>
        <span className="font-mono-num text-[#f0b43b]">
          {(cursorGps?.lat ?? center.lat).toFixed(4)}°N, {(cursorGps?.lng ?? center.lng).toFixed(4)}°E
        </span>
        <span className="text-white/40">·</span>
        <span className="text-white/75">Z{zoom}</span>
      </div>

      <div className="absolute right-3 top-3 z-40 flex flex-col gap-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(13, z + 1))}
          aria-label="Zoom in"
          className="flex h-8 w-8 items-center justify-center rounded-sm border border-white/20 bg-[#0b1018]/90 text-white hover:border-[#f0b43b]"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(6, z - 1))}
          aria-label="Zoom out"
          className="flex h-8 w-8 items-center justify-center rounded-sm border border-white/20 bg-[#0b1018]/90 text-white hover:border-[#f0b43b]"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
