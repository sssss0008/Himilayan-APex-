import {
  Camera,
  CloudFog,
  Compass,
  Crosshair,
  Eye,
  Flame,
  Gauge,
  Hand,
  Lightbulb,
  Plane,
  Radio,
  Shield,
  Sparkles,
  Sun,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';

export type GadgetAction =
  | 'photo'
  | 'drone'
  | 'cruise'
  | 'headlights'
  | 'flare'
  | 'smoke'
  | 'superjump'
  | 'dash'
  | 'namaste'
  | 'salute'
  | 'victory'
  | 'dance'
  | 'wave'
  | 'repair'
  | 'slowmo'
  | 'spawn-wave';

interface ActionWheelModalProps {
  isOpen: boolean;
  onClose: () => void;
  droneMode: boolean;
  cruiseControl: boolean;
  headlightsBoost: boolean;
  slowMo: boolean;
  onFoot: boolean;
  onAction: (action: GadgetAction) => void;
}

/** GTA V-style compact Quick Action & Emote Wheel (Key Q / Gadgets button). */
export function ActionWheelModal({
  isOpen,
  onClose,
  droneMode,
  cruiseControl,
  headlightsBoost,
  slowMo,
  onFoot,
  onAction,
}: ActionWheelModalProps) {
  if (!isOpen) return null;

  const gadgets: Array<{
    id: GadgetAction;
    label: string;
    sub: string;
    icon: typeof Camera;
    active?: boolean;
    tone: string;
  }> = [
    { id: 'photo', label: 'Snapmatic', sub: 'Save PNG', icon: Camera, tone: 'text-[#38bdf8]' },
    { id: 'drone', label: 'Drone Cam', sub: droneMode ? 'ON' : 'Scout', icon: Eye, active: droneMode, tone: 'text-[#a78bfa]' },
    { id: 'cruise', label: 'Cruise Ctrl', sub: cruiseControl ? 'LOCKED' : 'Hold Spd', icon: Gauge, active: cruiseControl, tone: 'text-[#4ade80]' },
    { id: 'headlights', label: 'High Beam', sub: headlightsBoost ? 'MAX' : 'LED', icon: Lightbulb, active: headlightsBoost, tone: 'text-[#fde047]' },
    { id: 'flare', label: 'Air Flare', sub: 'Signal', icon: Flame, tone: 'text-[#f87171]' },
    { id: 'smoke', label: 'Smoke Screen', sub: 'Escape', icon: CloudFog, tone: 'text-[#cbd5e1]' },
    { id: 'superjump', label: 'Super Jump', sub: onFoot ? 'Launch' : 'Hop', icon: Sparkles, tone: 'text-[#c084fc]' },
    { id: 'dash', label: 'Nitro Dash', sub: 'Surge', icon: Zap, tone: 'text-[#fb923c]' },
    { id: 'slowmo', label: 'Bullet Time', sub: slowMo ? 'ACTIVE' : 'Focus', icon: Crosshair, active: slowMo, tone: 'text-[#facc15]' },
    { id: 'repair', label: 'Quick Patch', sub: 'Refill', icon: Shield, tone: 'text-[#34d399]' },
    { id: 'spawn-wave', label: 'Drop Relic', sub: 'Spawn +CR', icon: Compass, tone: 'text-[#fbbf24]' },
    { id: 'namaste', label: 'Namaste', sub: 'Emote', icon: Hand, tone: 'text-[#fde68a]' },
    { id: 'salute', label: 'Salute', sub: 'Emote', icon: UserCheck, tone: 'text-[#93c5fd]' },
    { id: 'victory', label: 'Victory', sub: 'Emote', icon: Sun, tone: 'text-[#facc15]' },
    { id: 'dance', label: 'Folk Dance', sub: 'Emote', icon: Radio, tone: 'text-[#f472b6]' },
    { id: 'wave', label: 'Wave', sub: 'Emote', icon: Plane, tone: 'text-[#67e8f9]' },
  ];

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px]">
      <div className="w-[380px] max-w-[94vw] overflow-hidden rounded-2xl border border-[#f0b43b]/40 bg-[#0b1018]/96 shadow-[0_24px_60px_rgba(0,0,0,0.88)]">
        <div className="flex items-center justify-between border-b border-white/10 bg-[#121926] px-4 py-2.5">
          <div>
            <div className="text-xs font-black uppercase tracking-[0.18em] text-[#f0b43b]">
              Action Wheel &amp; Gadgets
            </div>
            <div className="text-[10px] text-white/55">
              Snapmatic · Drone · Emotes · Tactical Tools
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-[#e6392e] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 p-3">
          {gadgets.map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  onAction(g.id);
                  if (g.id === 'photo' || g.id === 'flare' || g.id === 'smoke' || g.id === 'superjump' || g.id === 'dash' || g.id === 'spawn-wave' || g.id === 'namaste' || g.id === 'salute' || g.id === 'victory' || g.id === 'dance' || g.id === 'wave') {
                    onClose();
                  }
                }}
                className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-2.5 text-center transition ${
                  g.active
                    ? 'border-[#f0b43b] bg-[#2a200d]'
                    : 'border-white/10 bg-[#131b29] hover:border-[#f0b43b]/70 hover:bg-[#192438]'
                }`}
              >
                <Icon className={`mb-1 h-4 w-4 ${g.tone}`} />
                <div className="text-[10px] font-bold leading-tight text-white">{g.label}</div>
                <div className="text-[8px] font-semibold uppercase tracking-wider text-white/50">
                  {g.sub}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
