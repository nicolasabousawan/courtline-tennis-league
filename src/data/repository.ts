import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  setDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type { LeagueSettings, LeagueState, Match, Player, Week } from '../types/league';
import { createDemoState } from './seed';

const STORAGE_KEY = 'courtline_league_state_v1';

export type BackendMode = 'firebase' | 'local';

export interface LeagueRepository {
  mode: BackendMode;
  load(): Promise<LeagueState>;
  saveSettings(settings: LeagueSettings): Promise<void>;
  upsertPlayer(player: Player): Promise<void>;
  deletePlayer(playerId: string): Promise<void>;
  createWeekWithMatches(week: Week, matches: Match[]): Promise<void>;
  deleteWeek(weekId: string): Promise<void>;
  upsertMatch(match: Match): Promise<void>;
  updateWeekMatches(week: Week, matches: Match[]): Promise<void>;
  replaceAll(state: LeagueState): Promise<void>;
  subscribe(onChange: () => void): () => void;
}

class LocalLeagueRepository implements LeagueRepository {
  mode: BackendMode = 'local';

  private readSync(): LeagueState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const demo = createDemoState();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
        return demo;
      }
      return JSON.parse(raw) as LeagueState;
    } catch {
      const demo = createDemoState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
      return demo;
    }
  }

  private writeSync(state: LeagueState): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  async load(): Promise<LeagueState> {
    return this.readSync();
  }

  async saveSettings(settings: LeagueSettings): Promise<void> {
    const state = this.readSync();
    state.settings = settings;
    this.writeSync(state);
  }

  async upsertPlayer(player: Player): Promise<void> {
    const state = this.readSync();
    const idx = state.players.findIndex((p) => p.id === player.id);
    if (idx >= 0) state.players[idx] = player;
    else state.players.push(player);
    this.writeSync(state);
  }

  async deletePlayer(playerId: string): Promise<void> {
    const state = this.readSync();
    state.players = state.players.filter((p) => p.id !== playerId);
    state.matches = state.matches.filter((m) => m.player1Id !== playerId && m.player2Id !== playerId);
    state.weeks = state.weeks.map((w) => ({
      ...w,
      byePlayerId: w.byePlayerId === playerId ? null : w.byePlayerId,
      outPlayerIds: w.outPlayerIds.filter((id) => id !== playerId),
    }));
    this.writeSync(state);
  }

  async createWeekWithMatches(week: Week, matches: Match[]): Promise<void> {
    const state = this.readSync();
    state.weeks.push(week);
    state.matches.push(...matches);
    this.writeSync(state);
  }

  async deleteWeek(weekId: string): Promise<void> {
    const state = this.readSync();
    state.weeks = state.weeks.filter((w) => w.id !== weekId);
    state.matches = state.matches.filter((m) => m.weekId !== weekId);
    this.writeSync(state);
  }

  async upsertMatch(match: Match): Promise<void> {
    const state = this.readSync();
    const idx = state.matches.findIndex((m) => m.id === match.id);
    if (idx >= 0) state.matches[idx] = match;
    else state.matches.push(match);
    this.writeSync(state);
  }

  async updateWeekMatches(week: Week, matches: Match[]): Promise<void> {
    const state = this.readSync();
    state.weeks = state.weeks.map((w) => (w.id === week.id ? week : w));
    state.matches = state.matches.filter((m) => m.weekId !== week.id).concat(matches);
    this.writeSync(state);
  }

  async replaceAll(state: LeagueState): Promise<void> {
    this.writeSync(state);
  }

  subscribe(onChange: () => void): () => void {
    const handler = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) onChange();
    };
    window.addEventListener('storage', handler);
    return () => window.removeEventListener('storage', handler);
  }
}

function serializeMatch(m: Match) {
  return {
    id: m.id,
    weekId: m.weekId,
    player1Id: m.player1Id,
    player2Id: m.player2Id,
    sets: m.sets,
    winnerId: m.winnerId ?? null,
    status: m.status,
    submittedBy: m.submittedBy ?? null,
    completedAt: m.completedAt ?? null,
    court: m.court ?? null,
    notes: m.notes ?? null,
  };
}

function deserializeMatch(data: Record<string, unknown>, id: string): Match {
  return {
    id: (data.id as string) ?? id,
    weekId: data.weekId as string,
    player1Id: data.player1Id as string,
    player2Id: data.player2Id as string,
    sets: (data.sets as Match['sets']) ?? [],
    winnerId: (data.winnerId as string | null) ?? null,
    status: data.status as Match['status'],
    submittedBy: (data.submittedBy as string | null) ?? undefined,
    completedAt: (data.completedAt as string | null) ?? undefined,
    court: (data.court as string | null) ?? undefined,
    notes: (data.notes as string | null) ?? undefined,
  };
}

