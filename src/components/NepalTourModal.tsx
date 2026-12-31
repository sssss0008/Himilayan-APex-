import { Award, Calendar, CheckCircle2, Flag, Medal, Trophy, X } from 'lucide-react';
import {
  BIKE_FLEET,
  CITY_BY_ID,
  TOUR_CHAMPIONSHIP,
  type DailyChallenge,
  type MedalTier,
  type RaceStage,
  type StageRecord,
  type WeatherOverride,
} from '../data/nepalCities';

interface NepalTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  records: Record<string, StageRecord>;
  dailyChallenge: DailyChallenge;
  dailyCompleted: boolean;
  onStartTourStage: (stage: RaceStage, weatherOverride?: WeatherOverride) => void;
  onStartDaily: (challenge: DailyChallenge) => void;
}

const MEDAL_STYLE: Record<MedalTier, { label: string; cls: string }> = {
  gold: { label: 'GOLD', cls: 'border-[#c9973e] bg-[#2a2110] text-[#f2ce7e]' },
  silver: { label: 'SILVER', cls: 'border-[#8f99a8] bg-[#1e232b] text-[#d5dce6]' },
  bronze: { label: 'BRONZE', cls: 'border-[#8f5e3e] bg-[#261910] text-[#d9a684]' },
  none: { label: 'UNRUN', cls: 'border-[#2f3744] bg-[#151921] text-[#6e798c]' },
};

const DIVISIONS = ['Terai Plains', 'Mid-Hills', 'High Himalaya'] as const;

export function NepalTourModal({
  isOpen,
  onClose,
  records,
  dailyChallenge,
  dailyCompleted,
  onStartTourStage,
  onStartDaily,
}: NepalTourModalProps) {
  if (!isOpen) return null;

  const goldCount = TOUR_CHAMPIONSHIP.filter((ev) => records[ev.id]?.medal === 'gold').length;
  const clearedCount = TOUR_CHAMPIONSHIP.filter(
    (ev) => records[ev.id]?.medal && records[ev.id]?.medal !== 'none'
  ).length;
  const lockedBike = BIKE_FLEET.find((b) => b.id === dailyChallenge.lockedBikeId) ?? BIKE_FLEET[0];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090c10]/92 p-3 sm:p-5">
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#3a424f] bg-[#101318] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2b323d] bg-[#161a22] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded border border-[#c98b24]/60 bg-[#241d12] text-[#e5be6b]">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-black uppercase tracking-[0.14em] text-[#f0f2f5] sm:text-base">
                24-City Nepal Tour &amp; Daily Challenge
              </h2>
              <p className="text-[11px] text-[#8e98a8] tabular-nums">
                Cleared {clearedCount}/{TOUR_CHAMPIONSHIP.length} Stages · Gold Medals: {goldCount}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tour"
            className="flex h-8 w-8 items-center justify-center rounded border border-[#3a424f] bg-[#1e242e] text-[#b4bcc8] transition hover:border-[#b93126] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="apex-scroll flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* Featured Daily Challenge Banner */}
          <div className="rounded-lg border border-[#c98b24]/60 bg-[#1a1610] p-4 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e5be6b]">
                  <Calendar className="h-3.5 w-3.5" />
                  Daily Challenge · {dailyChallenge.dateKey}
                  {dailyCompleted && (
                    <span className="flex items-center gap-1 rounded-sm border border-[#3d634a] bg-[#17291e] px-1.5 py-0.5 text-[9px] text-[#8fd1a6]">
                      <CheckCircle2 className="h-2.5 w-2.5" /> Completed
                    </span>
                  )}
                </div>
                <h3 className="mt-1 text-lg font-black text-[#f4f6f8]">{dailyChallenge.title}</h3>
                <p className="mt-0.5 text-xs text-[#b8ab92]">
                  {dailyChallenge.rulesLabel} · Target Time{' '}
                  <span className="font-bold tabular-nums text-[#e5be6b]">
                    {dailyChallenge.targetTimeSec}s
                  </span>{' '}
                  · Restricted Loadout: <span className="font-semibold text-[#f0f2f5]">{lockedBike.name}</span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-[9px] font-bold uppercase text-[#b59c6a]">Bonus Payout</div>
                  <div className="text-base font-black tabular-nums text-[#e5be6b]">
                    +{dailyChallenge.bonusCredits} CR
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onStartDaily(dailyChallenge);
                    onClose();
                  }}
                  className="flex items-center gap-1.5 rounded border border-[#c98b24] bg-[#a92d22] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition hover:bg-[#bf3529]"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {dailyCompleted ? 'Replay Daily' : 'Start Daily'}
                </button>
              </div>
            </div>
          </div>

          {/* 3 Geographical Championship Divisions covering all 24 cities */}
          {DIVISIONS.map((div) => {
            const events = TOUR_CHAMPIONSHIP.filter((e) => e.division === div);
            return (
              <div key={div}>
                <div className="mb-2.5 flex items-center gap-2 border-b border-[#262d38] pb-1.5">
                  <Award className="h-4 w-4 text-[#d49428]" />
                  <h3 className="text-xs font-black uppercase tracking-[0.16em] text-[#d9dfe8]">
                    {div} Division
                  </h3>
                  <span className="text-[10px] text-[#7c8696] tabular-nums">
                    ({events.length} Stages)
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {events.map((ev) => {
                    const orig = CITY_BY_ID[ev.stage.originId];
                    const dest = CITY_BY_ID[ev.stage.destinationId];
                    const rec = records[ev.id];
                    const medal: MedalTier = rec?.medal ?? 'none';
                    const ms = MEDAL_STYLE[medal];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          onStartTourStage(ev.stage, 'live');
                          onClose();
                        }}
                        className="group rounded border border-[#2d3542] bg-[#151921] p-3 text-left transition hover:border-[#d49428] hover:bg-[#1a1f29]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tabular-nums text-[#838e9f]">
                            RD {String(ev.index).padStart(2, '0')} · {ev.stage.mode?.toUpperCase()}
                          </span>
                          <span
                            className={`flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[9px] font-bold ${ms.cls}`}
                          >
                            <Medal className="h-2.5 w-2.5" />
                            {ms.label}
                          </span>
                        </div>
                        <div className="mt-1.5 text-sm font-black text-[#f0f2f5] group-hover:text-[#e5be6b]">
                          {orig?.name} → {dest?.name}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] tabular-nums text-[#8892a2]">
                          <span>Gold ≤ {ev.goldTimeSec}s</span>
                          <span className="text-[#c9973e]">+{ev.rewardCr} CR</span>
                        </div>
                        {rec && (
                          <div className="mt-1 border-t border-[#232933] pt-1 text-[10px] tabular-nums text-[#7e8899]">
                            Best: {rec.bestTimeSec.toFixed(1)}s · {rec.ghost ? 'Ghost Saved' : 'No Ghost'}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
