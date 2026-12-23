import { useState } from 'react';
import { Plus, Trash2, UserCheck, UserMinus } from 'lucide-react';
import type { Match, Player, PlayerStanding } from '../types/league';
import { AVATAR_COLORS } from '../data/seed';
import { getPlayerOpponentSummary } from '../lib/standings';
import { PlayerAvatar } from './PlayerAvatar';

interface PlayersViewProps {
  players: Player[];
  standings: PlayerStanding[];
  matches: Match[];
  isCommissioner: boolean;
  onAddOrUpdatePlayer: (player: Player) => Promise<void>;
  onDeletePlayer: (playerId: string) => Promise<void>;
  onSelectStanding: (standing: PlayerStanding) => void;
}

const NTRP_OPTIONS = ['2.5', '3.0', '3.5', '4.0', '4.5', '5.0', '5.5'];

export function PlayersView({
  players,
  standings,
  matches,
  isCommissioner,
  onAddOrUpdatePlayer,
  onDeletePlayer,
  onSelectStanding,
}: PlayersViewProps) {
  const [name, setName] = useState('');
  const [ntrp, setNtrp] = useState('4.0');
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const standingById = new Map(standings.map((s) => [s.player.id, s]));
  const activeCount = players.filter((p) => p.active).length;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const newPlayer: Player = {
        id: `p-${Date.now()}`,
        name: trimmed,
        ntrp,
        contact: contact.trim(),
        active: true,
        avatarColor: AVATAR_COLORS[players.length % AVATAR_COLORS.length],
        createdAt: new Date().toISOString(),
      };
      await onAddOrUpdatePlayer(newPlayer);
      setName('');
      setContact('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Player Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-2xs sm:p-5"
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F3D2E]">
              Add Player to Roster
            </h2>
            <p className="text-xs text-stone-500">
              {activeCount} active players · New players are automatically included in next week's
              draw
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_110px_1fr_auto]">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name (e.g. Alex Rivera)"
            className="rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0F3D2E] focus:bg-white"
          />
          <select
            value={ntrp}
            onChange={(e) => setNtrp(e.target.value)}
            aria-label="NTRP Level"
            className="rounded-xl border border-stone-200 bg-[#FAF9F6] px-3 py-2.5 text-sm font-medium outline-none focus:border-[#0F3D2E] focus:bg-white"
          >
            {NTRP_OPTIONS.map((lvl) => (
              <option key={lvl} value={lvl}>
                NTRP {lvl}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="Handle or phone (optional)"
            className="rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#0F3D2E] focus:bg-white"
          />
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F3D2E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#15523E] disabled:opacity-45"
          >
            <Plus className="h-4 w-4" />
            Add Player
          </button>
        </div>
      </form>

      {/* Roster Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {players.map((p) => {
          const st = standingById.get(p.id);
          const { playedIds } = getPlayerOpponentSummary(p.id, players, matches);
          const possibleOpps = Math.max(0, activeCount - (p.active ? 1 : 0));

          return (
            <div
              key={p.id}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-4 transition ${
                p.active ? 'border-stone-200/90 shadow-2xs' : 'border-stone-200/60 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => st && onSelectStanding(st)}
                  className="flex min-w-0 items-center gap-3 text-left"
                >
                  <PlayerAvatar player={p} size="md" />
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-stone-900 hover:text-[#0F3D2E]">
                      {p.name}
                    </div>
                    <div className="text-xs text-stone-500">
                      NTRP {p.ntrp} {p.contact ? `· ${p.contact}` : ''}
                    </div>
                  </div>
                </button>
                {st && (
                  <span className="font-score rounded-lg bg-[#FAF9F6] px-2 py-1 text-xs font-bold text-[#0F3D2E]">
                    #{st.rank}
                  </span>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3 text-xs">
                <div className="text-stone-500">
                  <span className="font-score font-semibold text-stone-800">
                    {st ? `${st.wins}W-${st.losses}L` : '0W-0L'}
                  </span>{' '}
                  · {playedIds.size}/{possibleOpps} opponents played
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void onAddOrUpdatePlayer({ ...p, active: !p.active })}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                      p.active
                        ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                    }`}
                    title={p.active ? 'Pause player from weekly draws' : 'Reactivate player'}
                  >
                    {p.active ? (
                      <>
                        <UserCheck className="h-3 w-3" /> Active
                      </>
                    ) : (
                      <>
                        <UserMinus className="h-3 w-3" /> Paused
                      </>
                    )}
                  </button>

                  {isCommissioner && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Remove ${p.name} and their matches from the league?`)) {
                          void onDeletePlayer(p.id);
                        }
                      }}
                      className="rounded-lg p-1.5 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
