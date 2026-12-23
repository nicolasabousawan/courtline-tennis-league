import { useMemo, useState } from 'react';
import { CheckCircle2, Minus, Plus, RotateCcw, Trophy, X } from 'lucide-react';
import type { LeagueSettings, Match, MatchStatus, Player, SetScore } from '../types/league';
import { formatLabel, validateAndEvaluateSets } from '../lib/tennis';
import { PlayerAvatar } from './PlayerAvatar';

interface ScoreModalProps {
  match: Match;
  player1: Player;
  player2: Player;
  settings: LeagueSettings;
  isCommissioner: boolean;
  onSave: (updated: Match) => Promise<void>;
  onClose: () => void;
}

function initialSetsForFormat(match: Match, format: LeagueSettings['matchFormat']): SetScore[] {
  if (match.sets.length > 0) return match.sets.map((s) => ({ ...s }));
  if (format === 'pro_set_8') return [{ p1: 8, p2: 4 }];
  return [
    { p1: 6, p2: 4 },
    { p1: 6, p2: 3 },
  ];
}

export function ScoreModal({
  match,
  player1,
  player2,
  settings,
  isCommissioner,
  onSave,
  onClose,
}: ScoreModalProps) {
  const [status, setStatus] = useState<MatchStatus>(
    match.status === 'scheduled' ? 'completed' : match.status
  );
  const [sets, setSets] = useState<SetScore[]>(() =>
    initialSetsForFormat(match, settings.matchFormat)
  );
  const [manualWinnerSide, setManualWinnerSide] = useState<1 | 2 | null>(() => {
    if (match.winnerId === player1.id) return 1;
    if (match.winnerId === player2.id) return 2;
    return null;
  });
  const [court, setCourt] = useState(match.court ?? '');
  const [submittedBy, setSubmittedBy] = useState(
    match.submittedBy ?? (isCommissioner ? 'Commissioner' : player1.name)
  );
  const [notes, setNotes] = useState(match.notes ?? '');
  const [saving, setSaving] = useState(false);

  const evaluation = useMemo(
    () => validateAndEvaluateSets(sets, status, manualWinnerSide, settings.matchFormat),
    [sets, status, manualWinnerSide, settings.matchFormat]
  );

  const updateSetValue = (index: number, side: 'p1' | 'p2', value: number) => {
    const clamped = Math.max(0, Math.min(30, value));
    setSets((prev) => prev.map((s, i) => (i === index ? { ...s, [side]: clamped } : s)));
  };

  const addThirdSet = () => {
    if (sets.length >= 3) return;
    const useTb = settings.matchFormat === 'best_of_3_tb';
    setSets((prev) => [
      ...prev,
      useTb ? { p1: 10, p2: 7, isMatchTiebreak: true } : { p1: 6, p2: 4, isMatchTiebreak: false },
    ]);
  };

  const removeThirdSet = () => {
    if (sets.length <= 2) return;
    setSets((prev) => prev.slice(0, 2));
  };

  const toggleThirdSetTiebreak = () => {
    setSets((prev) =>
      prev.map((s, i) =>
        i === 2
          ? {
              ...s,
              isMatchTiebreak: !s.isMatchTiebreak,
              p1: !s.isMatchTiebreak ? 10 : 6,
              p2: !s.isMatchTiebreak ? 7 : 4,
            }
          : s
      )
    );
  };

  const handleSave = async () => {
    if (!evaluation.valid) return;
    setSaving(true);
    try {
      const winnerId =
        evaluation.winnerSide === 1
          ? player1.id
          : evaluation.winnerSide === 2
            ? player2.id
            : null;
      await onSave({
        ...match,
        status,
        sets: status === 'walkover' ? [] : sets,
        winnerId,
        court: court.trim() || undefined,
        submittedBy: submittedBy.trim() || undefined,
        notes: notes.trim() || undefined,
        completedAt: new Date().toISOString(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleResetToScheduled = async () => {
    setSaving(true);
    try {
      await onSave({
        ...match,
        status: 'scheduled',
        sets: [],
        winnerId: null,
        submittedBy: undefined,
        completedAt: undefined,
        notes: undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const winnerPlayer =
    evaluation.winnerSide === 1 ? player1 : evaluation.winnerSide === 2 ? player2 : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0B1E17]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="score-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
          <div>
            <h2 id="score-modal-title" className="font-display text-lg font-semibold text-[#0F3D2E]">
              {match.status === 'scheduled' ? 'Log Match Score' : 'Update Match Score'}
            </h2>
            <p className="text-xs text-stone-500">{formatLabel(settings.matchFormat)}</p>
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
          {/* Status Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-stone-100 p-1">
            {(
              [
                ['completed', 'Completed'],
                ['walkover', 'Walkover (W/O)'],
                ['retired', 'Retired'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatus(val)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  status === val
                    ? 'bg-[#0F3D2E] text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Walkover / Retired Winner Picker */}
          {(status === 'walkover' || status === 'retired') && (
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Match Winner
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {([1, 2] as const).map((side) => {
                  const p = side === 1 ? player1 : player2;
                  const active = manualWinnerSide === side;
                  return (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setManualWinnerSide(side)}
                      className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-[#0F3D2E] bg-[#0F3D2E]/5 ring-1 ring-[#0F3D2E]'
                          : 'border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <PlayerAvatar player={p} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-stone-900">{p.name}</div>
                        <div className="text-[11px] text-stone-500">NTRP {p.ntrp}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Set-by-Set Scoreboard Grid */}
          {status !== 'walkover' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Set Scores
                </span>
                {settings.matchFormat !== 'pro_set_8' && (
                  <div className="flex items-center gap-2">
                    {sets.length === 2 ? (
                      <button
                        type="button"
                        onClick={addThirdSet}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-[#0F3D2E] transition hover:bg-stone-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Set 3
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={toggleThirdSetTiebreak}
                          className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
                        >
                          Set 3: {sets[2]?.isMatchTiebreak ? '10-pt TB' : 'Full Set'}
                        </button>
                        <button
                          type="button"
                          onClick={removeThirdSet}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2 py-1 text-xs font-medium text-stone-500 transition hover:bg-stone-50 hover:text-red-600"
                        >
                          <Minus className="h-3.5 w-3.5" />
                          Remove 3rd
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-stone-200 bg-[#FAF9F6]">
                {/* Table Header */}
                <div className="grid grid-cols-[1fr_auto] items-center border-b border-stone-200 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  <span>Player</span>
                  <div className="flex gap-2">
                    {sets.map((s, idx) => (
                      <span key={idx} className="w-14 text-center">
                        {idx === 2 && s.isMatchTiebreak ? 'TB (10)' : `Set ${idx + 1}`}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Player 1 Row */}
                <div
                  className={`grid grid-cols-[1fr_auto] items-center border-b border-stone-200 px-3.5 py-3 transition ${
                    evaluation.winnerSide === 1 ? 'bg-[#0F3D2E]/[0.06]' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5 pr-2">
                    <PlayerAvatar player={player1} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-stone-900">
                          {player1.name}
                        </span>
                        {evaluation.winnerSide === 1 && (
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-[#0F3D2E]" />
                        )}
                      </div>
                      <span className="text-[11px] text-stone-500">NTRP {player1.ntrp}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {sets.map((s, idx) => (
                      <input
                        key={idx}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={30}
                        aria-label={`${player1.name} Set ${idx + 1}`}
                        value={s.p1}
                        onChange={(e) => updateSetValue(idx, 'p1', parseInt(e.target.value, 10) || 0)}
                        className={`font-score h-11 w-14 rounded-lg border text-center text-lg font-bold outline-none transition focus:border-[#0F3D2E] focus:ring-2 focus:ring-[#0F3D2E]/20 ${
                          s.p1 > s.p2
                            ? 'border-[#0F3D2E]/40 bg-white text-[#0F3D2E]'
                            : 'border-stone-200 bg-white text-stone-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Player 2 Row */}
                <div
                  className={`grid grid-cols-[1fr_auto] items-center px-3.5 py-3 transition ${
                    evaluation.winnerSide === 2 ? 'bg-[#0F3D2E]/[0.06]' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5 pr-2">
                    <PlayerAvatar player={player2} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-stone-900">
                          {player2.name}
                        </span>
                        {evaluation.winnerSide === 2 && (
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-[#0F3D2E]" />
                        )}
                      </div>
                      <span className="text-[11px] text-stone-500">NTRP {player2.ntrp}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {sets.map((s, idx) => (
                      <input
                        key={idx}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={30}
                        aria-label={`${player2.name} Set ${idx + 1}`}
                        value={s.p2}
                        onChange={(e) => updateSetValue(idx, 'p2', parseInt(e.target.value, 10) || 0)}
                        className={`font-score h-11 w-14 rounded-lg border text-center text-lg font-bold outline-none transition focus:border-[#0F3D2E] focus:ring-2 focus:ring-[#0F3D2E]/20 ${
                          s.p2 > s.p1
                            ? 'border-[#0F3D2E]/40 bg-white text-[#0F3D2E]'
                            : 'border-stone-200 bg-white text-stone-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {sets.some((s) => s.isMatchTiebreak) && (
                <p className="text-[11px] text-stone-500">
                  USTA rule: 10-point match tiebreak counts as 1 set and 1 game (1-0) toward game
                  differential.
                </p>
              )}
            </div>
          )}

          {/* Live Validation / Winner Banner */}
          {evaluation.valid && winnerPlayer ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-sm text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                <strong className="font-semibold">{winnerPlayer.name}</strong> wins (+
                {settings.pointsWin} pts) ·{' '}
                {winnerPlayer.id === player1.id ? player2.name : player1.name} (+
                {status === 'walkover' ? settings.pointsWalkoverLoss : settings.pointsLoss} pts)
              </span>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
              {evaluation.error ?? 'Complete the match details to save.'}
            </div>
          )}

          {/* Metadata Fields */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">
                Court / Location
              </label>
              <input
                type="text"
                value={court}
                onChange={(e) => setCourt(e.target.value)}
                placeholder="e.g. Mission Bay Ct 2"
                className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#0F3D2E] focus:ring-2 focus:ring-[#0F3D2E]/15"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">Logged By</label>
              <select
                value={submittedBy}
                onChange={(e) => setSubmittedBy(e.target.value)}
                className="w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F3D2E] focus:ring-2 focus:ring-[#0F3D2E]/15"
              >
                <option value={player1.name}>{player1.name}</option>
                <option value={player2.name}>{player2.name}</option>
                <option value="Commissioner">Commissioner</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600">
              Match Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Great 2-hour battle under the lights..."
              className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#0F3D2E] focus:ring-2 focus:ring-[#0F3D2E]/15"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-4">
            {match.status !== 'scheduled' && isCommissioner ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleResetToScheduled}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-stone-500 transition hover:bg-stone-100 hover:text-red-600"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear Score
              </button>
            ) : (
              <div />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!evaluation.valid || saving}
                onClick={handleSave}
                className="rounded-xl bg-[#0F3D2E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#15523E] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {saving ? 'Saving...' : 'Save Score'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
