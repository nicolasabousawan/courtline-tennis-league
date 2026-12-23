import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Cloud,
  Lock,
  Settings,
  ShieldCheck,
  Trophy,
  Unlock,
  Users,
} from 'lucide-react';
import type { LeagueSettings, LeagueState, Match, Player, PlayerStanding, Week } from './types/league';
import { createRepository } from './data/repository';
import { createDemoState } from './data/seed';
import { computeStandings } from './lib/standings';
import { ScheduleView } from './components/ScheduleView';
import { LeaderboardView } from './components/LeaderboardView';
import { PlayersView } from './components/PlayersView';
import { SettingsView } from './components/SettingsView';
import { ScoreModal } from './components/ScoreModal';
import { GenerateWeekModal } from './components/GenerateWeekModal';
import { PlayerDetailModal } from './components/PlayerDetailModal';

type Tab = 'schedule' | 'leaderboard' | 'players' | 'settings';

export function App() {
  const repo = useMemo(() => createRepository(), []);
  const [state, setState] = useState<LeagueState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('schedule');
  const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [showGenerateWeek, setShowGenerateWeek] = useState(false);
  const [selectedStanding, setSelectedStanding] = useState<PlayerStanding | null>(null);
  const [isCommissioner, setIsCommissioner] = useState(true);
  const [showPinPrompt, setShowPinPrompt] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const reload = useCallback(async () => {
    try {
      setLoadError(null);
      const loaded = await repo.load();
      setState(loaded);
      setSelectedWeekId((prev) => {
        if (prev && loaded.weeks.some((w) => w.id === prev)) return prev;
        const sorted = [...loaded.weeks].sort((a, b) => a.weekNumber - b.weekNumber);
        return sorted.length > 0 ? sorted[sorted.length - 1].id : null;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load league data.';
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void reload();
    const unsub = repo.subscribe(() => {
      void reload();
    });
    return unsub;
  }, [repo, reload]);

  const standings = useMemo(() => {
    if (!state) return [];
    return computeStandings(state.players, state.weeks, state.matches, state.settings);
  }, [state]);

  const playerMap = useMemo(
    () => new Map((state?.players ?? []).map((p) => [p.id, p])),
    [state?.players]
  );

  const handleSaveMatch = async (updated: Match) => {
    await repo.upsertMatch(updated);
    await reload();
    notify('Score saved — leaderboard updated!');
  };

  const handlePublishWeek = async (week: Week, weekMatches: Match[]) => {
    await repo.createWeekWithMatches(week, weekMatches);
    await reload();
    setSelectedWeekId(week.id);
    notify(`${week.label} published with ${weekMatches.length} fresh matchups!`);
  };

  const handleSwapWeekMatches = async (week: Week, updatedMatches: Match[]) => {
    await repo.updateWeekMatches(week, updatedMatches);
    await reload();
  };

  const handleDeleteWeek = async (weekId: string) => {
    await repo.deleteWeek(weekId);
    setSelectedWeekId(null);
    await reload();
    notify('Week deleted.');
  };

  const handleUpsertPlayer = async (player: Player) => {
    await repo.upsertPlayer(player);
    await reload();
    notify(`Saved ${player.name}.`);
  };

  const handleDeletePlayer = async (playerId: string) => {
    await repo.deletePlayer(playerId);
    await reload();
    notify('Player removed.');
  };

  const handleSaveSettings = async (settings: LeagueSettings) => {
    await repo.saveSettings(settings);
    await reload();
    notify('League settings saved.');
  };

  const handleImportState = async (imported: LeagueState) => {
    await repo.replaceAll(imported);
    setSelectedWeekId(null);
    await reload();
    notify('Imported league backup!');
  };

  const handleResetDemo = async () => {
    const demo = createDemoState();
    await repo.replaceAll(demo);
    setSelectedWeekId(null);
    await reload();
    notify('Demo season restored.');
  };

  const handleToggleCommissioner = () => {
    if (isCommissioner) {
      setIsCommissioner(false);
      notify('Switched to Player View');
    } else {
      setPinInput('');
      setPinError(false);
      setShowPinPrompt(true);
    }
  };

  const handleUnlockPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!state) return;
    if (pinInput.trim() === state.settings.commissionerPin) {
      setIsCommissioner(true);
      setShowPinPrompt(false);
      notify('Commissioner Mode unlocked');
    } else {
      setPinError(true);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F6F2]">
        <div className="text-sm font-semibold text-[#0F3D2E]">Loading CourtLine...</div>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F6F2] p-6">
        <div className="max-w-md space-y-3 rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm">
          <h2 className="font-display text-lg font-semibold text-[#0F3D2E]">
            Unable to connect to league database
          </h2>
          <p className="text-xs text-stone-600">{loadError ?? 'Unknown error.'}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void reload();
            }}
            className="rounded-xl bg-[#0F3D2E] px-4 py-2 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const totalCompleted = state.matches.filter((m) => m.status !== 'scheduled').length;
  const navItems: Array<{ id: Tab; label: string; icon: typeof CalendarDays }> = [
    { id: 'schedule', label: 'Matchups', icon: CalendarDays },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    { id: 'players', label: 'Players', icon: Users },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#F7F6F2] pb-24 sm:pb-12">
      {/* Editorial Court-Green Top Header */}
      <header className="court-grid-bg relative overflow-hidden bg-[#0F3D2E] text-white">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C6F135] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0F3D2E]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0F3D2E]" />
                  {state.settings.season}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-100">
                  <Cloud className="h-3 w-3" />
                  {repo.mode === 'firebase' ? 'Google Cloud Sync' : 'Local Preview'}
                </span>
              </div>
              <h1 className="font-display mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
                {state.settings.name}
              </h1>
              <p className="mt-1 text-xs text-emerald-100/80 sm:text-sm">
                {state.settings.location} · {state.players.filter((p) => p.active).length} active
                players · {totalCompleted} matches played
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleCommissioner}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                isCommissioner
                  ? 'border-[#C6F135]/50 bg-[#C6F135]/15 text-[#C6F135] hover:bg-[#C6F135]/25'
                  : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
              title="Toggle Commissioner tools (swap pairings, delete weeks/players)"
            >
              {isCommissioner ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Commissioner
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Player View
                </>
              )}
            </button>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="mt-5 hidden gap-1.5 sm:flex" aria-label="Primary navigation">
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    active
                      ? 'bg-white text-[#0F3D2E] shadow-xs'
                      : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        {tab === 'schedule' && (
          <ScheduleView
            weeks={state.weeks}
            matches={state.matches}
            players={state.players}
            settings={state.settings}
            selectedWeekId={selectedWeekId}
            isCommissioner={isCommissioner}
            onSelectWeek={setSelectedWeekId}
            onOpenScoreModal={setEditingMatch}
            onOpenGenerateWeek={() => setShowGenerateWeek(true)}
            onSwapPlayersInWeek={handleSwapWeekMatches}
            onDeleteWeek={handleDeleteWeek}
            onNotify={notify}
          />
        )}

        {tab === 'leaderboard' && (
          <LeaderboardView
            standings={standings}
            settings={state.settings}
            onSelectPlayer={setSelectedStanding}
          />
        )}

        {tab === 'players' && (
          <PlayersView
            players={state.players}
            standings={standings}
            matches={state.matches}
            isCommissioner={isCommissioner}
            onAddOrUpdatePlayer={handleUpsertPlayer}
            onDeletePlayer={handleDeletePlayer}
            onSelectStanding={setSelectedStanding}
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            state={state}
            backendMode={repo.mode}
            onSaveSettings={handleSaveSettings}
            onImportState={handleImportState}
            onResetDemo={handleResetDemo}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-stone-200 bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
                active ? 'text-[#0F3D2E]' : 'text-stone-400'
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? 'text-[#0F3D2E]' : 'text-stone-400'}`} />
              {label}
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {editingMatch &&
        playerMap.get(editingMatch.player1Id) &&
        playerMap.get(editingMatch.player2Id) && (
          <ScoreModal
            match={editingMatch}
            player1={playerMap.get(editingMatch.player1Id)!}
            player2={playerMap.get(editingMatch.player2Id)!}
            settings={state.settings}
            isCommissioner={isCommissioner}
            onSave={handleSaveMatch}
            onClose={() => setEditingMatch(null)}
          />
        )}

      {showGenerateWeek && (
        <GenerateWeekModal
          players={state.players}
          weeks={state.weeks}
          matches={state.matches}
          onPublish={handlePublishWeek}
          onClose={() => setShowGenerateWeek(false)}
        />
      )}

      {selectedStanding && (
        <PlayerDetailModal
          standing={selectedStanding}
          players={state.players}
          weeks={state.weeks}
          matches={state.matches}
          onClose={() => setSelectedStanding(null)}
        />
      )}

      {/* Commissioner PIN Modal */}
      {showPinPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E17]/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleUnlockPin}
            className="w-full max-w-xs space-y-4 rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center gap-2 text-[#0F3D2E]">
              <ShieldCheck className="h-5 w-5" />
              <h3 className="font-display text-lg font-semibold">Commissioner Mode</h3>
            </div>
            <p className="text-xs text-stone-500">
              Enter your commissioner PIN to unlock pairing swaps and delete controls. (Default:{' '}
              <code className="rounded bg-stone-100 px-1 font-semibold">1234</code>)
            </p>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                setPinError(false);
              }}
              placeholder="PIN"
              className="font-score w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-center text-lg tracking-widest outline-none focus:border-[#0F3D2E]"
            />
            {pinError && <p className="text-xs font-medium text-rose-600">Incorrect PIN.</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPinPrompt(false)}
                className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#0F3D2E] px-4 py-2 text-xs font-semibold text-white"
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#0F3D2E] px-4 py-2.5 text-xs font-semibold text-white shadow-lg ring-1 ring-[#C6F135]/40 sm:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
