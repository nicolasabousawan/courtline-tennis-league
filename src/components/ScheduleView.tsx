import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardCopy,
  MapPin,
  Pencil,
  Trash2,
  Trophy,
  UserX,
} from 'lucide-react';
import type { LeagueSettings, Match, Player, Week } from '../types/league';
import { generateGroupChatSummary } from '../lib/pairing';
import { PlayerAvatar } from './PlayerAvatar';

interface ScheduleViewProps {
  weeks: Week[];
  matches: Match[];
  players: Player[];
  settings: LeagueSettings;
  selectedWeekId: string | null;
  isCommissioner: boolean;
  onSelectWeek: (weekId: string) => void;
  onOpenScoreModal: (match: Match) => void;
  onOpenGenerateWeek: () => void;
  onSwapPlayersInWeek: (week: Week, updatedMatches: Match[]) => Promise<void>;
  onDeleteWeek: (weekId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function ScheduleView({
  weeks,
  matches,
  players,
  settings,
  selectedWeekId,
  isCommissioner,
  onSelectWeek,
  onOpenScoreModal,
  onOpenGenerateWeek,
  onSwapPlayersInWeek,
  onDeleteWeek,
  onNotify,
}: ScheduleViewProps) {
  const [swapMode, setSwapMode] = useState(false);
  const [swapFirstId, setSwapFirstId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const sortedWeeks = useMemo(
    () => [...weeks].sort((a, b) => a.weekNumber - b.weekNumber),
    [weeks]
  );

  const activeWeek = useMemo(() => {
    if (sortedWeeks.length === 0) return null;
    return sortedWeeks.find((w) => w.id === selectedWeekId) ?? sortedWeeks[sortedWeeks.length - 1];
  }, [sortedWeeks, selectedWeekId]);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const weekMatches = useMemo(
    () => (activeWeek ? matches.filter((m) => m.weekId === activeWeek.id) : []),
    [activeWeek, matches]
  );

  const completedCount = weekMatches.filter((m) => m.status !== 'scheduled').length;
  const pct = weekMatches.length > 0 ? Math.round((completedCount / weekMatches.length) * 100) : 0;

  const handleCopySummary = async () => {
    if (!activeWeek) return;
    const text = generateGroupChatSummary(activeWeek, weekMatches, players, settings);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify(`Copied ${activeWeek.label} pairings for group chat!`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Could not copy automatically — check browser clipboard permissions.');
    }
  };

  const handleSwapPlayer = async (clickedPlayerId: string) => {
    if (!activeWeek) return;
    if (!swapFirstId) {
      setSwapFirstId(clickedPlayerId);
      return;
    }
    if (swapFirstId === clickedPlayerId) {
      setSwapFirstId(null);
      return;
    }

    const updatedMatches: Match[] = weekMatches.map((m) => {
      if (m.status !== 'scheduled') return m;
      const p1 =
        m.player1Id === swapFirstId
          ? clickedPlayerId
          : m.player1Id === clickedPlayerId
            ? swapFirstId
            : m.player1Id;
      const p2 =
        m.player2Id === swapFirstId
          ? clickedPlayerId
          : m.player2Id === clickedPlayerId
            ? swapFirstId
            : m.player2Id;
      return { ...m, player1Id: p1, player2Id: p2 };
    });

    const nextBye =
      activeWeek.byePlayerId === swapFirstId
        ? clickedPlayerId
        : activeWeek.byePlayerId === clickedPlayerId
          ? swapFirstId
          : activeWeek.byePlayerId;

    await onSwapPlayersInWeek({ ...activeWeek, byePlayerId: nextBye }, updatedMatches);
    setSwapFirstId(null);
    onNotify('Updated pairings for this week.');
  };

  const byePlayer = activeWeek?.byePlayerId ? playerMap.get(activeWeek.byePlayerId) : null;
  const outPlayers = (activeWeek?.outPlayerIds ?? [])
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p));

  return (
    <div className="space-y-5">
      {/* Week Picker Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {sortedWeeks.map((w) => {
            const isActive = activeWeek?.id === w.id;
            const wm = matches.filter((m) => m.weekId === w.id);
            const done = wm.length > 0 && wm.every((m) => m.status !== 'scheduled');
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  onSelectWeek(w.id);
                  setSwapMode(false);
                  setSwapFirstId(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-[#0F3D2E] text-white shadow-xs'
                    : 'border border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                }`}
              >
                {w.label}
                {done && (
                  <CheckCircle2
                    className={`h-3.5 w-3.5 ${isActive ? 'text-[#C6F135]' : 'text-emerald-600'}`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenGenerateWeek}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C85A32] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#B24E2A]"
        >
          <CalendarPlus className="h-4 w-4" />
          Generate Week {sortedWeeks.length + 1}
        </button>
      </div>

      {!activeWeek ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <p className="font-display text-lg font-semibold text-[#0F3D2E]">
            No weekly pairings yet
          </p>
          <p className="mt-1 text-sm text-stone-500">
            Generate Week 1 to automatically pair your active roster with zero repeats.
          </p>
          <button
            type="button"
            onClick={onOpenGenerateWeek}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0F3D2E] px-5 py-2.5 text-sm font-semibold text-white"
          >
            <CalendarPlus className="h-4 w-4" />
            Generate Week 1
          </button>
        </div>
      ) : (
        <>
          {/* Week Overview Banner */}
          <div className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs sm:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-xl font-semibold text-[#0F3D2E]">
                    {activeWeek.label} Matchups
                  </h2>
                  <span className="whitespace-nowrap rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600">
                    {activeWeek.startDate} → {activeWeek.endDate}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  {completedCount} of {weekMatches.length} matches reported ({pct}%) · Tap any match
                  to log or update a score
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-stone-700 transition hover:border-stone-300 hover:bg-stone-100"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <ClipboardCopy className="h-3.5 w-3.5" />
                  )}
                  {copied ? 'Copied!' : 'Copy for Group Chat'}
                </button>

                {isCommissioner && weekMatches.some((m) => m.status === 'scheduled') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSwapMode((v) => !v);
                      setSwapFirstId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      swapMode
                        ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    {swapMode ? 'Done Swapping' : 'Swap Pairings'}
                  </button>
                )}

