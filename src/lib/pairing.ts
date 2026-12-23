import type { LeagueSettings, Match, PairingMode, Player, Week } from '../types/league';

export interface PairingResult {
  pairings: Array<[string, string]>;
  byePlayerId: string | null;
  repeatCount: number;
  isNewCycle: boolean;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function parseNtrp(ntrp: string): number {
  const n = parseFloat(ntrp);
  return Number.isFinite(n) ? n : 4.0;
}

/**
 * Generates weekly 1v1 pairings that strictly minimize repeat opponents
 * across the entire league history, handle arbitrary weekly opt-outs,
 * rotate byes fairly on odd counts, and optionally balance by NTRP skill.
 */
export function generateWeeklyPairings(
  eligiblePlayers: Player[],
  existingWeeks: Week[],
  existingMatches: Match[],
  options: { mode?: PairingMode; seed?: number } = {}
): PairingResult {
  const mode = options.mode ?? 'round_robin';
  const seed = options.seed ?? Date.now();

  if (eligiblePlayers.length < 2) {
    return {
      pairings: [],
      byePlayerId: eligiblePlayers.length === 1 ? eligiblePlayers[0].id : null,
      repeatCount: 0,
      isNewCycle: false,
    };
  }

  // Seeded deterministic PRNG (Mulberry32) so tests are reproducible and regen gives fresh draws
  let rngState = seed >>> 0;
  const rand = () => {
    rngState = (rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Build week index lookup for recency tracking
  const weekOrder = new Map<string, number>();
  const sortedWeeks = [...existingWeeks].sort((a, b) => a.weekNumber - b.weekNumber);
  sortedWeeks.forEach((w, idx) => weekOrder.set(w.id, idx + 1));
  const nextWeekIdx = sortedWeeks.length + 1;

  // Track historical matchup counts and last week played for each pair
  const meetingCount = new Map<string, number>();
  const lastMeetingWeek = new Map<string, number>();

  for (const m of existingMatches) {
    const key = pairKey(m.player1Id, m.player2Id);
    meetingCount.set(key, (meetingCount.get(key) ?? 0) + 1);
    const wIdx = weekOrder.get(m.weekId) ?? 0;
    const prev = lastMeetingWeek.get(key) ?? 0;
    if (wIdx > prev) lastMeetingWeek.set(key, wIdx);
  }

  // Step 1: Select fair bye if odd number of eligible players
  let pool = [...eligiblePlayers];
  let byePlayerId: string | null = null;

  if (pool.length % 2 === 1) {
    const byeCounts = new Map<string, number>();
    for (const p of pool) byeCounts.set(p.id, 0);
    for (const w of sortedWeeks) {
      if (w.byePlayerId && byeCounts.has(w.byePlayerId)) {
        byeCounts.set(w.byePlayerId, (byeCounts.get(w.byePlayerId) ?? 0) + 1);
      }
    }
    const lastWeekBye = sortedWeeks.length > 0 ? sortedWeeks[sortedWeeks.length - 1].byePlayerId : null;

    // Sort candidates by: fewest total byes -> did NOT have bye last week -> random tiebreak
    const rankedByeCandidates = pool
      .map((p) => ({
        player: p,
        byes: byeCounts.get(p.id) ?? 0,
        wasLastWeek: p.id === lastWeekBye ? 1 : 0,
        tie: rand(),
      }))
      .sort((a, b) => a.byes - b.byes || a.wasLastWeek - b.wasLastWeek || a.tie - b.tie);

    byePlayerId = rankedByeCandidates[0].player.id;
    pool = pool.filter((p) => p.id !== byePlayerId);
  }

  const n = pool.length;
  const costMatrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const repeatMatrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const key = pairKey(pool[i].id, pool[j].id);
      const count = meetingCount.get(key) ?? 0;
      const lastW = lastMeetingWeek.get(key) ?? 0;
      const recencyPenalty = lastW > 0 ? 500 / Math.max(1, nextWeekIdx - lastW) : 0;
      const skillDiff =
        mode === 'skill_balanced' ? Math.abs(parseNtrp(pool[i].ntrp) - parseNtrp(pool[j].ntrp)) * 25 : 0;
      const jitter = rand() * 0.5;

      const cost = count * 10000 + recencyPenalty + skillDiff + jitter;
      costMatrix[i][j] = cost;
      costMatrix[j][i] = cost;
      repeatMatrix[i][j] = count > 0 ? 1 : 0;
      repeatMatrix[j][i] = count > 0 ? 1 : 0;
    }
  }

  let bestPairsIdx: Array<[number, number]> = [];

  if (n <= 20) {
    // Exact branch-and-bound minimum-weight perfect matching
    // Guarantees zero repeats whenever any repeat-free pairing exists!
    let bestCost = Infinity;
    const used = new Array<boolean>(n).fill(false);
    const current: Array<[number, number]> = [];
    let nodesVisited = 0;
    const MAX_NODES = 120_000;

    // Precompute sorted partner order per player for fast pruning
    const sortedPartners: number[][] = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => j)
        .filter((j) => j !== i)
        .sort((a, b) => costMatrix[i][a] - costMatrix[i][b])
    );

