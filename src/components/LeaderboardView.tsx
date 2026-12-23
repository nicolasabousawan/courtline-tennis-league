import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Flame, Medal, Search, Trophy } from 'lucide-react';
import type { LeagueSettings, PlayerStanding } from '../types/league';
import { PlayerAvatar } from './PlayerAvatar';

interface LeaderboardViewProps {
  standings: PlayerStanding[];
  settings: LeagueSettings;
  onSelectPlayer: (standing: PlayerStanding) => void;
}

export function LeaderboardView({ standings, settings, onSelectPlayer }: LeaderboardViewProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return standings;
    return standings.filter(
      (s) => s.player.name.toLowerCase().includes(q) || s.player.ntrp.toLowerCase().includes(q)
    );
  }, [standings, query]);

  const topThree = standings.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Top 3 Podium Strip */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {topThree.map((s, idx) => {
            const isFirst = idx === 0;
            return (
              <button
                key={s.player.id}
                type="button"
                onClick={() => onSelectPlayer(s)}
                className={`group relative overflow-hidden rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                  isFirst
                    ? 'border-[#0F3D2E]/25 bg-gradient-to-br from-[#0F3D2E] to-[#16523E] text-white shadow-sm'
                    : 'border-stone-200/90 bg-white text-stone-900 shadow-2xs'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <PlayerAvatar player={s.player} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold">{s.player.name}</span>
                      </div>
                      <span
                        className={`block whitespace-nowrap text-xs ${isFirst ? 'text-emerald-100/80' : 'text-stone-500'}`}
                      >
                        NTRP {s.player.ntrp} · {s.wins}W-{s.losses}L
                      </span>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                      isFirst
                        ? 'bg-[#C6F135] text-[#0F3D2E]'
                        : idx === 1
                          ? 'bg-stone-100 text-stone-700'
                          : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {isFirst ? <Trophy className="h-3.5 w-3.5" /> : <Medal className="h-3.5 w-3.5" />}
                    #{s.rank}
                  </span>
                </div>

                <div
                  className={`mt-4 flex items-end justify-between border-t pt-3 ${
                    isFirst ? 'border-white/15' : 'border-stone-100'
                  }`}
                >
                  <div>
                    <div
                      className={`text-[10px] font-semibold uppercase tracking-wider ${
                        isFirst ? 'text-emerald-100/75' : 'text-stone-400'
                      }`}
                    >
                      League Points
                    </div>
                    <div className="font-score text-2xl font-bold leading-tight">{s.points}</div>
                  </div>
                  <div className="flex items-center gap-3 text-right">
                    <div>
                      <div
                        className={`text-[10px] uppercase tracking-wider ${
                          isFirst ? 'text-emerald-100/75' : 'text-stone-400'
                        }`}
                      >
                        Sets
                      </div>
                      <div className="font-score text-xs font-semibold">
                        {s.setDiff > 0 ? `+${s.setDiff}` : s.setDiff}
                      </div>
                    </div>
                    <div>
                      <div
                        className={`text-[10px] uppercase tracking-wider ${
                          isFirst ? 'text-emerald-100/75' : 'text-stone-400'
                        }`}
                      >
                        Games
                      </div>
                      <div className="font-score text-xs font-semibold">
                        {s.gameDiff > 0 ? `+${s.gameDiff}` : s.gameDiff}
                      </div>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Full Standings Table Card */}
      <div className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-stone-200 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F3D2E]">
              Season Standings
            </h2>
            <p className="text-xs text-stone-500">
              Win = {settings.pointsWin} pts · Played Loss = {settings.pointsLoss} pt · Tap any
              player for match log & H2H
            </p>
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter player..."
              className="w-full rounded-xl border border-stone-200 bg-[#FAF9F6] py-2 pl-9 pr-3 text-xs outline-none transition focus:border-[#0F3D2E] focus:bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-stone-200 bg-[#FAF9F6] text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                <th className="w-14 py-3 pl-5 pr-2">Rank</th>
                <th className="py-3 px-2">Player</th>
                <th className="py-3 px-2 text-center">P</th>
                <th className="py-3 px-2 text-center">W-L</th>
                <th className="py-3 px-2 text-center">Sets</th>
                <th className="py-3 px-2 text-center">Games</th>
                <th className="py-3 px-2 text-center">Form</th>
                <th className="py-3 pl-2 pr-5 text-right">Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((s) => {
                const rankDelta = s.prevRank !== null ? s.prevRank - s.rank : 0;
                return (
                  <tr
                    key={s.player.id}
                    onClick={() => onSelectPlayer(s)}
                    className="cursor-pointer transition hover:bg-[#0F3D2E]/[0.03]"
                  >
                    <td className="py-3.5 pl-5 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-score inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                            s.rank === 1
                              ? 'bg-[#0F3D2E] text-[#C6F135]'
                              : s.rank <= 3
                                ? 'bg-stone-200/80 text-stone-800'
                                : 'text-stone-500'
                          }`}
                        >
                          {s.rank}
                        </span>
                        {rankDelta > 0 && (
                          <span
                            className="inline-flex items-center text-[10px] font-semibold text-emerald-600"
                            title={`Up ${rankDelta} from last week`}
                          >
                            <ArrowUpRight className="h-3 w-3" />
                            {rankDelta}
                          </span>
                        )}
                        {rankDelta < 0 && (
                          <span
                            className="inline-flex items-center text-[10px] font-semibold text-rose-500"
                            title={`Down ${Math.abs(rankDelta)} from last week`}
                          >
                            <ArrowDownRight className="h-3 w-3" />
                            {Math.abs(rankDelta)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-2">
                      <div className="flex items-center gap-2.5">
                        <PlayerAvatar player={s.player} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold text-stone-900">
                              {s.player.name}
                            </span>
                            {!s.player.active && (
                              <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] text-stone-500">
                                Inactive
                              </span>
                            )}
                            {s.streak.startsWith('W') && parseInt(s.streak.slice(1), 10) >= 2 && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded-full bg-orange-50 px-1.5 py-0.5 text-[10px] font-bold text-[#C85A32]"
                                title={`${s.streak} streak`}
                              >
                                <Flame className="h-2.5 w-2.5" />
                                {s.streak}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-stone-500">NTRP {s.player.ntrp}</div>
                        </div>
                      </div>
                    </td>
                    <td className="font-score py-3.5 px-2 text-center text-xs text-stone-600">
                      {s.played}
                    </td>
                    <td className="font-score py-3.5 px-2 text-center text-xs font-semibold text-stone-900">
                      {s.wins}-{s.losses}
                    </td>
                    <td className="font-score py-3.5 px-2 text-center text-xs">
                      <span className="text-stone-700">
                        {s.setsWon}-{s.setsLost}
                      </span>
                      <span
                        className={`ml-1 text-[11px] font-semibold ${
                          s.setDiff > 0
                            ? 'text-emerald-700'
                            : s.setDiff < 0
                              ? 'text-rose-600'
                              : 'text-stone-400'
                        }`}
                      >
                        ({s.setDiff > 0 ? `+${s.setDiff}` : s.setDiff})
                      </span>
                    </td>
                    <td className="font-score py-3.5 px-2 text-center text-xs">
                      <span
                        className={`font-semibold ${
                          s.gameDiff > 0
                            ? 'text-emerald-700'
                            : s.gameDiff < 0
                              ? 'text-rose-600'
                              : 'text-stone-500'
                        }`}
                      >
                        {s.gameDiff > 0 ? `+${s.gameDiff}` : s.gameDiff}
                      </span>
                      <span className="ml-1 text-[11px] text-stone-400">
                        ({s.gamesWon}-{s.gamesLost})
                      </span>
                    </td>
                    <td className="py-3.5 px-2">
                      <div className="flex items-center justify-center gap-1">
                        {s.recentResults.length === 0 ? (
                          <span className="text-xs text-stone-300">—</span>
                        ) : (
                          s.recentResults.slice(-5).map((r, i) => (
                            <span
                              key={i}
                              className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-bold ${
                                r === 'W'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {r}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="font-score py-3.5 pl-2 pr-5 text-right text-base font-bold text-[#0F3D2E]">
                      {s.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-stone-100 bg-[#FAF9F6] px-5 py-2.5 text-[11px] text-stone-500">
          Tiebreakers: 1. League Points · 2. Win % · 3. Head-to-Head · 4. Set Differential · 5. Game
          Differential · 6. Games Won
        </div>
      </div>
    </div>
  );
}
