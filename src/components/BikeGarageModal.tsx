import { useState } from 'react';
import {
  Briefcase,
  Check,
  CircleDot,
  Droplet,
  Eye,
  Flame,
  Gauge,
  Glasses,
  Hand,
  HardHat,
  Hash,
  Layers,
  Paintbrush,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  User,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  ACCENT_SWATCHES,
  DEFAULT_LIVERIES,
  FRAME_SWATCHES,
  GLOVE_SWATCHES,
  PAINT_SWATCHES,
  RIDER_PRESETS,
  RIDER_SUIT_SWATCHES,
  RIM_SWATCHES,
  SCARF_SWATCHES,
  type BikeLivery,
  type BikeSpec,
  type BikeUpgrades,
  type DecalStyle,
  type ExhaustStyle,
  type HelmetStyle,
  type PaintFinish,
  type RiderPreset,
  type VisorTint,
} from '../data/nepalCities';
import { VehiclePreviewArt } from './VehiclePreviewArt';

interface BikeGarageModalProps {
  isOpen: boolean;
  onClose: () => void;
  bike: BikeSpec;
  livery: BikeLivery;
  upgrades: BikeUpgrades;
  credits: number;
  onChangeLivery: (next: BikeLivery) => void;
  onBuyUpgrade: (key: keyof BikeUpgrades, cost: number) => void;
}

type GarageTab = 'paint' | 'rider' | 'helmet' | 'visor' | 'frame' | 'wheels' | 'gloves' | 'tune';

const GARAGE_TABS: Array<{ id: GarageTab; label: string; icon: typeof Paintbrush }> = [
  { id: 'paint', label: 'Paint', icon: Paintbrush },
  { id: 'rider', label: 'Rider', icon: User },
  { id: 'helmet', label: 'Helmet', icon: HardHat },
  { id: 'visor', label: 'Visor', icon: Glasses },
  { id: 'frame', label: 'Frame', icon: Layers },
  { id: 'wheels', label: 'Wheels', icon: CircleDot },
  { id: 'gloves', label: 'Gloves', icon: Hand },
  { id: 'tune', label: 'Tune', icon: Sliders },
];

const DECAL_OPTIONS: Array<{ id: DecalStyle; label: string; icon: typeof Paintbrush }> = [
  { id: 'heritage', label: 'Heritage', icon: Layers },
  { id: 'dakar', label: 'Expedition', icon: Wind },
  { id: 'chevron', label: 'Chevron', icon: Zap },
  { id: 'minimal', label: 'Factory', icon: Sparkles },
];

const HELMET_STYLES: Array<{ id: HelmetStyle; label: string; desc: string }> = [
  { id: 'open', label: 'Open Face', desc: 'Shows Nepali rider face' },
  { id: 'adv', label: 'ADV Peak', desc: 'Trail visor & chin guard' },
  { id: 'full', label: 'Full Face', desc: 'Aero highway racing shell' },
];

const VISOR_OPTIONS: Array<{
  id: VisorTint;
  label: string;
  swatch: string;
  desc: string;
  icon: typeof Eye;
}> = [
  { id: 'clear', label: 'Clear Lens', swatch: '#d8e3ee', desc: 'Face visible · Night safe', icon: Eye },
  { id: 'smoke', label: 'Smoke Tint', swatch: '#272c35', desc: 'Anti-glare highway dark', icon: Glasses },
  { id: 'gold', label: 'Iridium Gold', swatch: '#c9932e', desc: 'High-altitude UV mirror', icon: Sun },
  { id: 'glacier', label: 'Glacier Blue', swatch: '#5f96b8', desc: 'Snow-pass polar lens', icon: Droplet },
];

const EXHAUST_OPTIONS: Array<{ id: ExhaustStyle; label: string }> = [
  { id: 'stock', label: 'Stock' },
  { id: 'rally', label: 'High Rally' },
  { id: 'dual', label: 'Dual Sport' },
];

const UPGRADE_COSTS = [250, 500, 850];

