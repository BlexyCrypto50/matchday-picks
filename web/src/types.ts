export type Status = "scheduled" | "final" | "void";

export interface Match {
  id: number;
  week: number;
  home: string;
  away: string;
  kickoff: number; // unix seconds, utc
  status: Status;
  homeGoals?: number;
  awayGoals?: number;
  picks: number;
  crowd: { home: number; draw: number; away: number };
  top: { score: string; count: number }[];
}

export interface Week {
  week: number;
  label: string;
  now: number;
  matches: Match[];
}

export interface Summary {
  realm: string;
  admin: string;
  now: number;
  currentWeek: number;
  matches: number;
  players: number;
  picks: number;
  weeks: { week: number; label: string; matches: number }[];
}

export interface Standing {
  rank: number;
  address: string;
  name: string;
  points: number;
  exact: number;
  correct: number;
  picks: number;
  settled: number;
}

export interface PlayerPick {
  matchId: number;
  home: number;
  away: number;
  points: number;
  scored: boolean;
}

export interface Player {
  player: Standing;
  picks: PlayerPick[];
}
