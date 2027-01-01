import { Compass, MapPin, Navigation } from 'lucide-react';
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
  onToggleEarth3D?: () => void;
  earthActive?: boolean;
  locationLabel?: string;
}

/**
 * Clean AAA Motorsport Track Radar & Vital Bars (zero Google Satellite / G-SAT tile clutter).
 * Shows the live road corridor, nearby Nepali shops/fuel/airport pins, rivals, and player heading.
 */
export function LiveMiniMap({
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
  locationLabel,
}: LiveMiniMapProps) {
  const playerDot = minimapDots.find((d) => d.isPlayer);
  const playerColor = onFoot ? '#4ade80' : isAircraft ? '#38bdf8' : '#facc15';

  return (
    <div className="pointer-events-auto hidden w-[196px] overflow-hidden rounded-sm border border-white/18 bg-[#090d14]/86 shadow-[0_10px_28px_rgba(0,0,0,0.62)] sm:block">
      {/* Compact Racing Radar Header */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0d131d]/92 px-2 py-1">
        <span className="flex items-center gap-1 truncate text-[9px] font-extrabold uppercase tracking-wider text-[#f0b43b]">
          <Compass className="h-3 w-3 shrink-0" />
          <span className="truncate">{locationLabel || 'Track Radar'}</span>
        </span>
        <button
          type="button"
          onClick={onExpandMap}
          title="Travel to Any City in Nepal (M)"
          className="flex shrink-0 items-center gap-1 rounded-[2px] border border-white/15 bg-white/5 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white/80 transition hover:border-[#f0b43b] hover:text-[#f0b43b]"
        >
          <MapPin className="h-2.5 w-2.5" />
          Travel
        </button>
      </div>

      {/* Crisp Dark-Tinted Motorsport Circuit & Street Radar */}
      <div
        onClick={onExpandMap}
        title="Click to travel to any Nepal city (M)"
        className="relative h-[150px] w-full cursor-pointer overflow-hidden bg-[radial-gradient(circle_at_center,rgba(24,36,52,0.82)_0%,rgba(9,13,20,0.96)_100%)]"
      >
        {/* Subtle compass grid rings */}
        <svg viewBox="0 0 128 128" className="pointer-events-none absolute inset-0 h-full w-full opacity-20">
          <circle cx="64" cy="64" r="24" fill="none" stroke="#94a3b8" strokeWidth="0.6" strokeDasharray="2 3" />
          <circle cx="64" cy="64" r="46" fill="none" stroke="#94a3b8" strokeWidth="0.6" strokeDasharray="2 3" />
          <line x1="64" y1="6" x2="64" y2="122" stroke="#94a3b8" strokeWidth="0.5" />
          <line x1="6" y1="64" x2="122" y2="64" stroke="#94a3b8" strokeWidth="0.5" />
        </svg>

        {/* Road Corridor, Shops, Fuel Pumps, Airport & Rivals */}
        <svg
          viewBox="0 0 128 128"
          className="pointer-events-none relative h-full w-full drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
        >
          <path
            d={minimapPath}
            fill="none"
            stroke="rgba(0,0,0,0.72)"
            strokeWidth={7}
            strokeLinejoin="round"
          />
          <path
            d={minimapPath}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={3.1}
            strokeLinejoin="round"
            opacity={0.92}
          />
          <path
            d={minimapPath}
            fill="none"
            stroke="#f0b43b"
            strokeWidth={1.1}
            strokeDasharray="3 3"
            strokeLinejoin="round"
            opacity={0.9}
          />

          {minimapPois.map((poi, idx) =>
            poi.kind === 'airport' ? (
              <g key={`poi-${idx}`} transform={`translate(${poi.x},${poi.y})`}>
                <circle r="4.6" fill="#0c2640" stroke="#38bdf8" strokeWidth="1.2" />
                <text
                  textAnchor="middle"
                  dy="2.5"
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
                r="2.6"
                fill={poi.kind === 'fuel' ? '#ef4444' : '#f59e0b'}
                stroke="#090d14"
                strokeWidth="0.9"
              />
            )
          )}

          {minimapDots
            .filter((d) => !d.isPlayer)
            .map((dot, idx) => (
              <circle
                key={`riv-${idx}`}
                cx={dot.x}
                cy={dot.y}
                r="3.2"
                fill={dot.color}
                stroke="#090d14"
                strokeWidth="1"
              />
            ))}

          {missionPin && (
            <g transform={`translate(${missionPin.x},${missionPin.y})`}>
              <circle
                r="6.8"
                fill="rgba(250,204,21,0.28)"
                stroke="#facc15"
                strokeWidth="1.2"
              />
              <circle r="2.8" fill="#facc15" stroke="#090d14" strokeWidth="0.9" />
            </g>
          )}

          {playerDot && (
            <g transform={`translate(${playerDot.x},${playerDot.y}) rotate(${headingDeg})`}>
              <polygon
                points="0,-6.8 4.8,4.8 0,2.5 -4.8,4.8"
                fill={playerColor}
                stroke="#090d14"
                strokeWidth="1.2"
              />
            </g>
          )}
        </svg>

        <div className="pointer-events-none absolute left-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-white/20 bg-[#090d14]/88 text-[8px] font-black text-[#f0b43b]">
          N
        </div>
      </div>

      {/* Health / Armor / Stamina bars */}
      <div className="grid grid-cols-3 gap-0.5 bg-[#080c13] px-1 pt-1">
        <div
          className="h-1.5 overflow-hidden rounded-[1px] bg-white/10"
          title={`Health ${Math.round(health)}%`}
        >
          <div
            className="h-full bg-[#22c55e] transition-all"
            style={{ width: `${Math.max(0, Math.min(100, health))}%` }}
          />
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-[1px] bg-white/10"
          title={`Armor ${Math.round(armor)}%`}
        >
          <div
            className="h-full bg-[#38bdf8] transition-all"
            style={{ width: `${Math.max(0, Math.min(100, armor))}%` }}
          />
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-[1px] bg-white/10"
          title={`Stamina ${Math.round(stamina)}%`}
        >
          <div
            className="h-full bg-[#facc15] transition-all"
            style={{ width: `${Math.max(0, Math.min(100, stamina))}%` }}
          />
        </div>
      </div>

      {/* Clean Heading & Legend Footer */}
      <div className="flex items-center justify-between gap-1 border-t border-white/10 bg-[#0b1019]/95 px-2 py-1 text-[8px] font-bold text-white/65">
        <span className="flex items-center gap-1">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#f59e0b]" /> Shops
          <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-[#ef4444]" /> Fuel
        </span>
        <span className="flex items-center gap-0.5 font-mono-num text-[#f0b43b]">
          <Navigation className="h-2.5 w-2.5 text-[#4ade80]" />
          {headingDeg}°
        </span>
      </div>
    </div>
  );
}