class FirestoreLeagueRepository implements LeagueRepository {
  mode: BackendMode = 'firebase';
  private app: FirebaseApp;
  private auth: Auth;
  private db: Firestore;
  private authReady: Promise<void>;

  constructor(config: {
    apiKey: string;
    authDomain: string;
    projectId: string;
    storageBucket?: string;
    messagingSenderId?: string;
    appId: string;
  }) {
    this.app = initializeApp(config);
    this.auth = getAuth(this.app);
    this.db = getFirestore(this.app);
    this.authReady = signInAnonymously(this.auth).then(() => undefined);
  }

  private async ensureAuth(): Promise<void> {
    await this.authReady;
    if (this.auth.currentUser) {
      await this.auth.currentUser.getIdToken();
    }
  }

  async load(): Promise<LeagueState> {
    await this.ensureAuth();
    const [settingsSnap, playersSnap, weeksSnap, matchesSnap] = await Promise.all([
      getDoc(doc(this.db, 'league_settings', 'default')),
      getDocs(collection(this.db, 'players')),
      getDocs(collection(this.db, 'weeks')),
      getDocs(collection(this.db, 'matches')),
    ]);

    const demo = createDemoState();
    const settings: LeagueSettings = settingsSnap.exists()
      ? (settingsSnap.data() as LeagueSettings)
      : demo.settings;

    const players: Player[] = playersSnap.docs
      .map((d) => d.data() as Player)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const weeks: Week[] = weeksSnap.docs
      .map((d) => d.data() as Week)
      .sort((a, b) => a.weekNumber - b.weekNumber);

    const matches: Match[] = matchesSnap.docs.map((d) =>
      deserializeMatch(d.data() as Record<string, unknown>, d.id)
    );

    // First-run bootstrap: if Firestore project is empty, seed the settings doc cleanly
    if (!settingsSnap.exists()) {
      await setDoc(doc(this.db, 'league_settings', 'default'), demo.settings);
    }

    return { settings, players, weeks, matches };
  }

  async saveSettings(settings: LeagueSettings): Promise<void> {
    await this.ensureAuth();
    await setDoc(doc(this.db, 'league_settings', 'default'), {
      name: settings.name,
      season: settings.season,
      location: settings.location,
      matchFormat: settings.matchFormat,
      pointsWin: settings.pointsWin,
      pointsLoss: settings.pointsLoss,
      pointsWalkoverLoss: settings.pointsWalkoverLoss,
      pointsBye: settings.pointsBye,
      commissionerPin: settings.commissionerPin,
    });
  }

  async upsertPlayer(player: Player): Promise<void> {
    await this.ensureAuth();
    await setDoc(doc(this.db, 'players', player.id), {
      id: player.id,
      name: player.name,
      ntrp: player.ntrp,
      contact: player.contact,
      active: player.active,
      avatarColor: player.avatarColor,
      createdAt: player.createdAt,
    });
  }

