import { describe, expect, it } from 'vitest';
import { generateWeeklyPairings } from './pairing';
import { computeStandings } from './standings';
import { validateAndEvaluateSets } from './tennis';
import type { LeagueSettings, Match, Player, Week } from '../types/league';

const makePlayers = (count: number): Player[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    ntrp: i % 2 === 0 ? '4.0' : '4.5',
    contact: '',
    active: true,
    avatarColor: '#0F3D2E',
    createdAt: '2026-01-01',
  }));

const defaultSettings: LeagueSettings = {
  name: 'Test League',
  season: 'Spring 2027',
  location: 'Mission Bay Courts',
  matchFormat: 'best_of_3_tb',
  pointsWin: 3,
  pointsLoss: 1,
  pointsWalkoverLoss: 0,
  pointsBye: 0,
  commissionerPin: '1234',
};

describe('generateWeeklyPairings', () => {
  it('generates zero repeat matchups across a full 7-week round-robin for 8 players', () => {
    const players = makePlayers(8);
    const weeks: Week[] = [];
    const matches: Match[] = [];

    for (let w = 1; w <= 7; w++) {
      const res = generateWeeklyPairings(players, weeks, matches, { seed: 100 + w });
      expect(res.byePlayerId).toBeNull();
      expect(res.pairings).toHaveLength(4);
      expect(res.repeatCount).toBe(0);

      const weekId = `w${w}`;
      weeks.push({
        id: weekId,
        weekNumber: w,
        label: `Week ${w}`,
        startDate: '2027-01-01',
        endDate: '2027-01-07',
        byePlayerId: null,
        outPlayerIds: [],
        createdAt: '2027-01-01',
      });
      res.pairings.forEach(([p1, p2], idx) => {
        matches.push({
          id: `${weekId}-m${idx}`,
          weekId,
          player1Id: p1,
          player2Id: p2,
          sets: [],
          winnerId: null,
          status: 'scheduled',
        });
      });
    }
  });

  it('fairly rotates byes for odd player counts (no player gets 2 byes before everyone gets 1)', () => {
    const players = makePlayers(7);
    const weeks: Week[] = [];
    const matches: Match[] = [];
    const seenByes = new Set<string>();

    for (let w = 1; w <= 7; w++) {
      const res = generateWeeklyPairings(players, weeks, matches, { seed: 500 + w });
      expect(res.byePlayerId).not.toBeNull();
      expect(res.repeatCount).toBe(0);
      if (res.byePlayerId) seenByes.add(res.byePlayerId);

      const weekId = `w${w}`;
      weeks.push({
        id: weekId,
        weekNumber: w,
        label: `Week ${w}`,
        startDate: '2027-01-01',
        endDate: '2027-01-07',
        byePlayerId: res.byePlayerId,
        outPlayerIds: [],
        createdAt: '2027-01-01',
      });
      res.pairings.forEach(([p1, p2], idx) => {
        matches.push({
          id: `${weekId}-m${idx}`,
          weekId,
          player1Id: p1,
          player2Id: p2,
          sets: [],
          winnerId: null,
          status: 'scheduled',
        });
      });
    }

    expect(seenByes.size).toBe(7);
  });
});

describe('validateAndEvaluateSets', () => {
  it('validates a 3-set match with a 10-point match tiebreak and counts TB as 1 game', () => {
    const res = validateAndEvaluateSets(
      [
        { p1: 6, p2: 4 },
        { p1: 4, p2: 6 },
        { p1: 10, p2: 7, isMatchTiebreak: true },
      ],
      'completed',
      null,
      'best_of_3_tb'
    );
    expect(res.valid).toBe(true);
    expect(res.winnerSide).toBe(1);
    expect(res.p1Sets).toBe(2);
    expect(res.p2Sets).toBe(1);
    expect(res.p1Games).toBe(11);
    expect(res.p2Games).toBe(10);
  });

  it('rejects invalid set score like 6-5', () => {
    const res = validateAndEvaluateSets(
      [
        { p1: 6, p2: 5 },
        { p1: 6, p2: 2 },
      ],
      'completed',
      null,
      'best_of_3_tb'
    );
    expect(res.valid).toBe(false);
  });
});

describe('computeStandings', () => {
  it('ranks by points, then H2H and set/game differential', () => {
    const players = makePlayers(3);
    const weeks: Week[] = [
      {
        id: 'w1',
        weekNumber: 1,
        label: 'Week 1',
        startDate: '2027-01-01',
        endDate: '2027-01-07',
        byePlayerId: 'p3',
        outPlayerIds: [],
        createdAt: '2027-01-01',
      },
      {
        id: 'w2',
        weekNumber: 2,
        label: 'Week 2',
        startDate: '2027-01-08',
        endDate: '2027-01-14',
        byePlayerId: 'p2',
        outPlayerIds: [],
        createdAt: '2027-01-08',
      },
    ];
    const matches: Match[] = [
      {
        id: 'm1',
        weekId: 'w1',
        player1Id: 'p1',
        player2Id: 'p2',
        sets: [
          { p1: 6, p2: 3 },
          { p1: 6, p2: 4 },
        ],
        winnerId: 'p1',
        status: 'completed',
      },
      {
        id: 'm2',
        weekId: 'w2',
        player1Id: 'p1',
        player2Id: 'p3',
        sets: [
          { p1: 4, p2: 6 },
          { p1: 3, p2: 6 },
        ],
        winnerId: 'p3',
        status: 'completed',
      },
    ];

    const standings = computeStandings(players, weeks, matches, defaultSettings);
    // p1 has 4 pts (1W, 1L), p3 has 3 pts (1W, 0L), p2 has 1 pt (0W, 1L)
    expect(standings[0].player.id).toBe('p1');
    expect(standings[0].points).toBe(4);
    expect(standings[1].player.id).toBe('p3');
    expect(standings[1].points).toBe(3);
    expect(standings[2].player.id).toBe('p2');
    expect(standings[2].points).toBe(1);
  });
});
