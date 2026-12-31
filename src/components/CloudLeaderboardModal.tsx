import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  Flame,
  Gauge,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { CITY_BY_ID, type RaceStage } from '../data/nepalCities';
import {
  fetchStageLeaderboard,
  fetchTopRiders,
  signInWithGoogle,
  signOutRider,
  type CloudLeaderboardEntry,
  type CloudPublicRider,
} from '../lib/cloudSync';

interface CloudLeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  currentStage: RaceStage;
  activeChallengeName: string | null;
  onChallengeRival: (entry: CloudLeaderboardEntry) => void;
  onClearChallenge: () => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  const hundredths = Math.floor((s - Math.floor(s)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}.${String(
    hundredths
  ).padStart(2, '0')}`;
}

export function CloudLeaderboardModal({
  isOpen,
  onClose,
  user,
  currentStage,
  activeChallengeName,
  onChallengeRival,
  onClearChallenge,
}: CloudLeaderboardModalProps) {
  const [tab, setTab] = useState<'stage' | 'riders'>('stage');
  const [stageRows, setStageRows] = useState<CloudLeaderboardEntry[]>([]);
  const [topRiders, setTopRiders] = useState<CloudPublicRider[]>([]);
  const [loading, setLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [lb, riders] = await Promise.all([
        fetchStageLeaderboard(currentStage.id),
        fetchTopRiders(),
      ]);
      setStageRows(lb);
      setTopRiders(riders);
    } catch (err) {
      console.error('Cloud leaderboard load error:', err);
      setErrorMsg(
        'Cloud rankings are temporarily unavailable or still building indexes. Try refreshing shortly.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, currentStage.id]);

  useEffect(() => {
    if (isOpen && user) {
      loadData();
    }
  }, [isOpen, user, loadData]);

  if (!isOpen) return null;

  const originName = CITY_BY_ID[currentStage.originId]?.name ?? currentStage.originId;
  const destName = CITY_BY_ID[currentStage.destinationId]?.name ?? currentStage.destinationId;

  const handleSignIn = async () => {
    setAuthBusy(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google sign-in failed:', err);
      setErrorMsg('Sign-in was cancelled or blocked. Please allow the sign-in popup and try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setErrorMsg(null);
    try {
      await signOutRider();
      setStageRows([]);
      setTopRiders([]);
    } catch (err) {
      console.error('Sign-out failed:', err);
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080b10]/90 p-4">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#3a424f] bg-[#12161d] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2b323f] bg-[#161b24] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Cloud className="h-5 w-5 text-[#66b3ff]" />
            <div>
              <h2 className="text-sm font-black uppercase tracking-[0.14em] text-[#f2f4f7]">
                Cloud Standings &amp; Rivals
              </h2>
              <p className="text-[11px] text-[#8d97a8]">
                {originName} → {destName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                aria-label="Refresh leaderboard"
                className="flex h-8 w-8 items-center justify-center rounded border border-[#3a424f] bg-[#12161d] text-[#c8cfd9] hover:border-[#66b3ff] hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cloud hub"
              className="flex h-8 w-8 items-center justify-center rounded border border-[#3a424f] bg-[#12161d] text-[#c8cfd9] hover:border-[#b93126] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Account Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262c38] bg-[#0f1319] px-5 py-2.5">
          {user ? (
            <>
              <div className="flex items-center gap-2 text-xs">
                <ShieldCheck className="h-4 w-4 text-[#74d69c]" />
                <span className="font-bold text-[#f0f2f5]">
                  {user.displayName || user.email?.split('@')[0] || 'Nepal Rider'}
                </span>
                <span className="rounded-sm border border-[#2c4d39] bg-[#14251c] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#8fd1a6]">
                  Cloud Sync On
                </span>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="flex items-center gap-1.5 rounded border border-[#3a424f] bg-[#171c24] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#b7c0ce] hover:border-[#b93126] hover:text-white"
              >
                <LogOut className="h-3 w-3" /> Sign Out
              </button>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#9ca6b6]">
                Sign in to sync your best times, track global riders, and challenge ghost paces.
              </span>
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="flex items-center gap-1.5 rounded border border-[#4d88c4] bg-[#1a3450] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider text-[#d9ecff] transition hover:bg-[#234569] disabled:opacity-60"
              >
                <LogIn className="h-3.5 w-3.5" />
                {authBusy ? 'Connecting...' : 'Sign In With Google'}
              </button>
            </div>
          )}
        </div>

        {/* Active Challenge Banner */}
        {activeChallengeName && (
          <div className="flex items-center justify-between border-b border-[#5e4822] bg-[#241b10] px-5 py-2 text-xs">
            <span className="flex items-center gap-2 font-bold text-[#f2cd7c]">
              <Swords className="h-3.5 w-3.5" />
              Active Ghost Challenge: VS {activeChallengeName}
            </span>
            <button
              type="button"
              onClick={onClearChallenge}
              className="text-[10px] font-bold uppercase tracking-wider text-[#d4a85d] underline hover:text-white"
            >
              Clear
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 border-b border-[#262c38] bg-[#141820] px-5 pt-2.5">
          <button
            type="button"
            onClick={() => setTab('stage')}
            className={`flex items-center gap-1.5 rounded-t border border-b-0 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider transition ${
              tab === 'stage'
                ? 'border-[#3a424f] bg-[#12161d] text-[#e5be6b]'
                : 'border-transparent text-[#8b95a5] hover:text-[#f0f2f5]'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" /> Stage Leaderboard
          </button>
          <button
            type="button"
            onClick={() => setTab('riders')}
            className={`flex items-center gap-1.5 rounded-t border border-b-0 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider transition ${
              tab === 'riders'
                ? 'border-[#3a424f] bg-[#12161d] text-[#66b3ff]'
                : 'border-transparent text-[#8b95a5] hover:text-[#f0f2f5]'
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Top Riders
          </button>
        </div>

        {/* Body */}
        <div className="apex-scroll flex-1 overflow-y-auto p-5">
          {errorMsg && (
            <div className="mb-3 rounded border border-[#75322c] bg-[#2a1614] px-3 py-2 text-xs text-[#f2a8a2]">
              {errorMsg}
            </div>
          )}

          {!user ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Cloud className="h-10 w-10 text-[#3c4d63]" />
              <h3 className="mt-3 text-sm font-bold text-[#e6eaf0]">
                Cloud Rankings Require Sign-In
              </h3>
              <p className="mt-1 max-w-sm text-xs text-[#8d97a8]">
                Connect with Google to post verified Nepal stage times, inspect top riders&apos;
                machines and speeds, and race directly against their pace as a live 3D ghost rival.
              </p>
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="mt-5 flex items-center gap-2 rounded border border-[#4d88c4] bg-[#1a3450] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white hover:bg-[#234569]"
              >
                <LogIn className="h-4 w-4" /> Sign In With Google
              </button>
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-xs text-[#8e98a8]">
              Syncing live standings from cloud...
            </div>
          ) : tab === 'stage' ? (
            stageRows.length === 0 ? (
              <div className="py-12 text-center">
                <Trophy className="mx-auto h-9 w-9 text-[#3c4452]" />
                <p className="mt-3 text-sm font-bold text-[#e2e7ee]">
                  No Cloud Times Posted For This Stage Yet
                </p>
                <p className="mt-1 text-xs text-[#8d97a8]">
                  Finish a race on {originName} → {destName} to set the opening benchmark!
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {stageRows.map((row, idx) => {
                  const isMe = row.uid === user.uid;
                  return (
                    <div
                      key={row.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
                        isMe
                          ? 'border-[#5e4822] bg-[#211a10]'
                          : 'border-[#272e3a] bg-[#161b24]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-6 text-center text-xs font-black tabular-nums ${
                            idx === 0
                              ? 'text-[#f2cd7c]'
                              : idx === 1
                              ? 'text-[#d0d7e2]'
                              : idx === 2
                              ? 'text-[#c9956b]'
                              : 'text-[#7b8596]'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/30"
                          style={{ backgroundColor: row.primaryColor }}
                        />
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-[#f0f2f5]">
                            <span>{row.displayName}</span>
                            {isMe && (
                              <span className="rounded-sm bg-[#3a2d18] px-1 text-[9px] font-bold uppercase text-[#e5be6b]">
                                You
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-[#8d97a8]">
                            <span>{row.bikeName}</span>
                            <span>·</span>
                            <span className="uppercase">{row.difficulty}</span>
                            <span>·</span>
                            <span className="tabular-nums">{row.topSpeedKmh} km/h</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="text-right">
                          <div className="text-sm font-black tabular-nums text-[#f2f4f7]">
                            {formatTime(row.timeSec)}
                          </div>
                          <div className="text-[9px] font-bold uppercase text-[#d49428]">
                            {row.medal !== 'none' ? `${row.medal} medal` : `P${row.position}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onChallengeRival(row);
                            onClose();
                          }}
                          className="flex items-center gap-1 rounded border border-[#c98b24]/70 bg-[#2b1f10] px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#f2cd7c] transition hover:bg-[#3d2c15]"
                        >
                          <Swords className="h-3 w-3" />
                          Challenge
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : topRiders.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#8e98a8]">
              No global rider profiles synced yet. Complete a race to appear on the board!
            </div>
          ) : (
            <div className="space-y-1.5">
              {topRiders.map((rider, idx) => (
                <div
                  key={rider.uid}
                  className="flex items-center justify-between gap-2 rounded border border-[#272e3a] bg-[#161b24] px-3 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 text-center font-black tabular-nums text-[#7b8596]">
                      #{idx + 1}
                    </span>
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/30"
                      style={{ backgroundColor: rider.primaryColor }}
                    />
                    <div>
                      <div className="font-bold text-[#f0f2f5]">
                        {rider.displayName}
                        {rider.uid === user.uid && (
                          <span className="ml-1.5 rounded-sm bg-[#1f344a] px-1 text-[9px] font-bold uppercase text-[#7ec2ff]">
                            You
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#8d97a8]">{rider.bikeName}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] font-bold tabular-nums">
                    <span className="flex items-center gap-1 text-[#e5be6b]">
                      <Flame className="h-3.5 w-3.5" /> {rider.totalWins} Wins
                    </span>
                    <span className="flex items-center gap-1 text-[#8ec8ff]">
                      <Gauge className="h-3.5 w-3.5" /> {rider.bestTopSpeedKmh} km/h
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
