export type MatchFormat = 'best_of_3_tb' | 'best_of_3' | 'pro_set_8';

export type MatchStatus = 'scheduled' | 'completed' | 'walkover' | 'retired';

export type PairingMode = 'round_robin' | 'skill_balanced';

export interface Player {
  id: string;
  name: string;
  ntrp: string;
  contact: string;
  active: boolean;
  avatarColor: string;
  createdAt: string;
}

export interface SetScore {
  p1: number;
  p2: number;
  isMatchTiebreak?: boolean;
}

export interface Match {
  id: string;
  weekId: string;
  player1Id: string;
  player2Id: string;
  sets: SetScore[];
  winnerId: string | null;
  status: MatchStatus;
  submittedBy?: string;
  completedAt?: string;
  court?: string;
  notes?: string;
}

export interface Week {
  id: string;
  weekNumber: number;
  label: string;
  startDate: string;
  endDate: string;
  byePlayerId: string | null;
  outPlayerIds: string[];
  createdAt: string;
}

export interface LeagueSettings {
  name: string;
  season: string;
  location: string;
  matchFormat: MatchFormat;
  pointsWin: number;
  pointsLoss: number;
  pointsWalkoverLoss: number;
  pointsBye: number;
  commissionerPin: string;
}

export interface LeagueState {
  settings: LeagueSettings;
  players: Player[];
  weeks: Week[];
  matches: Match[];
}

export interface PlayerStanding {
  rank: number;
  prevRank: number | null;
  player: Player;
  played: number;
  wins: number;
  losses: number;
  walkoversWon: number;
  walkoversLost: number;
  setsWon: number;
  setsLost: number;
  setDiff: number;
  gamesWon: number;
  gamesLost: number;
  gameDiff: number;
  points: number;
  winPct: number;
  streak: string;
  recentResults: ('W' | 'L')[];
  byeCount: number;
}
