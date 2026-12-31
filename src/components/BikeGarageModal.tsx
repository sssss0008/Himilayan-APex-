import { useState } from 'react';
import {
  Check,
  Gauge,
  Paintbrush,
  RotateCcw,
  Shield,
  Sliders,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  ACCENT_SWATCHES,
  DEFAULT_LIVERIES,
  PAINT_SWATCHES,
  RIDER_SUIT_SWATCHES,
  RIM_SWATCHES,
  type BikeLivery,
  type BikeSpec,
  type BikeUpgrades,
  type DecalStyle,
  type ExhaustStyle,
  type PaintFinish,
  type VisorTint,
} from '../data/nepalCities';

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

const DECAL_OPTIONS: Array<{ id: DecalStyle; label: string; desc: string }> = [
  { id: 'heritage', label: 'Heritage', desc: 'Classic rally stripes' },
  { id: 'dakar', label: 'Expedition', desc: 'Diagonal pass slash' },
  { id: 'chevron', label: 'Apex Chevron', desc: 'Sharp track wedge' },
  { id: 'minimal', label: 'Factory Raw', desc: 'Clean single pinstripe' },
];

const VISOR_OPTIONS: Array<{ id: VisorTint; label: string; swatch: string }> = [
  { id: 'smoke', label: 'Smoke', swatch: '#272c35' },
  { id: 'clear', label: 'Clear', swatch: '#cfd8e3' },
  { id: 'gold', label: 'Iridium Gold', swatch: '#c9932e' },
  { id: 'glacier', label: 'Glacier Blue', swatch: '#5f96b8' },
];