  async deletePlayer(playerId: string): Promise<void> {
    await this.ensureAuth();
    const [matchesSnap, weeksSnap] = await Promise.all([
      getDocs(collection(this.db, 'matches')),
      getDocs(collection(this.db, 'weeks')),
    ]);

    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'players', playerId));

    for (const d of matchesSnap.docs) {
      const m = d.data() as Match;
      if (m.player1Id === playerId || m.player2Id === playerId) {
        batch.delete(d.ref);
      }
    }

    for (const d of weeksSnap.docs) {
      const w = d.data() as Week;
      if (w.byePlayerId === playerId || w.outPlayerIds.includes(playerId)) {
        batch.set(d.ref, {
          ...w,
          byePlayerId: w.byePlayerId === playerId ? null : w.byePlayerId,
          outPlayerIds: w.outPlayerIds.filter((id) => id !== playerId),
        });
      }
    }

    await batch.commit();
  }

  async createWeekWithMatches(week: Week, matches: Match[]): Promise<void> {
    await this.ensureAuth();
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'weeks', week.id), {
      id: week.id,
      weekNumber: week.weekNumber,
      label: week.label,
      startDate: week.startDate,
      endDate: week.endDate,
      byePlayerId: week.byePlayerId ?? null,
      outPlayerIds: week.outPlayerIds ?? [],
      createdAt: week.createdAt,
    });
    for (const m of matches) {
      batch.set(doc(this.db, 'matches', m.id), serializeMatch(m));
    }
    await batch.commit();
  }

  async deleteWeek(weekId: string): Promise<void> {
    await this.ensureAuth();
    const matchesSnap = await getDocs(collection(this.db, 'matches'));
    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'weeks', weekId));
    for (const d of matchesSnap.docs) {
      if ((d.data() as Match).weekId === weekId) {
        batch.delete(d.ref);
      }
    }
    await batch.commit();
  }

  async upsertMatch(match: Match): Promise<void> {
    await this.ensureAuth();
    await setDoc(doc(this.db, 'matches', match.id), serializeMatch(match));
  }

  async updateWeekMatches(week: Week, matches: Match[]): Promise<void> {
    await this.ensureAuth();
    const existingSnap = await getDocs(collection(this.db, 'matches'));
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'weeks', week.id), {
      id: week.id,
      weekNumber: week.weekNumber,
      label: week.label,
      startDate: week.startDate,
      endDate: week.endDate,
      byePlayerId: week.byePlayerId ?? null,
      outPlayerIds: week.outPlayerIds ?? [],
      createdAt: week.createdAt,
    });
    for (const d of existingSnap.docs) {
      if ((d.data() as Match).weekId === week.id) {
        batch.delete(d.ref);
      }
    }
    for (const m of matches) {
      batch.set(doc(this.db, 'matches', m.id), serializeMatch(m));
    }
    await batch.commit();
  }

  async replaceAll(state: LeagueState): Promise<void> {
    await this.ensureAuth();
    const [playersSnap, weeksSnap, matchesSnap] = await Promise.all([
      getDocs(collection(this.db, 'players')),
      getDocs(collection(this.db, 'weeks')),
      getDocs(collection(this.db, 'matches')),
    ]);

    const delBatch = writeBatch(this.db);
    playersSnap.docs.forEach((d) => delBatch.delete(d.ref));
    weeksSnap.docs.forEach((d) => delBatch.delete(d.ref));
    matchesSnap.docs.forEach((d) => delBatch.delete(d.ref));
    await delBatch.commit();

    const insBatch = writeBatch(this.db);
    insBatch.set(doc(this.db, 'league_settings', 'default'), state.settings);
    for (const p of state.players) {
      insBatch.set(doc(this.db, 'players', p.id), p);
    }
    for (const w of state.weeks) {
      insBatch.set(doc(this.db, 'weeks', w.id), {
        ...w,
        byePlayerId: w.byePlayerId ?? null,
        outPlayerIds: w.outPlayerIds ?? [],
      });
    }
    for (const m of state.matches) {
      insBatch.set(doc(this.db, 'matches', m.id), serializeMatch(m));
    }
    await insBatch.commit();
  }

  subscribe(onChange: () => void): () => void {
    let active = true;
    const unsubs: Array<() => void> = [];

    void this.ensureAuth().then(() => {
      if (!active) return;
      let initialized = 0;
      const notifyAfterInit = () => {
        initialized++;
        if (initialized > 4) onChange();
      };
      const onErr = (err: Error) => {
        console.warn('Firestore realtime listener warning:', err.message);
      };
      unsubs.push(onSnapshot(doc(this.db, 'league_settings', 'default'), notifyAfterInit, onErr));
      unsubs.push(onSnapshot(collection(this.db, 'players'), notifyAfterInit, onErr));
      unsubs.push(onSnapshot(collection(this.db, 'weeks'), notifyAfterInit, onErr));
      unsubs.push(onSnapshot(collection(this.db, 'matches'), notifyAfterInit, onErr));
    });

    return () => {
      active = false;
      unsubs.forEach((fn) => fn());
    };
  }
}

export function createRepository(): LeagueRepository {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;
  const appId = import.meta.env.VITE_FIREBASE_APP_ID as string | undefined;

  if (apiKey?.trim() && authDomain?.trim() && projectId?.trim() && appId?.trim()) {
    return new FirestoreLeagueRepository({
      apiKey: apiKey.trim(),
      authDomain: authDomain.trim(),
      projectId: projectId.trim(),
      storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim(),
      messagingSenderId: (
        import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined
      )?.trim(),
      appId: appId.trim(),
    });
  }
  return new LocalLeagueRepository();
}

// Re-export deleteDoc reference cleanly if needed for future extensions
export { deleteDoc };