export function BikeGarageModal({
  isOpen,
  onClose,
  bike,
  livery,
  upgrades,
  credits,
  onChangeLivery,
  onBuyUpgrade,
}: BikeGarageModalProps) {
  const [tab, setTab] = useState<GarageTab>('paint');

  if (!isOpen) return null;

  const update = (patch: Partial<BikeLivery>) => {
    onChangeLivery({ ...livery, ...patch });
  };

  const applyRiderPreset = (preset: RiderPreset) => {
    update({
      riderPreset: preset.id,
      riderSuitColor: preset.suitColor,
      gloveColor: preset.gloveColor,
      scarfColor: preset.scarfColor,
      helmetStyle: preset.helmetStyle,
      helmetColor: preset.helmetColor,
      visorTint: preset.visorTint,
      accentColor: preset.accentColor,
    });
  };

  const resetLivery = () => {
    const def = DEFAULT_LIVERIES[bike.id] ?? DEFAULT_LIVERIES['himalaya-adv'];
    onChangeLivery({ ...def });
  };

  const upgradeSpecs: Array<{
    key: keyof BikeUpgrades;
    label: string;
    detail: string;
    icon: typeof Gauge;
    metric: string;
  }> = [
    {
      key: 'engine',
      label: 'Engine & Intake',
      detail: '+8 km/h top speed & faster pull',
      icon: Gauge,
      metric: `${bike.topSpeedKmh + upgrades.engine * 8} km/h`,
    },
    {
      key: 'handling',
      label: 'Suspension & Tyres',
      detail: 'Sharper switchback grip & stability',
      icon: Shield,
      metric: `${Math.round((bike.handling + upgrades.handling * 0.08) * 100)} idx`,
    },
    {
      key: 'nitro',
      label: 'Nitro Reservoir',
      detail: '+16 boost capacity & crest surge',
      icon: Zap,
      metric: `${bike.nitroCapacity + upgrades.nitro * 16} cap`,
    },
  ];

  const finalDrive = livery.finalDrive ?? 1.0;
  const suspStiff = livery.suspensionStiffness ?? 1.0;
  const activePresetId = livery.riderPreset ?? 'pokhara-boy';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-stretch justify-end p-3 sm:p-5">
      <div className="pointer-events-auto flex max-h-full w-full max-w-[400px] flex-col overflow-hidden rounded-lg border border-[#3a424f] bg-[#12161d]/96 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2b323d] bg-[#181d26] px-4 py-3">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#d49428]">
              Pit Garage · {bike.badge}
            </div>
            <h2 className="truncate text-base font-black tracking-wide text-[#f0f2f5]">
              {bike.name}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-right">
              <div className="text-[9px] font-semibold uppercase tracking-wider text-[#9c8c69]">
                Credits
              </div>
              <div className="text-xs font-black tabular-nums text-[#e5be6b]">
                {credits.toLocaleString()} CR
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close garage"
              className="flex h-8 w-8 items-center justify-center rounded border border-[#3a424f] bg-[#202631] text-[#b4bcc8] transition hover:border-[#b93126] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Live Vehicle Silhouette Preview */}
        <div className="border-b border-[#2b323d] bg-[#0e1218] px-4 py-2">
          <VehiclePreviewArt spec={bike} livery={livery} className="h-14 w-full" />
        </div>

        {/* 8-Icon Mid Navigation Bar */}
        <div className="grid grid-cols-4 border-b border-[#2b323d] bg-[#151a22] sm:grid-cols-8">
          {GARAGE_TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`flex flex-col items-center justify-center gap-0.5 border-b-2 px-1 py-2 text-[9px] font-bold tracking-wide transition ${
                  active
                    ? 'border-[#d49428] bg-[#1f2632] text-[#e5be6b]'
                    : 'border-transparent text-[#8b95a5] hover:bg-[#1a202a] hover:text-[#d8dee6]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="apex-scroll flex-1 space-y-4 overflow-y-auto p-4">
          {/* ===== TAB 1: PAINT & DECALS ===== */}
          {tab === 'paint' && (
            <>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                    <Paintbrush className="h-3.5 w-3.5 text-[#d49428]" /> Fairing Color
                  </span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-[#c9d0da]">
                    <span className="tabular-nums uppercase">{livery.primaryColor}</span>
                    <input
                      type="color"
                      value={livery.primaryColor}
                      onChange={(e) => update({ primaryColor: e.target.value })}
                      className="h-5 w-6 cursor-pointer rounded border border-[#465061] bg-transparent p-0"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {PAINT_SWATCHES.map((s) => {
                    const active = livery.primaryColor.toLowerCase() === s.hex.toLowerCase();
                    return (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => update({ primaryColor: s.hex })}
                        title={s.name}
                        className={`flex h-9 items-center justify-center rounded border transition ${
                          active
                            ? 'border-[#e5be6b] ring-1 ring-[#e5be6b]'
                            : 'border-[#3a424f] hover:border-[#6e798c]'
                        }`}
                        style={{ backgroundColor: s.hex }}
                      >
                        {active && (
                          <Check
                            className="h-3.5 w-3.5 drop-shadow"
                            style={{ color: s.hex === '#d8dbe0' ? '#11151b' : '#f8fafc' }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                    <Sparkles className="h-3.5 w-3.5 text-[#d49428]" /> Decal Stripe
                  </span>
                  <span className="text-[10px] tabular-nums uppercase text-[#8f99a8]">
                    {livery.accentColor}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {ACCENT_SWATCHES.map((s) => {
                    const active = livery.accentColor.toLowerCase() === s.hex.toLowerCase();
                    return (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => update({ accentColor: s.hex })}
                        title={s.name}
                        className={`flex h-8 items-center justify-center rounded border transition ${
                          active
                            ? 'border-[#e5be6b] ring-1 ring-[#e5be6b]'
                            : 'border-[#3a424f] hover:border-[#6e798c]'
                        }`}
                        style={{ backgroundColor: s.hex }}
                      >
                        {active && (
                          <Check
                            className="h-3 w-3"
                            style={{
                              color:
                                s.hex === '#d1d5db' || s.hex === '#d49428'
                                  ? '#11151b'
                                  : '#f8fafc',
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                  <Layers className="h-3.5 w-3.5 text-[#d49428]" /> Pattern Style
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DECAL_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = livery.decalStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update({ decalStyle: opt.id })}
                        className={`flex items-center gap-2 rounded border px-3 py-2 text-left text-xs font-bold transition ${
                          active
                            ? 'border-[#d49428] bg-[#221d14] text-[#e5be6b]'
                            : 'border-[#313844] bg-[#171c24] text-[#a6b0bf] hover:border-[#535e70]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(['matte', 'gloss'] as PaintFinish[]).map((f) => {
                  const active = livery.finish === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => update({ finish: f })}
                      className={`rounded border py-2 text-xs font-bold transition ${
                        active
                          ? 'border-[#d49428] bg-[#221d14] text-[#e5be6b]'
                          : 'border-[#313844] bg-[#171c24] text-[#98a2b3] hover:border-[#535e70]'
                      }`}
                    >
                      {f === 'matte' ? 'Satin Matte' : 'Clear Gloss'}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* ===== TAB 2: NEPALI RIDER CHARACTERS ===== */}
          {tab === 'rider' && (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                <User className="h-3.5 w-3.5 text-[#d49428]" /> Choose Nepali Rider
              </div>
              <div className="grid grid-cols-2 gap-2">
                {RIDER_PRESETS.map((preset) => {
                  const active = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyRiderPreset(preset)}
                      className={`flex flex-col items-start gap-1.5 rounded border p-2.5 text-left transition ${
                        active
                          ? 'border-[#d49428] bg-[#221d14]'
                          : 'border-[#313844] bg-[#171c24] hover:border-[#535e70]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="flex h-6 w-6 items-center justify-center rounded-full border border-white/25"
                            style={{ backgroundColor: preset.skinColor }}
                          >
                            <User className="h-3.5 w-3.5 text-[#1f1612]/80" />
                          </span>
                          <span
                            className="h-4 w-4 rounded-sm border border-white/20"
                            style={{ backgroundColor: preset.scarfColor }}
                            title="Dhaka Scarf"
                          />
                        </div>
                        {active && <Check className="h-3.5 w-3.5 text-[#e5be6b]" />}
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-[#f0f2f5]">{preset.name}</div>
                        <div className="text-[10px] text-[#8d97a8]">{preset.region}</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-1">
                <div className="mb-2 text-[11px] font-bold text-[#c6ced9]">
                  Dhaka / Khata Scarf Color
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {SCARF_SWATCHES.map((s) => {
                    const active = (livery.scarfColor ?? '').toLowerCase() === s.hex.toLowerCase();
                    return (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => update({ scarfColor: s.hex })}
                        title={s.name}
                        className={`flex h-8 items-center justify-center rounded border transition ${
                          active
                            ? 'border-[#e5be6b] ring-1 ring-[#e5be6b]'
                            : 'border-[#3a424f] hover:border-[#6e798c]'
                        }`}
                        style={{ backgroundColor: s.hex }}
                      >
                        {active && (
                          <Check
                            className="h-3 w-3"
                            style={{ color: s.hex === '#e5e0d5' ? '#11151b' : '#f8fafc' }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ===== TAB 3: HELMET SHELL ===== */}
          {tab === 'helmet' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                  <HardHat className="h-3.5 w-3.5 text-[#d49428]" /> Helmet Style
                </div>
                <div className="space-y-1.5">
                  {HELMET_STYLES.map((hs) => {
                    const active = (livery.helmetStyle ?? 'open') === hs.id;
                    return (
                      <button
                        key={hs.id}
                        type="button"
                        onClick={() => update({ helmetStyle: hs.id })}
                        className={`flex w-full items-center justify-between rounded border px-3 py-2.5 text-left transition ${
                          active
                            ? 'border-[#d49428] bg-[#221d14] text-[#f0f2f5]'
                            : 'border-[#313844] bg-[#171c24] text-[#a6b0bf] hover:border-[#535e70]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <HardHat className={`h-4 w-4 ${active ? 'text-[#e5be6b]' : 'text-[#7c8799]'}`} />
                          <div>
                            <div className="text-xs font-bold">{hs.label}</div>
                            <div className="text-[10px] text-[#838e9f]">{hs.desc}</div>
                          </div>
                        </div>
                        {active && <Check className="h-4 w-4 text-[#e5be6b]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[11px] font-bold text-[#c6ced9]">Helmet Paint</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {PAINT_SWATCHES.map((s) => {
                    const cur = (livery.helmetColor ?? livery.primaryColor).toLowerCase();
                    const active = cur === s.hex.toLowerCase();
                    return (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => update({ helmetColor: s.hex })}
                        title={s.name}
                        className={`flex h-9 items-center justify-center rounded border transition ${
                          active
                            ? 'border-[#e5be6b] ring-1 ring-[#e5be6b]'
                            : 'border-[#3a424f] hover:border-[#6e798c]'
                        }`}
                        style={{ backgroundColor: s.hex }}
                      >
                        {active && (
                          <Check
                            className="h-3.5 w-3.5"
                            style={{ color: s.hex === '#d8dbe0' ? '#11151b' : '#f8fafc' }}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ===== TAB 4: VISOR TINT ===== */}
          {tab === 'visor' && (
            <div className="space-y-2">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                <Glasses className="h-3.5 w-3.5 text-[#d49428]" /> Visor Tint
              </div>
              {VISOR_OPTIONS.map((v) => {
                const Icon = v.icon;
                const active = livery.visorTint === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => update({ visorTint: v.id })}
                    className={`flex w-full items-center justify-between rounded border px-3 py-2.5 text-left transition ${
                      active
                        ? 'border-[#d49428] bg-[#221d14] text-[#f0f2f5]'
                        : 'border-[#313844] bg-[#171c24] text-[#a0aab8] hover:border-[#535e70]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-8 w-10 items-center justify-center rounded border border-white/30"
                        style={{ backgroundColor: v.swatch }}
                      >
                        <Icon
                          className="h-4 w-4"
                          style={{ color: v.id === 'clear' ? '#1c2430' : '#f8fafc' }}
                        />
                      </span>
                      <div>
                        <div className="text-xs font-bold">{v.label}</div>
                        <div className="text-[10px] text-[#838e9f]">{v.desc}</div>
                      </div>
                    </div>
                    {active && <Check className="h-4 w-4 text-[#e5be6b]" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* ===== TAB 5: CHASSIS FRAME & RACKS ===== */}
          {tab === 'frame' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                  <Layers className="h-3.5 w-3.5 text-[#d49428]" /> Chassis Frame Finish
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FRAME_SWATCHES.map((f) => {
                    const active = livery.frameColor.toLowerCase() === f.hex.toLowerCase();
                    return (
                      <button
                        key={f.hex}
                        type="button"
                        onClick={() => update({ frameColor: f.hex })}
                        className={`flex items-center gap-2 rounded border px-2.5 py-2 text-left text-xs font-semibold transition ${
                          active
                            ? 'border-[#d49428] bg-[#221d14] text-[#f0f2f5]'
                            : 'border-[#313844] bg-[#171c24] text-[#a0aab8] hover:border-[#535e70]'
                        }`}
                      >
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/25"
                          style={{ backgroundColor: f.hex }}
                        >
                          <Layers className="h-3 w-3 text-white/80" />
                        </span>
                        <span className="truncate">{f.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded border border-[#313844] bg-[#171c24] px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Briefcase className="h-4 w-4 text-[#d49428]" />
                  <div>
                    <div className="text-xs font-bold text-[#f0f2f5]">Pannier Boxes</div>
                    <div className="text-[10px] text-[#7e8899]">Aluminum side luggage racks</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => update({ panniers: !livery.panniers })}
                  className={`rounded border px-3 py-1 text-[10px] font-bold transition ${
                    livery.panniers
                      ? 'border-[#d49428] bg-[#221d14] text-[#e5be6b]'
                      : 'border-[#3a424f] bg-[#12161d] text-[#7e8899]'
                  }`}
                >
                  {livery.panniers ? 'Mounted' : 'Removed'}
                </button>
              </div>
            </div>
          )}

          {/* ===== TAB 6: WHEELS & RIMS ===== */}
          {tab === 'wheels' && (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                <CircleDot className="h-3.5 w-3.5 text-[#d49428]" /> Wheel &amp; Rim Alloy
              </div>
              <div className="grid grid-cols-2 gap-2">
                {RIM_SWATCHES.map((r) => {
                  const active = livery.rimColor.toLowerCase() === r.hex.toLowerCase();
                  return (
                    <button
                      key={r.hex}
                      type="button"
                      onClick={() => update({ rimColor: r.hex })}
                      className={`flex flex-col items-center justify-center gap-2 rounded border p-3 transition ${
                        active
                          ? 'border-[#d49428] bg-[#221d14] text-[#f0f2f5]'
                          : 'border-[#313844] bg-[#171c24] text-[#a0aab8] hover:border-[#535e70]'
                      }`}
                    >
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/30"
                        style={{ backgroundColor: r.hex }}
                      >
                        <CircleDot
                          className="h-5 w-5"
                          style={{ color: r.hex === '#1c1f24' ? '#9aa3b2' : '#181c22' }}
                        />
                      </span>
                      <span className="text-xs font-bold">{r.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===== TAB 7: GLOVES & SUIT ===== */}
          {tab === 'gloves' && (
            <div className="space-y-4">
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                  <Hand className="h-3.5 w-3.5 text-[#d49428]" /> Riding Gloves
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {GLOVE_SWATCHES.map((g) => {
                    const cur = (livery.gloveColor ?? '#1a1d22').toLowerCase();
                    const active = cur === g.hex.toLowerCase();
                    return (
                      <button
                        key={g.hex}
                        type="button"
                        onClick={() => update({ gloveColor: g.hex })}
                        className={`flex items-center gap-2 rounded border px-2.5 py-2 text-left text-xs font-semibold transition ${
                          active
                            ? 'border-[#d49428] bg-[#221d14] text-[#f0f2f5]'
                            : 'border-[#313844] bg-[#171c24] text-[#a0aab8] hover:border-[#535e70]'
                        }`}
                      >
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-white/25"
                          style={{ backgroundColor: g.hex }}
                        >
                          <Hand className="h-3 w-3 text-white/90" />
                        </span>
                        <span className="truncate">{g.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                  <Shield className="h-3.5 w-3.5 text-[#d49428]" /> Jacket &amp; Suit
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {RIDER_SUIT_SWATCHES.map((s) => {
                    const cur = (livery.riderSuitColor ?? '#1f2329').toLowerCase();
                    const active = cur === s.hex.toLowerCase();
                    return (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => update({ riderSuitColor: s.hex })}
                        title={s.name}
                        className={`flex h-8 items-center justify-center rounded border transition ${
                          active
                            ? 'border-[#e5be6b] ring-1 ring-[#e5be6b]'
                            : 'border-[#3a424f] hover:border-[#6e798c]'
                        }`}
                        style={{ backgroundColor: s.hex }}
                      >
                        {active && <Check className="h-3 w-3 text-[#f8fafc]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ===== TAB 8: TUNE, EXHAUST, PLATE & UPGRADES ===== */}
          {tab === 'tune' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-[#9aa3b2]">
                    <Hash className="h-3 w-3 text-[#d49428]" /> Plate (01–99)
                  </div>
                  <input
                    type="text"
                    maxLength={2}
                    value={livery.numberPlate ?? '07'}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                      update({ numberPlate: clean || '07' });
                    }}
                    className="w-full rounded border border-[#3a424f] bg-[#171c24] px-2 py-1.5 text-center text-base font-black tabular-nums text-[#f0f2f5] focus:border-[#d49428] focus:outline-none"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center gap-1 text-[10px] font-bold text-[#9aa3b2]">
                    <Flame className="h-3 w-3 text-[#d49428]" /> Exhaust
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {EXHAUST_OPTIONS.map((ex) => {
                      const active = (livery.exhaustStyle ?? 'rally') === ex.id;
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => update({ exhaustStyle: ex.id })}
                          className={`rounded border py-1.5 text-[9px] font-bold transition ${
                            active
                              ? 'border-[#d49428] bg-[#221d14] text-[#e5be6b]'
                              : 'border-[#313844] bg-[#171c24] text-[#98a2b3]'
                          }`}
                        >
                          {ex.label.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded border border-[#313844] bg-[#171c24] p-3">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-[#cfd5de]">Final Drive Ratio</span>
                  <span className="tabular-nums text-[#e5be6b]">{finalDrive.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.85}
                  max={1.15}
                  step={0.01}
                  value={finalDrive}
                  onChange={(e) => update({ finalDrive: parseFloat(e.target.value) })}
                  className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-sm bg-[#2b323e] accent-[#d49428]"
                />
                <div className="mt-1 flex justify-between text-[9px] text-[#7e8899]">
                  <span>Climb Accel</span>
                  <span>Top Speed</span>
                </div>
              </div>

              <div className="rounded border border-[#313844] bg-[#171c24] p-3">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-[#cfd5de]">Suspension Stiffness</span>
                  <span className="tabular-nums text-[#e5be6b]">{Math.round(suspStiff * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.3}
                  step={0.02}
                  value={suspStiff}
                  onChange={(e) => update({ suspensionStiffness: parseFloat(e.target.value) })}
                  className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-sm bg-[#2b323e] accent-[#d49428]"
                />
              </div>

              <div className="space-y-2 border-t border-[#262d38] pt-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#c6ced9]">
                  <Wrench className="h-3.5 w-3.5 text-[#d49428]" /> Performance Upgrades
                </div>
                {upgradeSpecs.map((spec) => {
                  const level = upgrades[spec.key];
                  const maxed = level >= 3;
                  const cost = maxed ? 0 : UPGRADE_COSTS[level];
                  const canAfford = !maxed && credits >= cost;
                  const Icon = spec.icon;
                  return (
                    <div
                      key={spec.key}
                      className="rounded border border-[#313844] bg-[#171c24] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-[#d49428]" />
                          <div>
                            <div className="text-xs font-bold text-[#f0f2f5]">{spec.label}</div>
                            <div className="text-[10px] text-[#838e9f]">{spec.detail}</div>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold tabular-nums text-[#e5be6b]">
                          {spec.metric}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-1">
                        {[0, 1, 2].map((pip) => (
                          <div
                            key={pip}
                            className={`h-1.5 flex-1 rounded-sm ${
                              pip < level ? 'bg-[#d49428]' : 'bg-[#2a313d]'
                            }`}
                          />
                        ))}
                        <span className="ml-1 text-[9px] font-bold tabular-nums text-[#9aa3b2]">
                          LV {level}/3
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={maxed || !canAfford}
                        onClick={() => onBuyUpgrade(spec.key, cost)}
                        className={`mt-2 w-full rounded border py-1 text-[10px] font-bold transition ${
                          maxed
                            ? 'border-[#2f3b33] bg-[#17211a] text-[#6fa882]'
                            : canAfford
                            ? 'border-[#c48721] bg-[#a92d22] text-white hover:bg-[#c03529]'
                            : 'cursor-not-allowed border-[#2d333d] bg-[#1d222b] text-[#677282]'
                        }`}
                      >
                        {maxed ? 'Max Installed' : `Upgrade LV ${level + 1} · ${cost} CR`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#2b323d] bg-[#151a22] px-4 py-3">
          <button
            type="button"
            onClick={resetLivery}
            className="flex items-center gap-1.5 rounded border border-[#3a424f] bg-[#1c222b] px-3 py-2 text-[11px] font-semibold text-[#adb6c4] transition hover:border-[#667285] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#c98b24] bg-[#d49428] px-5 py-2 text-xs font-black uppercase tracking-wider text-[#12161d] transition hover:brightness-110"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
