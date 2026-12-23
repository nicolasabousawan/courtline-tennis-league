import { useMemo, useState } from 'react';
import { ArrowLeftRight, Calendar, Check, RefreshCw, Sparkles, UserX, X } from 'lucide-react';
import type { Match, PairingMode, Player, Week } from '../types/league';
import { generateWeeklyPairings } from '../lib/pairing';
import { PlayerAvatar } from './PlayerAvatar';

interface GenerateWeekModalProps {
  players: Player[];
  weeks: Week[];
  matches: Match[];
  onPublish: (week: Week, matches: Match[]) => Promise<void>;
  onClose: () => void;
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function defaultDates(weeks: Week[]): { start: string; end: string } {
  if (weeks.length === 0) {
    const today = new Date().toISOString().slice(0, 10);
    return { start: today, end: addDays(today, 6) };
  }
  const latest = [...weeks].sort((a, b) => b.weekNumber - a.weekNumber)[0];
  const nextStart = addDays(latest.endDate, 1);
  return { start: nextStart, end: addDays(nextStart, 6) };
}

export function GenerateWeekModal({
  players,
  weeks,
  matches,
  onPublish,
  onClose,
}: GenerateWeekModalProps) {
  const activePlayers = useMemo(() => players.filter((p) => p.active), [players]);
  const nextWeekNumber = useMemo(
    () => (weeks.length === 0 ? 1 : Math.max(...weeks.map((w) => w.weekNumber)) + 1),
    [weeks]
  );

  const initialDates = useMemo(() => defaultDates(weeks), [weeks]);
  const [label, setLabel] = useState(`Week ${nextWeekNumber}`);
  const [startDate, setStartDate] = useState(initialDates.start);
  const [endDate, setEndDate] = useState(initialDates.end);
  const [mode, setMode] = useState<PairingMode>('round_robin');
  const [outIds, setOutIds] = useState<string[]>([]);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 100000));
  const [manualOverrides, setManualOverrides] = useState<{
    pairings: Array<[string, string]>;
    byePlayerId: string | null;
  } | null>(null);
  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  // Historical pair lookup for repeat indicator even after manual swaps
  const priorMeetings = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of matches) {
      const key =
        m.player1Id < m.player2Id
          ? `${m.player1Id}::${m.player2Id}`
          : `${m.player2Id}::${m.player1Id}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [matches]);

  const eligiblePlayers = useMemo(
    () => activePlayers.filter((p) => !outIds.includes(p.id)),
    [activePlayers, outIds]
  );

  const computed = useMemo(
    () => generateWeeklyPairings(eligiblePlayers, weeks, matches, { mode, seed }),
    [eligiblePlayers, weeks, matches, mode, seed]
  );

  const pairings = manualOverrides?.pairings ?? computed.pairings;
  const byePlayerId = manualOverrides ? manualOverrides.byePlayerId : computed.byePlayerId;

  const currentRepeatCount = useMemo(() => {
    let count = 0;
    for (const [a, b] of pairings) {
      const key = a < b ? `${a}::${b}` : `${b}::${a}`;
      if ((priorMeetings.get(key) ?? 0) > 0) count++;
    }
    return count;
  }, [pairings, priorMeetings]);

  const toggleOut = (id: string) => {
    setManualOverrides(null);
    setSelectedSwapId(null);
    setOutIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleReroll = () => {
    setManualOverrides(null);
    setSelectedSwapId(null);
    setSeed((s) => s + 137);
  };

  const handleSwapClick = (clickedId: string) => {
    if (!selectedSwapId) {
      setSelectedSwapId(clickedId);
      return;
    }
    if (selectedSwapId === clickedId) {
      setSelectedSwapId(null);
      return;
    }

    // Swap positions of selectedSwapId and clickedId across pairings & bye slot
    const nextPairings: Array<[string, string]> = pairings.map(([a, b]) => {
      const na = a === selectedSwapId ? clickedId : a === clickedId ? selectedSwapId : a;
      const nb = b === selectedSwapId ? clickedId : b === clickedId ? selectedSwapId : b;
      return [na, nb];
    });
    const nextBye =
      byePlayerId === selectedSwapId
        ? clickedId
        : byePlayerId === clickedId
          ? selectedSwapId
          : byePlayerId;

    setManualOverrides({ pairings: nextPairings, byePlayerId: nextBye });
    setSelectedSwapId(null);
  };

  const handlePublish = async () => {
    if (pairings.length === 0) return;
    setPublishing(true);
    try {
      const weekId = `w-${Date.now()}`;
      const newWeek: Week = {
        id: weekId,
        weekNumber: nextWeekNumber,
        label: label.trim() || `Week ${nextWeekNumber}`,
        startDate,
        endDate,
        byePlayerId,
        outPlayerIds: outIds,
        createdAt: new Date().toISOString(),
      };
      const newMatches: Match[] = pairings.map(([p1, p2], idx) => ({
        id: `m-${Date.now()}-${idx}`,
        weekId,
        player1Id: p1,
        player2Id: p2,
        sets: [],
        winnerId: null,
        status: 'scheduled',
      }));
      await onPublish(newWeek, newMatches);
      onClose();
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B1E17]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gen-week-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div>
            <h2 id="gen-week-title" className="font-display text-lg font-semibold text-[#0F3D2E]">
              Generate Weekly Pairings
            </h2>
            <p className="text-xs text-stone-500">
              Smart matcher avoids repeat opponents and rotates byes fairly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Week Metadata */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">Week Label</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm font-medium outline-none focus:border-[#0F3D2E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#0F3D2E]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-stone-600">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#0F3D2E]"
              />
            </div>
          </div>

          {/* Pairing Strategy */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Pairing Strategy
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setMode('round_robin');
                  setManualOverrides(null);
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  mode === 'round_robin'
                    ? 'border-[#0F3D2E] bg-[#0F3D2E]/5 ring-1 ring-[#0F3D2E]'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <div className="text-sm font-semibold text-stone-900">
                  Pure Round-Robin (No Repeats)
                </div>
                <div className="mt-0.5 text-xs text-stone-500">
                  Randomizes fresh matchups across everyone in the league.
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('skill_balanced');
                  setManualOverrides(null);
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  mode === 'skill_balanced'
                    ? 'border-[#0F3D2E] bg-[#0F3D2E]/5 ring-1 ring-[#0F3D2E]'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <div className="text-sm font-semibold text-stone-900">
                  Skill-Balanced (No Repeats + NTRP)
                </div>
                <div className="mt-0.5 text-xs text-stone-500">
                  Avoids repeats first, then prefers closer NTRP levels.
                </div>
              </button>
            </div>
          </div>

          {/* Weekly Opt-Out / Availability */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Available Players ({eligiblePlayers.length}/{activePlayers.length})
              </span>
              <span className="text-[11px] text-stone-500">Tap a player to mark Out this week</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activePlayers.map((p) => {
                const isOut = outIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleOut(p.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                      isOut
                        ? 'border-stone-200 bg-stone-100 text-stone-400 line-through'
                        : 'border-emerald-200 bg-emerald-50/70 text-[#0F3D2E]'
                    }`}
                  >
                    {isOut ? <UserX className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                    {p.name}
                    <span className="text-[10px] opacity-70">{p.ntrp}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Pairing Preview with Click-to-Swap */}
          <div className="space-y-2.5 rounded-2xl border border-stone-200 bg-[#FAF9F6] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0F3D2E]" />
                <span className="text-sm font-semibold text-stone-900">
                  Preview ({pairings.length} matches)
                </span>
                {currentRepeatCount === 0 ? (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    0 repeats
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    {currentRepeatCount} repeat{currentRepeatCount > 1 ? 's' : ''} (new cycle)
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleReroll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-stone-300 hover:bg-stone-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Shuffle Draw
              </button>
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-stone-500">
              <ArrowLeftRight className="h-3 w-3" />
              {selectedSwapId
                ? `Select another player to swap with ${playerMap.get(selectedSwapId)?.name ?? ''}.`
                : 'Tip: click any two players below to manually swap their matchups.'}
            </p>

            {pairings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 py-6 text-center text-sm text-stone-500">
                Select at least 2 available players to generate matches.
              </div>
            ) : (
              <div className="space-y-2">
                {pairings.map(([id1, id2], idx) => {
                  const p1 = playerMap.get(id1);
                  const p2 = playerMap.get(id2);
                  if (!p1 || !p2) return null;
                  const key = id1 < id2 ? `${id1}::${id2}` : `${id2}::${id1}`;
                  const prior = priorMeetings.get(key) ?? 0;

                  return (
                    <div
                      key={`${id1}-${id2}-${idx}`}
                      className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-stone-200 bg-white p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleSwapClick(p1.id)}
                        className={`flex min-w-0 items-center gap-2 rounded-lg p-1.5 text-left transition ${
                          selectedSwapId === p1.id
                            ? 'bg-[#C6F135]/40 ring-2 ring-[#0F3D2E]'
                            : 'hover:bg-stone-50'
                        }`}
                      >
                        <PlayerAvatar player={p1} size="xs" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-stone-900">
                            {p1.name}
                          </div>
                          <div className="text-[10px] text-stone-500">NTRP {p1.ntrp}</div>
                        </div>
                      </button>

                      <div className="flex flex-col items-center px-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                          vs
                        </span>
                        {prior > 0 && (
                          <span className="mt-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
                            Played {prior}×
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSwapClick(p2.id)}
                        className={`flex min-w-0 items-center justify-end gap-2 rounded-lg p-1.5 text-right transition ${
                          selectedSwapId === p2.id
                            ? 'bg-[#C6F135]/40 ring-2 ring-[#0F3D2E]'
                            : 'hover:bg-stone-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-stone-900">
                            {p2.name}
                          </div>
                          <div className="text-[10px] text-stone-500">NTRP {p2.ntrp}</div>
                        </div>
                        <PlayerAvatar player={p2} size="xs" />
                      </button>
                    </div>
                  );
                })}

                {byePlayerId && playerMap.get(byePlayerId) && (
                  <div className="flex items-center justify-between rounded-xl border border-dashed border-stone-300 bg-white/80 px-3 py-2">
                    <span className="text-xs font-semibold text-stone-500">
                      Weekly Bye (odd count)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSwapClick(byePlayerId)}
                      className={`inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-semibold transition ${
                        selectedSwapId === byePlayerId
                          ? 'bg-[#C6F135]/50 ring-2 ring-[#0F3D2E]'
                          : 'hover:bg-stone-100'
                      }`}
                    >
                      <PlayerAvatar player={playerMap.get(byePlayerId)!} size="xs" />
                      {playerMap.get(byePlayerId)!.name}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 border-t border-stone-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pairings.length === 0 || publishing}
              onClick={handlePublish}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F3D2E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#15523E] disabled:opacity-45"
            >
              <Calendar className="h-4 w-4" />
              {publishing ? 'Publishing...' : `Publish ${label || `Week ${nextWeekNumber}`}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
