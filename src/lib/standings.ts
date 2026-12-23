import type { LeagueSettings, Match, Player, PlayerStanding, Week } from '../types/league';
import { tallySets } from './tennis';

function computeRawStandings(
  players: Player[],
  weeks: Week[],
  matches: Match[],
  settings: LeagueSettings
): Omit<PlayerStanding, 'rank' | 'prevRank'>[] {
  const weekOrder = new Map<string, number>();
  [...weeks]
    .sort((a, b) => a.weekNumber - b.weekNumber)
    .forEach((w, idx) => weekOrder.set(w.id, idx));

  const sortedMatches = [...matches]
    .filter((m) => m.status !== 'scheduled' && m.winnerId !== null)
    .sort((a, b) => {
      const wa = weekOrder.get(a.weekId) ?? 0;
      const wb = weekOrder.get(b.weekId) ?? 0;
      if (wa !== wb) return wa - wb;
      return (a.completedAt ?? '').localeCompare(b.completedAt ?? '');
    });

  const byeCounts = new Map<string, number>();
  for (const w of weeks) {
    if (w.byePlayerId) {
      byeCounts.set(w.byePlayerId, (byeCounts.get(w.byePlayerId) ?? 0) + 1);
    }
  }

  const rows = new Map<string, Omit<PlayerStanding, 'rank' | 'prevRank'>>();

  for (const p of players) {
    const byes = byeCounts.get(p.id) ?? 0;
    rows.set(p.id, {
      player: p,
      played: 0,
      wins: 0,
      losses: 0,
      walkoversWon: 0,
      walkoversLost: 0,
      setsWon: 0,
      setsLost: 0,
      setDiff: 0,
      gamesWon: 0,
      gamesLost: 0,
      gameDiff: 0,
      points: byes * settings.pointsBye,
      winPct: 0,
      streak: '—',
      recentResults: [],
      byeCount: byes,
    });
  }

  for (const m of sortedMatches) {
    const r1 = rows.get(m.player1Id);
    const r2 = rows.get(m.player2Id);
    if (!r1 || !r2 || !m.winnerId) continue;

    const p1Won = m.winnerId === m.player1Id;
    const totals = tallySets(m.sets);

    r1.played += 1;
    r2.played += 1;

    if (m.status === 'walkover') {
      if (p1Won) {
        r1.wins += 1;
        r1.walkoversWon += 1;
        r1.points += settings.pointsWin;
        r1.recentResults.push('W');

        r2.losses += 1;
        r2.walkoversLost += 1;
        r2.points += settings.pointsWalkoverLoss;
        r2.recentResults.push('L');
      } else {
        r2.wins += 1;
        r2.walkoversWon += 1;
        r2.points += settings.pointsWin;
        r2.recentResults.push('W');

        r1.losses += 1;
        r1.walkoversLost += 1;
        r1.points += settings.pointsWalkoverLoss;
        r1.recentResults.push('L');
      }
    } else {
      r1.setsWon += totals.p1Sets;
      r1.setsLost += totals.p2Sets;
      r1.gamesWon += totals.p1Games;
      r1.gamesLost += totals.p2Games;

      r2.setsWon += totals.p2Sets;
      r2.setsLost += totals.p1Sets;
      r2.gamesWon += totals.p2Games;
      r2.gamesLost += totals.p1Games;

      if (p1Won) {
        r1.wins += 1;
        r1.points += settings.pointsWin;
        r1.recentResults.push('W');

        r2.losses += 1;
        r2.points += settings.pointsLoss;
        r2.recentResults.push('L');
      } else {
        r2.wins += 1;
        r2.points += settings.pointsWin;
        r2.recentResults.push('W');

        r1.losses += 1;
        r1.points += settings.pointsLoss;
        r1.recentResults.push('L');
      }
    }
  }

  const list = Array.from(rows.values());
  for (const r of list) {
    r.setDiff = r.setsWon - r.setsLost;
    r.gameDiff = r.gamesWon - r.gamesLost;
    r.winPct = r.played > 0 ? r.wins / r.played : 0;

    if (r.recentResults.length > 0) {
      const last = r.recentResults[r.recentResults.length - 1];
      let count = 0;
      for (let i = r.recentResults.length - 1; i >= 0; i--) {
        if (r.recentResults[i] === last) count++;
        else break;
      }
      r.streak = `${last}${count}`;
    }
  }

  // Head-to-head helper between two players
  const h2hDelta = (idA: string, idB: string): number => {
    let aWins = 0;
    let bWins = 0;
    for (const m of sortedMatches) {
      const involvesBoth =
        (m.player1Id === idA && m.player2Id === idB) || (m.player1Id === idB && m.player2Id === idA);
      if (!involvesBoth) continue;
      if (m.winnerId === idA) aWins++;
      else if (m.winnerId === idB) bWins++;
    }
    return aWins - bWins;
  };

  // Primary sort by points -> winPct -> setDiff -> gameDiff -> gamesWon -> name
  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.winPct !== a.winPct) return b.winPct - a.winPct;
    // Direct H2H tiebreaker when points & win% are tied
    const h2h = h2hDelta(b.player.id, a.player.id);
    if (h2h !== 0) return h2h;
    if (b.setDiff !== a.setDiff) return b.setDiff - a.setDiff;
    if (b.gameDiff !== a.gameDiff) return b.gameDiff - a.gameDiff;
    if (b.gamesWon !== a.gamesWon) return b.gamesWon - a.gamesWon;
    return a.player.name.localeCompare(b.player.name);
  });

  return list;
}

export function computeStandings(
  players: Player[],
  weeks: Week[],
  matches: Match[],
  settings: LeagueSettings
): PlayerStanding[] {
  const current = computeRawStandings(players, weeks, matches, settings);

  // Compute previous week's ranks for rank-change indicators
  const sortedWeeks = [...weeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const prevRankMap = new Map<string, number>();

  if (sortedWeeks.length >= 2) {
    const latestWeekId = sortedWeeks[sortedWeeks.length - 1].id;
    const prevWeeks = sortedWeeks.slice(0, -1);
    const prevMatches = matches.filter((m) => m.weekId !== latestWeekId);
    const prevStandings = computeRawStandings(players, prevWeeks, prevMatches, settings);
    prevStandings.forEach((row, idx) => {
      if (row.played > 0) prevRankMap.set(row.player.id, idx + 1);
    });
  }

  return current.map((row, idx) => ({
    ...row,
    rank: idx + 1,
    prevRank: prevRankMap.get(row.player.id) ?? null,
  }));
}

export function getPlayerMatchHistory(playerId: string, matches: Match[], weeks: Week[]): Match[] {
  const weekNum = new Map(weeks.map((w) => [w.id, w.weekNumber]));
  return matches
    .filter((m) => m.player1Id === playerId || m.player2Id === playerId)
    .sort((a, b) => (weekNum.get(b.weekId) ?? 0) - (weekNum.get(a.weekId) ?? 0));
}

export function getPlayerOpponentSummary(
  playerId: string,
  players: Player[],
  matches: Match[]
): { playedIds: Map<string, number>; unplayedPlayers: Player[] } {
  const playedIds = new Map<string, number>();
  for (const m of matches) {
    if (m.player1Id === playerId) {
      playedIds.set(m.player2Id, (playedIds.get(m.player2Id) ?? 0) + 1);
    } else if (m.player2Id === playerId) {
      playedIds.set(m.player1Id, (playedIds.get(m.player1Id) ?? 0) + 1);
    }
  }
  const unplayedPlayers = players.filter((p) => p.id !== playerId && p.active && !playedIds.has(p.id));
  return { playedIds, unplayedPlayers };
}
