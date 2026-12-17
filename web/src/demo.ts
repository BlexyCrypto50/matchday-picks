// example data for the preview, shown until VITE_REALM_PATH points at a
// deployed realm. the fixtures are the real premier league matchweek 17
// times; the crowd numbers and players are made up and labelled as such.
import type { Match, Standing, Summary, Week } from "./types";

const fixtures: [string, string, number][] = [
  ["Brentford", "Newcastle United", 1797683400],
  ["AFC Bournemouth", "Coventry City", 1797692400],
  ["Leeds United", "Fulham", 1797692400],
  ["Manchester City", "Hull City", 1797692400],
  ["Nottingham Forest", "Everton", 1797775200],
  ["Liverpool", "Tottenham Hotspur", 1797701400],
  ["Brighton & Hove Albion", "Ipswich Town", 1797775200],
  ["Sunderland", "Crystal Palace", 1797775200],
  ["Arsenal", "Manchester United", 1797784200],
  ["Chelsea", "Aston Villa", 1797883200],
];

const crowds: [number, number, number, string, string][] = [
  [41, 27, 32, "1-1", "2-1"],
  [52, 26, 22, "2-0", "1-1"],
  [44, 29, 27, "1-0", "1-1"],
  [81, 12, 7, "3-0", "2-0"],
  [39, 34, 27, "1-1", "1-0"],
  [58, 21, 21, "2-1", "2-2"],
  [63, 22, 15, "2-0", "1-0"],
  [37, 31, 32, "1-1", "0-1"],
  [55, 24, 21, "2-1", "1-1"],
  [49, 27, 24, "2-1", "1-1"],
];

const matches: Match[] = fixtures.map(([home, away, kickoff], i) => {
  const [h, d, a, s1, s2] = crowds[i];
  const total = h + d + a;
  return {
    id: i + 1,
    week: 17,
    home,
    away,
    kickoff,
    status: "scheduled",
    picks: total,
    crowd: { home: h, draw: d, away: a },
    top: [
      { score: s1, count: Math.round(total * 0.22) },
      { score: s2, count: Math.round(total * 0.16) },
    ],
  };
});

const names = [
  "pitchside_ada", "nutmeg_tunde", "offside_trap", "xg_queen", "late_winner",
  "back_post", "row_z", "gegen_press", "clean_sheet", "the_number_10",
];

export const demoStandings: Standing[] = names.map((name, i) => {
  const exact = Math.max(0, 7 - Math.floor(i * 0.7));
  const correct = 14 - i;
  return {
    rank: i + 1,
    address: "g1example" + String(i).padStart(2, "0"),
    name,
    points: exact * 3 + correct,
    exact,
    correct,
    picks: 30 - i,
    settled: 26 - i,
  };
}).sort((a, b) => b.points - a.points || b.exact - a.exact).map((s, i) => ({ ...s, rank: i + 1 }));

export const demoWeek: Week = {
  week: 17,
  label: "dec 19 to 21",
  now: Math.floor(Date.now() / 1000),
  matches,
};

export const demoSummary: Summary = {
  realm: "",
  admin: "",
  now: Math.floor(Date.now() / 1000),
  currentWeek: 17,
  matches: matches.length,
  players: 1284,
  picks: 9637,
  weeks: [{ week: 17, label: "dec 19 to 21", matches: matches.length }],
};
