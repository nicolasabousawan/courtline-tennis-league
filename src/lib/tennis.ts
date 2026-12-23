import type { Match, MatchFormat, MatchStatus, SetScore } from '../types/league';

export interface EvaluatedScore {
  valid: boolean;
  error?: string;
  winnerSide: 1 | 2 | null;
  p1Sets: number;
  p2Sets: number;
  p1Games: number;
  p2Games: number;
}

export function isValidStandardSet(a: number, b: number): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  if (hi === 6 && lo <= 4) return true;
  if (hi === 7 && (lo === 5 || lo === 6)) return true;
  return false;
}

export function isValidMatchTiebreak(a: number, b: number): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return hi >= 10 && hi - lo >= 2;
}

export function isValidProSet8(a: number, b: number): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  if (hi === 8 && lo <= 6) return true;
  if (hi === 9 && (lo === 7 || lo === 8)) return true;
  return false;
}

export function tallySets(sets: SetScore[]): {
  p1Sets: number;
  p2Sets: number;
  p1Games: number;
  p2Games: number;
} {
  let p1Sets = 0;
  let p2Sets = 0;
  let p1Games = 0;
  let p2Games = 0;

  for (const s of sets) {
    if (s.p1 > s.p2) p1Sets += 1;
    else if (s.p2 > s.p1) p2Sets += 1;

    // USTA standard: a 10-point match tiebreak counts as 1 game (1-0) for game differential
    if (s.isMatchTiebreak) {
      if (s.p1 > s.p2) p1Games += 1;
      else if (s.p2 > s.p1) p2Games += 1;
    } else {
      p1Games += s.p1;
      p2Games += s.p2;
    }
  }

  return { p1Sets, p2Sets, p1Games, p2Games };
}