                {isCommissioner && (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete ${activeWeek.label} and all its matches? This updates the leaderboard.`
                        )
                      ) {
                        void onDeleteWeek(activeWeek.id);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-stone-200 px-2.5 py-2 text-xs font-semibold text-stone-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete this week"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
              <div
                className="h-full rounded-full bg-[#0F3D2E] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>

            {swapMode && (
              <div className="mt-3 rounded-xl border border-[#0F3D2E]/20 bg-[#C6F135]/20 px-3.5 py-2 text-xs font-medium text-[#0F3D2E]">
                {swapFirstId
                  ? `Now click a second player in an unplayed match (or the Bye slot) to swap with ${playerMap.get(swapFirstId)?.name}.`
                  : 'Swap Mode active: click any two players in unplayed matches to swap their opponents.'}
              </div>
            )}
          </div>

          {/* Matchup Cards Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {weekMatches.map((m, idx) => {
              const p1 = playerMap.get(m.player1Id);
              const p2 = playerMap.get(m.player2Id);
              if (!p1 || !p2) return null;

              const isDone = m.status !== 'scheduled';
              const p1Won = m.winnerId === p1.id;
              const p2Won = m.winnerId === p2.id;
              const canSwapThis = swapMode && !isDone;

              return (
                <div
                  key={m.id}
                  className={`flex flex-col justify-between overflow-hidden rounded-2xl border bg-white transition ${
                    isDone
                      ? 'border-stone-200/90 shadow-2xs'
                      : 'border-[#0F3D2E]/20 shadow-xs hover:border-[#0F3D2E]/40 hover:shadow-sm'
                  }`}
                >
                  {/* Card Top Bar */}
                  <div className="flex items-center justify-between border-b border-stone-100 bg-[#FAF9F6] px-4 py-2 text-[11px]">
                    <div className="flex items-center gap-2 font-semibold text-stone-500">
                      <span>Match {idx + 1}</span>
                      {m.court && (
                        <span className="inline-flex items-center gap-1 text-stone-400">
                          <MapPin className="h-3 w-3" />
                          {m.court}
                        </span>
                      )}
                    </div>
                    {isDone ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                        {m.status === 'walkover'
                          ? 'Walkover'
                          : m.status === 'retired'
                            ? 'Retired'
                            : 'Final'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        Open
                      </span>
                    )}
                  </div>

                  {/* Scoreboard Body */}
                  <div className="divide-y divide-stone-100 px-4 py-1.5">
                    {[
                      { player: p1, won: p1Won, side: 'p1' as const },
                      { player: p2, won: p2Won, side: 'p2' as const },
                    ].map(({ player, won, side }) => (
                      <div
                        key={player.id}
                        className={`flex items-center justify-between gap-3 py-2.5 ${
                          won ? 'text-[#0F3D2E]' : isDone ? 'text-stone-500' : 'text-stone-900'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={!canSwapThis}
                          onClick={() => canSwapThis && void handleSwapPlayer(player.id)}
                          className={`flex min-w-0 items-center gap-2.5 rounded-lg text-left transition ${
                            canSwapThis
                              ? swapFirstId === player.id
                                ? 'bg-[#C6F135]/45 px-2 py-1 ring-2 ring-[#0F3D2E]'
                                : 'cursor-pointer px-2 py-1 hover:bg-stone-100'
                              : 'cursor-default'
                          }`}
                        >
                          <PlayerAvatar player={player} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`truncate text-sm ${
                                  won ? 'font-bold text-[#0F3D2E]' : 'font-semibold'
                                }`}
                              >
                                {player.name}
                              </span>
                              {won && <Trophy className="h-3.5 w-3.5 shrink-0 text-[#C85A32]" />}
                            </div>
                            <div className="text-[11px] text-stone-400">
                              NTRP {player.ntrp}
                              {player.contact ? ` · ${player.contact}` : ''}
                            </div>
                          </div>
                        </button>

                        {/* Set Score Boxes */}
                        <div className="flex shrink-0 items-center gap-1.5">
                          {m.status === 'walkover' ? (
                            <span className="font-score rounded-md bg-stone-100 px-2.5 py-1 text-xs font-bold text-stone-600">
                              {won ? 'W/O' : '—'}
                            </span>
                          ) : m.sets.length > 0 ? (
                            m.sets.map((s, sIdx) => {
                              const val = side === 'p1' ? s.p1 : s.p2;
                              const oppVal = side === 'p1' ? s.p2 : s.p1;
                              const setWon = val > oppVal;
                              return (
                                <span
                                  key={sIdx}
                                  className={`font-score inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-sm font-bold ${
                                    setWon
                                      ? 'bg-[#0F3D2E] text-white'
                                      : 'bg-stone-100 text-stone-500'
                                  }`}
                                  title={s.isMatchTiebreak ? '10-pt Match Tiebreak' : `Set ${sIdx + 1}`}
                                >
                                  {val}
                                </span>
                              );
                            })
                          ) : (
                            <span className="font-score text-xs text-stone-300">—</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Card Footer */}
                  <div className="flex items-center justify-between gap-2 border-t border-stone-100 px-4 py-2.5">
                    <div className="min-w-0 truncate text-[11px] text-stone-400">
                      {m.notes
                        ? `"${m.notes}"`
                        : m.submittedBy
                          ? `Logged by ${m.submittedBy}`
                          : 'Coordinate court time & report score'}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenScoreModal(m)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                        isDone
                          ? 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                          : 'bg-[#0F3D2E] text-white shadow-2xs hover:bg-[#15523E]'
                      }`}
                    >
                      <Pencil className="h-3 w-3" />
                      {isDone ? 'Edit Score' : 'Log Score'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bye & Out Info */}
          {(byePlayer || outPlayers.length > 0) && (
            <div className="flex flex-wrap gap-3">
              {byePlayer && (
                <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-stone-300 bg-white px-4 py-2.5">
                  <span className="text-xs font-semibold text-stone-500">Bye this week:</span>
                  <button
                    type="button"
                    disabled={!swapMode}
                    onClick={() => swapMode && void handleSwapPlayer(byePlayer.id)}
                    className={`inline-flex items-center gap-2 rounded-lg text-xs font-semibold text-stone-900 ${
                      swapMode
                        ? swapFirstId === byePlayer.id
                          ? 'bg-[#C6F135]/45 px-2 py-1 ring-2 ring-[#0F3D2E]'
                          : 'cursor-pointer px-2 py-1 hover:bg-stone-100'
                        : ''
                    }`}
                  >
                    <PlayerAvatar player={byePlayer} size="xs" />
                    {byePlayer.name}
                  </button>
                </div>
              )}

              {outPlayers.length > 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-4 py-2.5 text-xs text-stone-500">
                  <UserX className="h-3.5 w-3.5" />
                  <span>Out this week: {outPlayers.map((p) => p.name).join(', ')}</span>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
