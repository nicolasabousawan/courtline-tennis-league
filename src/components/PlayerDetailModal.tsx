import { useMemo } from 'react';
import { CheckCircle2, Clock, X } from 'lucide-react';
import type { Match, Player, PlayerStanding, Week } from '../types/league';
import { getPlayerMatchHistory, getPlayerOpponentSummary } from '../lib/standings';
import { formatMatchScore } from '../lib/tennis';
import { PlayerAvatar } from './PlayerAvatar';

interface PlayerDetailModalProps {
  standing: PlayerStanding;
  players: Player[];
  weeks: Week[];
  matches: Match[];
  onClose: () => void;
}

export function PlayerDetailModal({
  standing,
  players,
  weeks,
  matches,
  onClose,
}: PlayerDetailModalProps) {
  const { player } = standing;
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const weekMap = useMemo(() => new Map(weeks.map((w) => [w.id, w])), [weeks]);

  const history = useMemo(
    () => getPlayerMatchHistory(player.id, matches, weeks),
    [player.id, matches, weeks]
  );

  const { unplayedPlayers } = useMemo(
    () => getPlayerOpponentSummary(player.id, players, matches),
    [player.id, players, matches]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B1E17]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-detail-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-stone-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <PlayerAvatar player={player} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h2 id="player-detail-title" className="font-display text-xl font-semibold text-[#0F3D2E]">
                  {player.name}
                </h2>
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700">
                  NTRP {player.ntrp}
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Rank #{standing.rank} · {player.contact || 'No handle listed'}
              </p>
            </div>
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
          {/* Quick Stats */}
          <div className="grid grid-cols-4 gap-2">
            <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-3 text-center">
              <div className="font-score text-lg font-bold text-[#0F3D2E]">{standing.points}</div>
              <div className="text-[11px] font-medium text-stone-500">Points</div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-3 text-center">
              <div className="font-score text-lg font-bold text-stone-900">
                {standing.wins}-{standing.losses}
              </div>
              <div className="text-[11px] font-medium text-stone-500">Record</div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-3 text-center">
              <div className="font-score text-lg font-bold text-stone-900">
                {standing.setDiff > 0 ? `+${standing.setDiff}` : standing.setDiff}
              </div>
              <div className="text-[11px] font-medium text-stone-500">Set Diff</div>
            </div>
            <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-3 text-center">
              <div className="font-score text-lg font-bold text-stone-900">
                {standing.gameDiff > 0 ? `+${standing.gameDiff}` : standing.gameDiff}
              </div>
              <div className="text-[11px] font-medium text-stone-500">Game Diff</div>
            </div>
          </div>

          {/* Match History */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Match History ({history.length})
            </h3>
            {history.length === 0 ? (
              <p className="rounded-xl border border-dashed border-stone-200 py-5 text-center text-xs text-stone-500">
                No matches scheduled yet.
              </p>
            ) : (
              <div className="space-y-2">
                {history.map((m) => {
                  const opponentId = m.player1Id === player.id ? m.player2Id : m.player1Id;
                  const opp = playerMap.get(opponentId);
                  const week = weekMap.get(m.weekId);
                  const won = m.winnerId === player.id;
                  const done = m.status !== 'scheduled';

                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {done ? (
                          <span
                            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                              won
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {won ? 'W' : 'L'}
                          </span>
                        ) : (
                          <Clock className="h-4 w-4 shrink-0 text-stone-400" />
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-stone-900">
                            vs {opp?.name ?? 'Unknown'}
                          </div>
                          <div className="text-[11px] text-stone-500">
                            {week?.label ?? 'Week'} {m.court ? `· ${m.court}` : ''}
                          </div>
                        </div>
                      </div>
                      <span className="font-score shrink-0 text-xs font-semibold text-stone-700">
                        {formatMatchScore(m, player.id)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Remaining Unplayed Opponents */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Still To Play This Cycle ({unplayedPlayers.length})
            </h3>
            {unplayedPlayers.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                Has played every active player in the league!
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {unplayedPlayers.map((opp) => (
                  <span
                    key={opp.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700"
                  >
                    <PlayerAvatar player={opp} size="xs" />
                    {opp.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