export function validateAndEvaluateSets(
  sets: SetScore[],
  status: MatchStatus,
  manualWinnerSide: 1 | 2 | null,
  format: MatchFormat
): EvaluatedScore {
  if (status === 'scheduled') {
    return {
      valid: true,
      winnerSide: null,
      p1Sets: 0,
      p2Sets: 0,
      p1Games: 0,
      p2Games: 0,
    };
  }

  if (status === 'walkover') {
    if (!manualWinnerSide) {
      return {
        valid: false,
        error: 'Select the player who won by walkover.',
        winnerSide: null,
        p1Sets: 0,
        p2Sets: 0,
        p1Games: 0,
        p2Games: 0,
      };
    }
    return {
      valid: true,
      winnerSide: manualWinnerSide,
      p1Sets: 0,
      p2Sets: 0,
      p1Games: 0,
      p2Games: 0,
    };
  }

  if (status === 'retired') {
    if (!manualWinnerSide) {
      return {
        valid: false,
        error: 'Select the match winner for a retirement.',
        winnerSide: null,
        p1Sets: 0,
        p2Sets: 0,
        p1Games: 0,
        p2Games: 0,
      };
    }
    const totals = tallySets(sets);
    return {
      valid: true,
      winnerSide: manualWinnerSide,
      ...totals,
    };
  }

  // Completed match validation
  if (sets.length === 0) {
    return {
      valid: false,
      error: 'Enter at least one completed set score.',
      winnerSide: null,
      p1Sets: 0,
      p2Sets: 0,
      p1Games: 0,
      p2Games: 0,
    };
  }

  if (format === 'pro_set_8') {
    if (sets.length !== 1) {
      return {
        valid: false,
        error: '8-game pro set matches should have exactly 1 set.',
        winnerSide: null,
        p1Sets: 0,
        p2Sets: 0,
        p1Games: 0,
        p2Games: 0,
      };
    }
    const s = sets[0];
    if (!isValidProSet8(s.p1, s.p2)) {
      return {
        valid: false,
        error: 'Invalid 8-game pro set score (e.g., 8-5, 8-6, 9-7, or 9-8).',
        winnerSide: null,
        p1Sets: 0,
        p2Sets: 0,
        p1Games: 0,
        p2Games: 0,
      };
    }
    const totals = tallySets(sets);
    return {
      valid: true,
      winnerSide: s.p1 > s.p2 ? 1 : 2,
      ...totals,
    };
  }

  // Best of 3 sets (with optional 10-pt match tiebreak in set 3)
  if (sets.length < 2 || sets.length > 3) {
    return {
      valid: false,
      error: 'Best-of-3 matches must have 2 or 3 sets.',
      winnerSide: null,
      p1Sets: 0,
      p2Sets: 0,
      p1Games: 0,
      p2Games: 0,
    };
  }

  for (let i = 0; i < sets.length; i++) {
    const s = sets[i];
    const isThirdSet = i === 2;
    if (isThirdSet && (s.isMatchTiebreak || format === 'best_of_3_tb')) {
      const validTb = isValidMatchTiebreak(s.p1, s.p2);
      const validStd = isValidStandardSet(s.p1, s.p2);
      if (s.isMatchTiebreak && !validTb) {
        return {
          valid: false,
          error: 'Set 3 match tiebreak must reach at least 10 and win by 2 (e.g. 10-7 or 12-10).',
          winnerSide: null,
          p1Sets: 0,
          p2Sets: 0,
          p1Games: 0,
          p2Games: 0,
        };
      }
      if (!s.isMatchTiebreak && !validStd && !validTb) {
        return {
          valid: false,
          error: `Set ${i + 1} score (${s.p1}-${s.p2}) is not a valid tennis set or 10-pt tiebreak.`,
          winnerSide: null,
          p1Sets: 0,
          p2Sets: 0,
          p1Games: 0,
          p2Games: 0,
        };
      }
    } else if (!isValidStandardSet(s.p1, s.p2)) {
      return {
        valid: false,
        error: `Set ${i + 1} score (${s.p1}-${s.p2}) must be a valid set (e.g. 6-4, 7-5, or 7-6).`,
        winnerSide: null,
        p1Sets: 0,
        p2Sets: 0,
        p1Games: 0,
        p2Games: 0,
      };
    }
  }

  const totals = tallySets(sets);
  if (totals.p1Sets === 2 && totals.p2Sets === 0 && sets.length === 3) {
    return {
      valid: false,
      error: 'A 3rd set is only played when sets are split 1-1.',
      winnerSide: null,
      ...totals,
    };
  }
  if (totals.p2Sets === 2 && totals.p1Sets === 0 && sets.length === 3) {
    return {
      valid: false,
      error: 'A 3rd set is only played when sets are split 1-1.',
      winnerSide: null,
      ...totals,
    };
  }
  if (totals.p1Sets !== 2 && totals.p2Sets !== 2) {
    return {
      valid: false,
      error: 'One player must win 2 sets to complete a best-of-3 match.',
      winnerSide: null,
      ...totals,
    };
  }

  return {
    valid: true,
    winnerSide: totals.p1Sets > totals.p2Sets ? 1 : 2,
    ...totals,
  };
}

export function formatMatchScore(match: Match, perspectivePlayerId?: string): string {
  if (match.status === 'scheduled') return 'Not played';
  if (match.status === 'walkover') return 'W/O';

  const flip = perspectivePlayerId ? match.player2Id === perspectivePlayerId : false;
  const setStr = match.sets
    .map((s) => {
      const a = flip ? s.p2 : s.p1;
      const b = flip ? s.p1 : s.p2;
      return s.isMatchTiebreak ? `[${a}-${b}]` : `${a}-${b}`;
    })
    .join(', ');

  if (match.status === 'retired') {
    return setStr ? `${setStr} (Ret.)` : 'Retired';
  }
  return setStr || '—';
}

export function formatLabel(format: MatchFormat): string {
  switch (format) {
    case 'best_of_3_tb':
      return 'Best of 3 Sets (10-pt 3rd-set TB)';
    case 'best_of_3':
      return 'Best of 3 Full Sets';
    case 'pro_set_8':
      return '8-Game Pro Set';
  }
}