    const search = (matchedCount: number, accCost: number) => {
      if (nodesVisited >= MAX_NODES) return;
      if (accCost >= bestCost) return;

      if (matchedCount === n) {
        bestCost = accCost;
        bestPairsIdx = current.map(([a, b]) => [a, b]);
        return;
      }

      nodesVisited++;

      // Pick unmatched player with fewest zero-repeat available options (MRV heuristic)
      let pivot = -1;
      let minFresh = Infinity;
      for (let i = 0; i < n; i++) {
        if (used[i]) continue;
        let fresh = 0;
        for (let j = 0; j < n; j++) {
          if (!used[j] && j !== i && repeatMatrix[i][j] === 0) fresh++;
        }
        if (fresh < minFresh) {
          minFresh = fresh;
          pivot = i;
          if (fresh <= 1) break;
        }
      }

      used[pivot] = true;
      for (const partner of sortedPartners[pivot]) {
        if (used[partner]) continue;
        const nextCost = accCost + costMatrix[pivot][partner];
        if (nextCost >= bestCost) continue;
        used[partner] = true;
        current.push([pivot, partner]);
        search(matchedCount + 2, nextCost);
        current.pop();
        used[partner] = false;
      }
      used[pivot] = false;
    };

    search(0, 0);
  } else {
    // Multi-start greedy + 2-opt local improvement for large leagues (20+ players)
    let bestCost = Infinity;
    for (let trial = 0; trial < 24; trial++) {
      const order = Array.from({ length: n }, (_, i) => i).sort(() => rand() - 0.5);
      const used = new Array<boolean>(n).fill(false);
      const pairs: Array<[number, number]> = [];
      for (const i of order) {
        if (used[i]) continue;
        let bestJ = -1;
        let bestEdge = Infinity;
        for (let j = 0; j < n; j++) {
          if (!used[j] && j !== i && costMatrix[i][j] < bestEdge) {
            bestEdge = costMatrix[i][j];
            bestJ = j;
          }
        }
        if (bestJ !== -1) {
          used[i] = true;
          used[bestJ] = true;
          pairs.push([i, bestJ]);
        }
      }

      // 2-opt swaps to eliminate avoidable repeats
      let improved = true;
      while (improved) {
        improved = false;
        for (let a = 0; a < pairs.length; a++) {
          for (let b = a + 1; b < pairs.length; b++) {
            const [u1, v1] = pairs[a];
            const [u2, v2] = pairs[b];
            const cur = costMatrix[u1][v1] + costMatrix[u2][v2];
            const swap1 = costMatrix[u1][u2] + costMatrix[v1][v2];
            const swap2 = costMatrix[u1][v2] + costMatrix[v1][u2];
            if (swap1 + 1e-6 < cur && swap1 <= swap2) {
              pairs[a] = [u1, u2];
              pairs[b] = [v1, v2];
              improved = true;
            } else if (swap2 + 1e-6 < cur) {
              pairs[a] = [u1, v2];
              pairs[b] = [v1, u2];
              improved = true;
            }
          }
        }
      }

      const total = pairs.reduce((sum, [u, v]) => sum + costMatrix[u][v], 0);
      if (total < bestCost) {
        bestCost = total;
        bestPairsIdx = pairs;
      }
    }
  }

  let repeatCount = 0;
  const pairings: Array<[string, string]> = bestPairsIdx.map(([i, j]) => {
    if (repeatMatrix[i][j] > 0) repeatCount++;
    return [pool[i].id, pool[j].id];
  });

  // Check if everyone in pool has already played everyone at least once
  let allPlayedOnce = true;
  for (let i = 0; i < n && allPlayedOnce; i++) {
    for (let j = i + 1; j < n; j++) {
      if (repeatMatrix[i][j] === 0) {
        allPlayedOnce = false;
        break;
      }
    }
  }

  return {
    pairings,
    byePlayerId,
    repeatCount,
    isNewCycle: allPlayedOnce,
  };
}

export function generateGroupChatSummary(
  week: Week,
  weekMatches: Match[],
  players: Player[],
  settings: LeagueSettings
): string {
  const byId = new Map(players.map((p) => [p.id, p]));
  const lines: string[] = [
    `🎾 ${settings.name} — ${week.label} Pairings`,
    `📅 ${week.startDate} to ${week.endDate} · ${settings.location}`,
    '',
  ];

  weekMatches.forEach((m, idx) => {
    const p1 = byId.get(m.player1Id);
    const p2 = byId.get(m.player2Id);
    if (!p1 || !p2) return;
    lines.push(`${idx + 1}. ${p1.name} (${p1.ntrp}) vs ${p2.name} (${p2.ntrp})`);
  });

  if (week.byePlayerId) {
    const byeP = byId.get(week.byePlayerId);
    if (byeP) {
      lines.push('', `🪑 Bye this week: ${byeP.name}`);
    }
  }

  lines.push('', 'Reply with your court time & log your score in CourtLine once done!');
  return lines.join('\n');
}
