import { useMemo, useState } from 'react';
import { Maximize2, Minus, Navigation, Plus } from 'lucide-react';
import type { MinimapDot } from '../game/RacingEngine';

export interface MinimapPoi {
  x: number;
  y: number;
  kind: 'airport' | 'shop' | 'fuel';
}

interface LiveMiniMapProps {
  gpsLat: number;
  gpsLng: number;
  headingDeg: number;
  minimapPath: string;
  minimapDots: MinimapDot[];
  minimapPois: MinimapPoi[];
  onFoot?: boolean;
  isAircraft?: boolean;
  missionPin?: { x: number; y: number } | null;
  health?: number;
  armor?: number;
  stamina?: number;
  onExpandMap: () => void;
}

type MiniMapLayer = 'hybrid' | 'sat' | 'route';

const TILE_SIZE = 256;

function latLngToTileXY(lat: number, lng: number, zoom: number) {
  const n = 2 ** zoom;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

/**
 * Real-time satellite GPS minimap HUD integrated directly into gameplay.
 * Displays live ArcGIS World Imagery + real highway/place label overlays centered on
 * the player's actual GPS coordinates, plus the 3D game route, airport & shop pins.
 */
export function LiveMiniMap({
  gpsLat,
  gpsLng,
  headingDeg,
  minimapPath,
  minimapDots,
  minimapPois,
  onFoot = false,
  isAircraft = false,
  missionPin = null,
  health = 100,
  armor = 50,
  stamina = 100,
  onExpandMap,
}: LiveMiniMapProps) {
  const [layer, setLayer] = useState<MiniMapLayer>('hybrid');
  const [zoom, setZoom] = useState<number>(13);

  const tiles = useMemo(() => {
    const clampedLat = Math.max(-80, Math.min(80, gpsLat));
    const clampedLng = Math.max(-180, Math.min(180, gpsLng));
    const pos = latLngToTileXY(clampedLat, clampedLng, zoom);
    const cx = Math.floor(pos.x);
    const cy = Math.floor(pos.y);
    const fracX = (pos.x - cx) * TILE_SIZE;
    const fracY = (pos.y - cy) * TILE_SIZE;
    const maxIdx = 2 ** zoom - 1;
    const list: Array<{ key: string; tx: number; ty: number; left: number; top: number }> = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = Math.max(0, Math.min(maxIdx, cx + dx));
        const ty = Math.max(0, Math.min(maxIdx, cy + dy));
        list.push({
          key: `${zoom}-${tx}-${ty}`,
          tx,
          ty,
          left: dx * TILE_SIZE - fracX,
          top: dy * TILE_SIZE - fracY,
        });
      }
    }
    return list;
  }, [gpsLat, gpsLng, zoom]);

  const playerDot = minimapDots.find((d) => d.isPlayer);
  const playerColor = onFoot ? '#4ade80' : isAircraft ? '#38bdf8' : '#facc15';

  const cycleLayer = () => {
    setLayer((prev) => (prev === 'hybrid' ? 'sat' : prev === 'sat' ? 'route' : 'hybrid'));
  };

  return (
    <div className="pointer-events-auto hidden w-[184px] overflow-hidden rounded-sm border border-white/22 bg-[#090d14]/90 shadow-[0_10px_28px_rgba(0,0,0,0.65)] sm:block">
      {/* Top compact bezel bar */}
      <div className="flex items-center justify-between border-b border-white/12 bg-[#0d1420]/95 px-1.5 py-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={cycleLayer}
            title="Switch Minimap Layer (Hybrid / Satellite / Route)"
            className="rounded-[2px] border border-[#3d634a] bg-[#13261b] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#86efac] transition hover:border-[#4ade80]"
          >
            {layer === 'hybrid' ? 'LIVE SAT' : layer === 'sat' ? 'SAT' : 'ROUTE'}
          </button>
          <span className="text-[9px] font-bold text-white/55">Z{zoom}</span>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(10, z - 1))}
            aria-label="Zoom out minimap"
            className="flex h-4 w-4 items-center justify-center rounded-[2px] border border-white/12 bg-white/5 text-white/75 hover:border-[#f0b43b] hover:text-[#f0b43b]"
          >
            <Minus className="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(15, z + 1))}
            aria-label="Zoom in minimap"
            className="flex h-4 w-4 items-center justify-center rounded-[2px] border border-white/12 bg-white/5 text-white/75 hover:border-[#f0b43b] hover:text-[#f0b43b]"
          >
            <Plus className="h-2.5 w-2.5" />
          </button>
          <button
            type="button"
            onClick={onExpandMap}
            title="Open Full Live Google Maps Atlas (M)"
            className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-[2px] border border-[#f0b43b]/45 bg-[#2a200d] text-[#f0b43b] hover:bg-[#3e2f13]"
          >
            <Maximize2 className="h-2.5 w-2.5" />
          </button>
        </div>
      </div>

      {/* Interactive Live Satellite Radar Viewport */}
      <div
        onClick={onExpandMap}
        title="Click to open Full Live Google Maps Atlas (M)"
        className="relative h-[156px] w-full cursor-pointer overflow-hidden bg-[#101822]"
      >
        {layer !== 'route' && (
          <div className="pointer-events-none absolute left-1/2 top-1/2">
            {tiles.map((t) => (
              <img
                key={`sat-${t.key}`}
                src={`/api/sat-tile/${zoom}/${t.tx}/${t.ty}`}
                alt=""
                draggable={false}
                className="absolute h-[256px] w-[256px] max-w-none select-none brightness-105 contrast-110 saturate-110"
                style={{ left: t.left, top: t.top }}
              />
            ))}
            {layer === 'hybrid' &&
              tiles.map((t) => (
                <img
                  key={`rd-${t.key}`}
                  src={`/api/sat-road/${zoom}/${t.tx}/${t.ty}`}
                  alt=""
                  draggable={false}
                  className="absolute h-[256px] w-[256px] max-w-none select-none opacity-80"
                  style={{ left: t.left, top: t.top }}
                />
              ))}
            {layer === 'hybrid' &&
              tiles.map((t) => (
                <img
                  key={`lb-${t.key}`}
                  src={`/api/sat-label/${zoom}/${t.tx}/${t.ty}`}
                  alt=""
                  draggable={false}
                  className="absolute h-[256px] w-[256px] max-w-none select-none opacity-90"
                  style={{ left: t.left, top: t.top }}
                />
              ))}
          </div>
        )}

        {/* Subtle dark radar vignette for crisp route readability */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              layer === 'route'
                ? 'radial-gradient(circle, rgba(20,30,44,0.6) 0%, rgba(9,13,20,0.95) 100%)'
                : 'radial-gradient(circle, rgba(9,13,20,0.08) 42%, rgba(9,13,20,0.58) 100%)',
          }}
        />

        {/* Game Route Corridor + Rivals + Airport + Shop Pins overlay */}
        <svg viewBox="0 0 128 128" className="pointer-events-none relative h-full w-full drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
          <path
            d={minimapPath}
            fill="none"
            stroke="rgba(0,0,0,0.65)"
            strokeWidth={layer === 'route' ? 7 : 5}
            strokeLinejoin="round"
            opacity={layer === 'route' ? 1 : 0.72}
          />
          <path
            d={minimapPath}
            fill="none"
            stroke="#f0b43b"
            strokeWidth={layer === 'route' ? 2.4 : 1.7}
            strokeDasharray={layer === 'route' ? 'none' : '3 2.5'}
            strokeLinejoin="round"
            opacity={layer === 'route' ? 0.98 : 0.75}
          />
          {/* Airport & Roadside Shop POIs */}
          {minimapPois.map((poi, idx) =>
            poi.kind === 'airport' ? (
              <g key={`poi-${idx}`} transform={`translate(${poi.x},${poi.y})`}>
                <circle r="4.6" fill="#0c2640" stroke="#38bdf8" strokeWidth="1.2" />
                <text
                  textAnchor="middle"
                  dy="2.6"
                  fill="#9cd4ff"
                  fontSize="6.5"
                  fontWeight="900"
                >
                  H
                </text>
              </g>
            ) : (
              <circle
                key={`poi-${idx}`}
                cx={poi.x}
                cy={poi.y}
                r="2.4"
                fill={poi.kind === 'fuel' ? '#ef4444' : '#fbbf24'}
                stroke="#090d14"
                strokeWidth="0.9"
              />
            )
          )}
          {/* Rival Dots */}
          {minimapDots
            .filter((d) => !d.isPlayer)
            .map((dot, idx) => (
              <circle
                key={`riv-${idx}`}
                cx={dot.x}
                cy={dot.y}
                r="3.1"
                fill={dot.color}
                stroke="#090d14"
                strokeWidth="1"
              />
            ))}
          {/* Active Open-World Mission Waypoint Pin */}
          {missionPin && (
            <g transform={`translate(${missionPin.x},${missionPin.y})`}>
              <circle r="6.8" fill="rgba(250,204,21,0.28)" stroke="#facc15" strokeWidth="1.2" />
              <circle r="2.8" fill="#facc15" stroke="#090d14" strokeWidth="0.9" />
            </g>
          )}
          {/* Live Heading Player Arrow on Route */}
          {playerDot && (
            <g transform={`translate(${playerDot.x},${playerDot.y}) rotate(${headingDeg})`}>
              <polygon
                points="0,-6.5 4.6,4.8 0,2.6 -4.6,4.8"
                fill={playerColor}
                stroke="#090d14"
                strokeWidth="1.2"
              />
            </g>
          )}
        </svg>

        {/* Crisp Compass North Badge */}
        <div className="pointer-events-none absolute left-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-white/25 bg-[#090d14]/82 text-[8px] font-black text-[#f0b43b]">
          N
        </div>
        {/* Center GPS Crosshair Pip */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
          style={{ backgroundColor: playerColor }}
        />
      </div>

      {/* GTA V-style Health / Armor / Stamina mini-bars */}
      <div className="grid grid-cols-3 gap-0.5 bg-[#080c13] px-1 pt-1">
        <div className="h-1.5 overflow-hidden rounded-[1px] bg-white/10" title={`Health ${Math.round(health)}%`}>
          <div className="h-full bg-[#22c55e] transition-all" style={{ width: `${Math.max(0, Math.min(100, health))}%` }} />
        </div>
        <div className="h-1.5 overflow-hidden rounded-[1px] bg-white/10" title={`Armor ${Math.round(armor)}%`}>
          <div className="h-full bg-[#38bdf8] transition-all" style={{ width: `${Math.max(0, Math.min(100, armor))}%` }} />
        </div>
        <div className="h-1.5 overflow-hidden rounded-[1px] bg-white/10" title={`Stamina ${Math.round(stamina)}%`}>
          <div className="h-full bg-[#facc15] transition-all" style={{ width: `${Math.max(0, Math.min(100, stamina))}%` }} />
        </div>
      </div>

      {/* Live GPS Coordinates Footer */}
      <div className="flex items-center justify-between gap-1 border-t border-white/12 bg-[#0b1019]/95 px-1.5 py-1 text-[9px] font-bold text-[#9cd4ff]">
        <span className="flex items-center gap-0.5 font-mono-num">
          <Navigation className="h-2.5 w-2.5 text-[#4ade80]" />
          {gpsLat.toFixed(3)}°N {gpsLng.toFixed(3)}°E
        </span>
        <span className="font-mono-num text-[#f0b43b]">{headingDeg}°</span>
      </div>
    </div>
  );
}