const EXHAUST_OPTIONS: Array<{ id: ExhaustStyle; label: string }> = [
  { id: 'stock', label: 'Stock Pipe' },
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
  const [tab, setTab] = useState<'livery' | 'parts' | 'upgrades'>('livery');

  if (!isOpen) return null;

  const update = (patch: Partial<BikeLivery>) => {
    onChangeLivery({ ...livery, ...patch });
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
      detail: '+8 km/h top speed & faster pull per stage',
      icon: Gauge,
      metric: `${bike.topSpeedKmh + upgrades.engine * 8} km/h`,
    },
    {
      key: 'handling',
      label: 'Suspension & Tyres',
      detail: 'Sharper switchback grip & wet stability',
      icon: Shield,
      metric: `${Math.round((bike.handling + upgrades.handling * 0.08) * 100)} idx`,
    },
    {
      key: 'nitro',
      label: 'Nitro Reservoir',
      detail: '+16 boost capacity & longer crest surge',
      icon: Zap,
      metric: `${bike.nitroCapacity + upgrades.nitro * 16} cap`,
    },
  ];

  const finalDrive = livery.finalDrive ?? 1.0;
  const suspStiff = livery.suspensionStiffness ?? 1.0;

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-stretch justify-end p-3 sm:p-5">
      <div className="pointer-events-auto flex max-h-full w-full max-w-sm flex-col overflow-hidden rounded-lg border border-[#3a424f] bg-[#12161d]/96 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2b323d] bg-[#181d26] px-4 py-3">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#d49428]">
              Pit Garage · {bike.badge}
            </div>
            <h2 className="truncate text-base font-black tracking-wide text-[#f0f2f5]">
              {bike.name}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="rounded border border-[#4a4231] bg-[#1c1a14] px-2.5 py-1 text-right">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#b59c6a]">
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

        {/* Mode Tabs */}
        <div className="grid grid-cols-3 border-b border-[#2b323d] bg-[#151a22]">
          <button
            type="button"
            onClick={() => setTab('livery')}
            className={`flex items-center justify-center gap-1 border-b-2 py-2.5 text-[10px] font-bold uppercase tracking-wider transition ${
              tab === 'livery'
                ? 'border-[#d49428] bg-[#1b212b] text-[#f0f2f5]'
                : 'border-transparent text-[#8892a2] hover:text-[#cbd2dc]'
            }`}
          >
            <Paintbrush className="h-3.5 w-3.5" />
            Paint
          </button>
          <button
            type="button"
            onClick={() => setTab('parts')}
            className={`flex items-center justify-center gap-1 border-b-2 py-2.5 text-[10px] font-bold uppercase tracking-wider transition ${
              tab === 'parts'
                ? 'border-[#d49428] bg-[#1b212b] text-[#f0f2f5]'
                : 'border-transparent text-[#8892a2] hover:text-[#cbd2dc]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Parts &amp; Tune
          </button>
          <button
            type="button"
            onClick={() => setTab('upgrades')}
            className={`flex items-center justify-center gap-1 border-b-2 py-2.5 text-[10px] font-bold uppercase tracking-wider transition ${
              tab === 'upgrades'
                ? 'border-[#d49428] bg-[#1b212b] text-[#f0f2f5]'
                : 'border-transparent text-[#8892a2] hover:text-[#cbd2dc]'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            Upgrades
          </button>
        </div>

        {/* Body */}
        <div className="apex-scroll flex-1 space-y-4 overflow-y-auto p-4">
          {tab === 'livery' && (
            <>
              {/* Primary Paint */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa3b2]">
                    Primary Fairing Paint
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

              {/* Accent / Decal Stripe */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa3b2]">
                    Decal Stripe Accent
                  </span>
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-[#c9d0da]">
                    <span className="tabular-nums uppercase">{livery.accentColor}</span>
                    <input
                      type="color"
                      value={livery.accentColor}
                      onChange={(e) => update({ accentColor: e.target.value })}
                      className="h-5 w-6 cursor-pointer rounded border border-[#465061] bg-transparent p-0"
                    />
                  </label>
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

              {/* Rider Suit Color */}
              <div>
                <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa3b2]">
                  Rider Suit / Jacket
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

              {/* Decal Graphic Style */}
              <div>
                <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa3b2]">
                  Decal Pattern
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DECAL_OPTIONS.map((opt) => {
                    const active = livery.decalStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update({ decalStyle: opt.id })}
                        className={`rounded border px-2.5 py-2 text-left transition ${
                          active
                            ? 'border-[#d49428] bg-[#221d14] text-[#f4f6f8]'
                            : 'border-[#313844] bg-[#171c24] text-[#a6b0bf] hover:border-[#535e70]'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className="text-[10px] text-[#7e8899]">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Paint Finish */}
              <div>
                <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa3b2]">
                  Surface Finish
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['matte', 'gloss'] as PaintFinish[]).map((f) => {
                    const active = livery.finish === f;
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => update({ finish: f })}
                        className={`rounded border py-2 text-xs font-bold uppercase tracking-wider transition ${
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
              </div>

              {/* Rim & Visor */}
              <div>
                <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa3b2]">
                  Wheel Rim Finish
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {RIM_SWATCHES.map((r) => {
                    const active = livery.rimColor.toLowerCase() === r.hex.toLowerCase();
                    return (
                      <button
                        key={r.hex}
                        type="button"
                        onClick={() => update({ rimColor: r.hex })}
                        className={`flex items-center gap-2 rounded border px-2.5 py-1.5 text-left text-[11px] font-semibold transition ${
                          active
                            ? 'border-[#d49428] bg-[#221d14] text-[#f0f2f5]'
                            : 'border-[#313844] bg-[#171c24] text-[#a0aab8] hover:border-[#535e70]'
                        }`}
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-white/25"
                          style={{ backgroundColor: r.hex }}
                        />
                        <span className="truncate">{r.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa3b2]">
                  Helmet Visor Tint
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {VISOR_OPTIONS.map((v) => {
                    const active = livery.visorTint === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => update({ visorTint: v.id })}
                        className={`flex items-center gap-2 rounded border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                          active
                            ? 'border-[#d49428] bg-[#221d14] text-[#f0f2f5]'
                            : 'border-[#313844] bg-[#171c24] text-[#a0aab8] hover:border-[#535e70]'
                        }`}
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded border border-white/30"
                          style={{ backgroundColor: v.swatch }}
                        />
                        <span>{v.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'parts' && (
            <div className="space-y-4">
              {/* Racing Number Plate */}
              <div>
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa3b2]">
                  Racing Number Plate (01–99)
                </div>
                <input
                  type="text"
                  maxLength={2}
                  value={livery.numberPlate ?? '07'}
                  onChange={(e) => {
                    const clean = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                    update({ numberPlate: clean || '07' });
                  }}
                  className="w-full rounded border border-[#3a424f] bg-[#171c24] px-3 py-2 text-center text-lg font-black tracking-[0.2em] tabular-nums text-[#f0f2f5] focus:border-[#d49428] focus:outline-none"
                />
              </div>

              {/* Exhaust Style */}
              <div>
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9aa3b2]">
                  Exhaust Configuration
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {EXHAUST_OPTIONS.map((ex) => {
                    const active = (livery.exhaustStyle ?? 'rally') === ex.id;
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => update({ exhaustStyle: ex.id })}
                        className={`rounded border py-2 text-[10px] font-bold uppercase tracking-wider transition ${
                          active
                            ? 'border-[#d49428] bg-[#221d14] text-[#e5be6b]'
                            : 'border-[#313844] bg-[#171c24] text-[#98a2b3] hover:border-[#535e70]'
                        }`}
                      >
                        {ex.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Touring Pannier Racks */}
              <div className="flex items-center justify-between rounded border border-[#313844] bg-[#171c24] px-3 py-2.5">
                <div>
                  <div className="text-xs font-bold text-[#f0f2f5]">Aluminum Pannier Boxes</div>
                  <div className="text-[10px] text-[#7e8899]">Expedition side racks on rear frame</div>
                </div>
                <button
                  type="button"
                  onClick={() => update({ panniers: !livery.panniers })}
                  className={`rounded border px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                    livery.panniers
                      ? 'border-[#d49428] bg-[#221d14] text-[#e5be6b]'
                      : 'border-[#3a424f] bg-[#12161d] text-[#7e8899]'
                  }`}
                >
                  {livery.panniers ? 'Mounted' : 'Removed'}
                </button>
              </div>

              {/* Final Drive Gearing Slider */}
              <div className="rounded border border-[#313844] bg-[#171c24] p-3">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="uppercase tracking-wider text-[#cfd5de]">Final Drive Ratio</span>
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
                  <span>Highway Top Speed</span>
                </div>
              </div>

              {/* Suspension Stiffness Slider */}
              <div className="rounded border border-[#313844] bg-[#171c24] p-3">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="uppercase tracking-wider text-[#cfd5de]">Suspension Stiffness</span>
                  <span className="tabular-nums text-[#e5be6b]">
                    {Math.round(suspStiff * 100)}%
                  </span>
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
                <div className="mt-1 flex justify-between text-[9px] text-[#7e8899]">
                  <span>Soft (Rough Trail)</span>
                  <span>Stiff (Fast Switchback)</span>
                </div>
              </div>
            </div>
          )}

          {tab === 'upgrades' && (
            <div className="space-y-3">
              <p className="text-[11px] leading-relaxed text-[#95a0b2]">
                Earn credits from stages, Daily Challenges, Tour medals, and overtakes. Upgrades install permanently on {bike.name}.
              </p>
              {upgradeSpecs.map((spec) => {
                const level = upgrades[spec.key];
                const maxed = level >= 3;
                const cost = maxed ? 0 : UPGRADE_COSTS[level];
                const canAfford = !maxed && credits >= cost;
                const Icon = spec.icon;
                return (
                  <div
                    key={spec.key}
                    className="rounded border border-[#313844] bg-[#171c24] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded border border-[#3b4452] bg-[#1f2631] text-[#d49428]">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[#f0f2f5]">{spec.label}</div>
                          <div className="text-[10px] text-[#838e9f]">{spec.detail}</div>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-bold tabular-nums text-[#e5be6b]">
                        {spec.metric}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-1.5">
                      {[0, 1, 2].map((pip) => (
                        <div
                          key={pip}
                          className={`h-2 flex-1 rounded-sm ${
                            pip < level ? 'bg-[#d49428]' : 'bg-[#2a313d]'
                          }`}
                        />
                      ))}
                      <span className="ml-1 text-[10px] font-bold tabular-nums text-[#9aa3b2]">
                        LV {level}/3
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={maxed || !canAfford}
                      onClick={() => onBuyUpgrade(spec.key, cost)}
                      className={`mt-2.5 w-full rounded border py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
                        maxed
                          ? 'border-[#2f3b33] bg-[#17211a] text-[#6fa882]'
                          : canAfford
                          ? 'border-[#c48721] bg-[#a92d22] text-white hover:bg-[#c03529]'
                          : 'cursor-not-allowed border-[#2d333d] bg-[#1d222b] text-[#677282]'
                      }`}
                    >
                      {maxed ? 'Max Stage Installed' : `Install Stage ${level + 1} · ${cost} CR`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[#2b323d] bg-[#151a22] px-4 py-3">
          {tab !== 'upgrades' ? (
            <button
              type="button"
              onClick={resetLivery}
              className="flex items-center gap-1.5 rounded border border-[#3a424f] bg-[#1c222b] px-3 py-2 text-[11px] font-semibold text-[#adb6c4] transition hover:border-[#667285] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>
          ) : (
            <div className="text-[10px] uppercase tracking-wider text-[#7e8899]">
              Saved Automatically
            </div>
          )}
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
