import { useState } from 'react';
import {
  Briefcase,
  Car,
  Heart,
  Music,
  Plane,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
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
} from '../game/openWorldMissions';

type PhoneTab = 'home' | 'jobs' | 'fleet' | 'sandbox' | 'stats';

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
  weatherOverride: WeatherOverride;
  musicTrack: MusicTrack;
  activeMission: ActiveMissionSnapshot | null;
  gpsLat: number;
  gpsLng: number;
  currentVehicleId: string;
  onStartMission: (missionId: string) => void;
  onCancelMission: () => void;
  onServiceAction: (action: 'medkit' | 'armor' | 'repair' | 'clear-wanted' | 'air-rescue' | 'walk' | 'namaste') => void;
  onSummonVehicle: (bike: BikeSpec) => void;
  onToggleGodMode: () => void;
  onToggleLowGravity: () => void;
  onToggleSlowMo: () => void;
  onAdjustWanted: (delta: number) => void;
  onChangeWeather: (ov: WeatherOverride) => void;
  onChangeMusic: (tr: MusicTrack) => void;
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

/** GTA V iFruit-inspired compact NepalPhone smartphone overlay for open-world services, jobs, vehicle spawning & sandbox controls. */
export function NepalPhoneModal({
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
  weatherOverride,
  musicTrack,
  activeMission,
  gpsLat,
  gpsLng,
  currentVehicleId,
  onStartMission,
  onCancelMission,
  onServiceAction,
  onSummonVehicle,
  onToggleGodMode,
  onToggleLowGravity,
  onToggleSlowMo,
  onAdjustWanted,
  onChangeWeather,
  onChangeMusic,
}: NepalPhoneModalProps) {
  const [tab, setTab] = useState<PhoneTab>('home');

  if (!isOpen) return null;

  return (
    <div className="pointer-events-auto fixed bottom-24 right-4 z-50 flex w-[304px] max-w-[92vw] flex-col overflow-hidden rounded-[22px] border-2 border-[#394558] bg-[#0b1018]/96 shadow-[0_18px_50px_rgba(0,0,0,0.82)]">
      {/* Top Speaker Notch & Status Bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#121926] px-3.5 py-2">
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#9cd4ff]">
          <Smartphone className="h-3.5 w-3.5 text-[#f0b43b]" />
          <span>NEPAL OS</span>
        </div>
        <div className="h-1.5 w-12 rounded-full bg-white/15" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Nepal Phone"
          className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-[#e6392e] hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      {/* Live Cash & Wanted Strip */}
      <div className="flex items-center justify-between border-b border-white/10 bg-[#0f1622] px-3.5 py-1.5 text-[10px]">
        <span className="font-mono-num font-black text-[#4ade80]">
          {credits.toLocaleString()} CR
        </span>
        <span className="font-bold text-[#f0b43b]">LVL {respectLevel}</span>
        <span className="flex items-center gap-0.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className={`h-2.5 w-2.5 ${
                s <= wantedLevel ? 'fill-[#f0b43b] text-[#f0b43b]' : 'text-white/15'
              }`}
            />
          ))}
        </span>
      </div>

      {/* Scrollable Screen Body */}
      <div className="apex-scroll h-[310px] overflow-y-auto p-3 text-xs">
        {tab === 'home' && (
          <div className="space-y-2">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/50">
              Contacts &amp; Quick Services
            </div>
            <button
              type="button"
              onClick={() => onServiceAction('repair')}
              className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#141d2c] px-2.5 py-2 text-left transition hover:border-[#f0b43b]"
            >
              <div className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-[#f0b43b]" />
                <div>
                  <div className="font-bold text-white">Nepal Mechanic</div>
                  <div className="text-[10px] text-white/55">Repair &amp; Refill Nitro/Turbo</div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-[#4ade80]">100 CR</span>
            </button>
            <button
              type="button"
              onClick={() => onServiceAction('medkit')}
              className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#141d2c] px-2.5 py-2 text-left transition hover:border-[#4ade80]"
            >
              <div className="flex items-center gap-2">
                <Heart className="h-4 w-4 text-[#4ade80]" />
                <div>
                  <div className="font-bold text-white">Chiya &amp; First Aid</div>
                  <div className="text-[10px] text-white/55">Full Health + Stamina</div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-[#4ade80]">75 CR</span>
            </button>
            <button
              type="button"
              onClick={() => onServiceAction('armor')}
              className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#141d2c] px-2.5 py-2 text-left transition hover:border-[#60a5fa]"
            >
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#60a5fa]" />
                <div>
                  <div className="font-bold text-white">Kevlar Body Armor</div>
                  <div className="text-[10px] text-white/55">Restore Armor to 100%</div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-[#60a5fa]">150 CR</span>
            </button>
            <button
              type="button"
              onClick={() => onServiceAction('clear-wanted')}
              disabled={wantedLevel === 0}
              className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#141d2c] px-2.5 py-2 text-left transition hover:border-[#f87171] disabled:opacity-40"
            >
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 text-[#f87171]" />
                <div>
                  <div className="font-bold text-white">Traffic Bail Dispatch</div>
                  <div className="text-[10px] text-white/55">Clear all police stars</div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-[#fca5a5]">
                {wantedLevel > 0 ? `${wantedLevel * 120} CR` : 'CLEAR'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onServiceAction('air-rescue')}
              className="flex w-full items-center justify-between rounded-lg border border-[#3b6a94]/50 bg-[#102033] px-2.5 py-2 text-left transition hover:border-[#63b6ff]"
            >
              <div className="flex items-center gap-2">
                <Plane className="h-4 w-4 text-[#63b6ff]" />
                <div>
                  <div className="font-bold text-white">Air Rescue Chopper</div>
                  <div className="text-[10px] text-white/55">Drop at Airport &amp; Helipads</div>
                </div>
              </div>
              <span className="text-[10px] font-bold text-[#7dd3fc]">FREE</span>
            </button>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onServiceAction('walk')}
                className="rounded-lg border border-white/15 bg-[#151e2c] py-2 text-[10px] font-bold text-[#e2e8f0] hover:border-[#4ade80]"
              >
                {onFoot ? 'Enter Vehicle (U)' : 'Step Out (U)'}
              </button>
              <button
                type="button"
                onClick={() => onServiceAction('namaste')}
                className="rounded-lg border border-white/15 bg-[#151e2c] py-2 text-[10px] font-bold text-[#fde68a] hover:border-[#f0b43b]"
              >
                Namaste Wave (J)
              </button>
            </div>
          </div>
        )}

        {tab === 'jobs' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/50">
                Open-World Contracts
              </span>
              {activeMission && (
                <button
                  type="button"
                  onClick={onCancelMission}
                  className="text-[10px] font-bold text-[#f87171] hover:underline"
                >
                  Cancel Active
                </button>
              )}
            </div>
            {OPEN_WORLD_MISSIONS.map((m) => {
              const isActive = activeMission?.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onStartMission(m.id)}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition ${
                    isActive
                      ? 'border-[#f0b43b] bg-[#2a200d]'
                      : 'border-white/10 bg-[#141d2c] hover:border-[#f0b43b]/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{m.title}</span>
                    <span className="font-mono-num text-[10px] font-black text-[#4ade80]">
                      +{m.rewardCr} CR
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-white/60">{m.subtitle}</div>
                  <div className="mt-1 flex items-center justify-between text-[9px] font-bold text-[#f0b43b]">
                    <span>{m.durationSec}s limit</span>
                    <span>+{m.repReward} REP</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'fleet' && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/50">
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
                    active
                      ? 'border-[#63b6ff] bg-[#12263b]'
                      : 'border-white/10 bg-[#141d2c] hover:border-[#63b6ff]/70'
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

        {tab === 'sandbox' && (
          <div className="space-y-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/50">
              Director &amp; Sandbox Controls
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={onToggleGodMode}
                className={`rounded-lg border px-1.5 py-2 text-[10px] font-extrabold transition ${
                  godMode
                    ? 'border-[#4ade80] bg-[#12331f] text-[#86efac]'
                    : 'border-white/12 bg-[#141d2c] text-white/75'
                }`}
              >
                <Shield className="mx-auto mb-0.5 h-3.5 w-3.5" />
                Invincible
              </button>
              <button
                type="button"
                onClick={onToggleLowGravity}
                className={`rounded-lg border px-1.5 py-2 text-[10px] font-extrabold transition ${
                  lowGravity
                    ? 'border-[#a78bfa] bg-[#24183b] text-[#d8b4fe]'
                    : 'border-white/12 bg-[#141d2c] text-white/75'
                }`}
              >
                <Sparkles className="mx-auto mb-0.5 h-3.5 w-3.5" />
                Low Grav
              </button>
              <button
                type="button"
                onClick={onToggleSlowMo}
                className={`rounded-lg border px-1.5 py-2 text-[10px] font-extrabold transition ${
                  slowMo
                    ? 'border-[#f0b43b] bg-[#2b200d] text-[#fde68a]'
                    : 'border-white/12 bg-[#141d2c] text-white/75'
                }`}
              >
                <Zap className="mx-auto mb-0.5 h-3.5 w-3.5" />
                Slow-Mo
              </button>
            </div>

            <div>
              <div className="mb-1 text-[10px] font-bold text-white/60">Wanted Level Control</div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onAdjustWanted(-1)}
                  className="flex-1 rounded border border-white/15 bg-[#141d2c] py-1.5 font-bold text-white hover:border-[#4ade80]"
                >
                  -1 Star
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustWanted(1)}
                  className="flex-1 rounded border border-white/15 bg-[#141d2c] py-1.5 font-bold text-[#fca5a5] hover:border-[#ef4444]"
                >
                  +1 Star
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1 text-[10px] font-bold text-white/60">Time &amp; Weather</div>
              <div className="grid grid-cols-4 gap-1">
                {SANDBOX_WEATHER.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onChangeWeather(w.id)}
                    className={`rounded border py-1 text-[9px] font-bold ${
                      weatherOverride === w.id
                        ? 'border-[#f0b43b] bg-[#2a200d] text-[#fde68a]'
                        : 'border-white/10 bg-[#141d2c] text-white/65 hover:text-white'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121a28] p-2 text-[10px] text-white/65">
              <strong className="text-[#f0b43b]">Quick Keys:</strong> U Walk / Parachute eject · Space Jump / Nitro · J Namaste · G Airport · M Full Map · Tab Phone
            </div>
          </div>
        )}

        {tab === 'stats' && (
          <div className="space-y-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/50">
              Player Profile &amp; Folk Radio
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="rounded border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Health / Armor</div>
                <div className="font-mono-num text-xs font-black text-[#4ade80]">
                  {Math.round(health)}% / {Math.round(armor)}%
                </div>
              </div>
              <div className="rounded border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Stamina</div>
                <div className="font-mono-num text-xs font-black text-[#f0b43b]">
                  {Math.round(stamina)}%
                </div>
              </div>
              <div className="rounded border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Respect (XP)</div>
                <div className="font-mono-num text-xs font-black text-[#a78bfa]">
                  LVL {respectLevel} ({repXp})
                </div>
              </div>
              <div className="rounded border border-white/10 bg-[#141d2c] p-2">
                <div className="text-white/50">Contracts / Places</div>
                <div className="font-mono-num text-xs font-black text-[#9cd4ff]">
                  {missionsCompleted} / {discoveredCount}/{totalLandmarks}
                </div>
              </div>
            </div>
            <div className="rounded border border-white/10 bg-[#141d2c] px-2.5 py-1.5 text-[10px] font-mono-num text-white/75">
              GPS: {gpsLat.toFixed(4)}°N, {gpsLng.toFixed(4)}°E
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-[#4ade80]">
                <Music className="h-3 w-3" /> Cultural Folk Radio
              </div>
              <div className="grid grid-cols-2 gap-1">
                {MUSIC_STATIONS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onChangeMusic(st.id)}
                    className={`rounded border px-1.5 py-1 text-[9px] font-bold ${
                      musicTrack === st.id
                        ? 'border-[#4ade80] bg-[#10301c] text-[#86efac]'
                        : 'border-white/10 bg-[#141d2c] text-white/65 hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Dock Tabs */}
      <div className="grid grid-cols-5 border-t border-white/12 bg-[#0f1622] px-1 py-1.5">
        {([
          { id: 'home', label: 'Apps', icon: Smartphone },
          { id: 'jobs', label: 'Jobs', icon: Briefcase },
          { id: 'fleet', label: 'Fleet', icon: Car },
          { id: 'sandbox', label: 'Cheat', icon: Sliders },
          { id: 'stats', label: 'Stats', icon: User },
        ] as const).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded py-1 text-[9px] font-bold transition ${
                active ? 'text-[#f0b43b]' : 'text-white/50 hover:text-white'
              }`}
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
