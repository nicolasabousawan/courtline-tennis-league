import { useRef, useState } from 'react';
import { Cloud, Database, Download, RotateCcw, Save, Upload } from 'lucide-react';
import type { LeagueSettings, LeagueState, MatchFormat } from '../types/league';
import type { BackendMode } from '../data/repository';

interface SettingsViewProps {
  state: LeagueState;
  backendMode: BackendMode;
  onSaveSettings: (settings: LeagueSettings) => Promise<void>;
  onImportState: (state: LeagueState) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function SettingsView({
  state,
  backendMode,
  onSaveSettings,
  onImportState,
  onResetDemo,
}: SettingsViewProps) {
  const [form, setForm] = useState<LeagueSettings>(state.settings);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(form);
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `courtline-league-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as LeagueState;
      if (!parsed.settings || !Array.isArray(parsed.players) || !Array.isArray(parsed.weeks)) {
        alert('Invalid league backup file.');
        return;
      }
      await onImportState(parsed);
    } catch {
      alert('Could not parse JSON backup file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_0.8fr]">
      {/* League Configuration Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs"
      >
        <div>
          <h2 className="font-display text-lg font-semibold text-[#0F3D2E]">
            League & Scoring Rules
          </h2>
          <p className="text-xs text-stone-500">
            Changes immediately recalculate standings across all weeks.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-stone-600">League Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F3D2E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Season</label>
            <input
              type="text"
              value={form.season}
              onChange={(e) => setForm({ ...form, season: e.target.value })}
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F3D2E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">
              Courts / Location
            </label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F3D2E]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">Match Format</label>
            <select
              value={form.matchFormat}
              onChange={(e) => setForm({ ...form, matchFormat: e.target.value as MatchFormat })}
              className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#0F3D2E]"
            >
              <option value="best_of_3_tb">Best of 3 Sets (10-pt 3rd-set TB)</option>
              <option value="best_of_3">Best of 3 Full Sets</option>
              <option value="pro_set_8">8-Game Pro Set</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-600">
              Commissioner PIN
            </label>
            <input
              type="text"
              value={form.commissionerPin}
              onChange={(e) => setForm({ ...form, commissionerPin: e.target.value })}
              className="font-score w-full rounded-xl border border-stone-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#0F3D2E]"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-stone-500">
            Leaderboard Points System
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ['pointsWin', 'Match Win'],
                ['pointsLoss', 'Played Loss'],
                ['pointsWalkoverLoss', 'W/O Loss'],
                ['pointsBye', 'Weekly Bye'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="mb-1 block text-[11px] font-medium text-stone-500">{label}</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={form[key]}
                  onChange={(e) =>
                    setForm({ ...form, [key]: parseInt(e.target.value, 10) || 0 })
                  }
                  className="font-score w-full rounded-xl border border-stone-200 px-3 py-2 text-center text-sm font-bold outline-none focus:border-[#0F3D2E]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end border-t border-stone-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F3D2E] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#15523E]"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Cloud Sync & Data Management Card */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2.5">
            {backendMode === 'firebase' ? (
              <Cloud className="h-5 w-5 text-emerald-600" />
            ) : (
              <Database className="h-5 w-5 text-[#C85A32]" />
            )}
            <div>
              <h3 className="font-semibold text-stone-900">
                {backendMode === 'firebase'
                  ? 'Google Cloud Firestore Sync Active'
                  : 'Local Prototype Mode'}
              </h3>
              <p className="text-xs text-stone-500">
                {backendMode === 'firebase'
                  ? 'Real-time multi-user sync enabled across players’ phones via Firestore.'
                  : 'Stored in browser localStorage. Ready for Google Cloud / Firebase deploy.'}
              </p>
            </div>
          </div>

          {backendMode === 'local' && (
            <div className="mt-4 space-y-2 rounded-xl border border-stone-200 bg-[#FAF9F6] p-3.5 text-xs text-stone-600">
              <div className="font-semibold text-stone-800">
                Go live on Google Cloud (Firebase Firestore + Hosting):
              </div>
              <ol className="list-inside list-decimal space-y-1">
                <li>
                  Enable <span className="font-semibold">Cloud Firestore</span> &{' '}
                  <span className="font-semibold">Anonymous Auth</span> in Firebase Console
                </li>
                <li>
                  Copy your Firebase Web App config keys into{' '}
                  <code className="rounded bg-stone-200/70 px-1">.env</code> (see{' '}
                  <code className="rounded bg-stone-200/70 px-1">.env.example</code>)
                </li>
                <li>
                  Run <code className="rounded bg-stone-200/70 px-1">npm run deploy</code> to push
                  Hosting + <code className="rounded bg-stone-200/70 px-1">firestore.rules</code>
                </li>
              </ol>
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
          <h3 className="text-sm font-semibold text-stone-900">Backup & Demo Data</h3>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Reset league back to the 8-player demo season?')) {
                  void onResetDemo();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100/60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
