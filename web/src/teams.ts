// premier league 2026-27 teams, keyed by the exact names the realm stores.
// espn is the team's id in espn's public feed: it gives the crest image and
// lets the live score feed match a fixture to its team.
export interface Team {
  espn: number;
  short: string;
  abbr: string;
}

export const TEAMS: Record<string, Team> = {
  "AFC Bournemouth": { espn: 349, short: "Bournemouth", abbr: "BOU" },
  Arsenal: { espn: 359, short: "Arsenal", abbr: "ARS" },
  "Aston Villa": { espn: 362, short: "Aston Villa", abbr: "AVL" },
  Brentford: { espn: 337, short: "Brentford", abbr: "BRE" },
  "Brighton & Hove Albion": { espn: 331, short: "Brighton", abbr: "BHA" },
  Chelsea: { espn: 363, short: "Chelsea", abbr: "CHE" },
  "Coventry City": { espn: 388, short: "Coventry", abbr: "COV" },
  "Crystal Palace": { espn: 384, short: "C Palace", abbr: "CRY" },
  Everton: { espn: 368, short: "Everton", abbr: "EVE" },
  Fulham: { espn: 370, short: "Fulham", abbr: "FUL" },
  "Hull City": { espn: 306, short: "Hull", abbr: "HUL" },
  "Ipswich Town": { espn: 373, short: "Ipswich", abbr: "IPS" },
  "Leeds United": { espn: 357, short: "Leeds", abbr: "LEE" },
  Liverpool: { espn: 364, short: "Liverpool", abbr: "LIV" },
  "Manchester City": { espn: 382, short: "Man City", abbr: "MNC" },
  "Manchester United": { espn: 360, short: "Man Utd", abbr: "MAN" },
  "Newcastle United": { espn: 361, short: "Newcastle", abbr: "NEW" },
  "Nottingham Forest": { espn: 393, short: "Nottm Forest", abbr: "NFO" },
  Sunderland: { espn: 366, short: "Sunderland", abbr: "SUN" },
  "Tottenham Hotspur": { espn: 367, short: "Spurs", abbr: "TOT" },
};

export const TEAM_NAMES = Object.keys(TEAMS).sort();

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const byNorm = new Map(Object.entries(TEAMS).map(([name, t]) => [norm(name), { name, ...t }]));

export function team(name: string): (Team & { name: string }) | undefined {
  return byNorm.get(norm(name));
}

// a small square crest, sized on espn's image server so each one is a few kb.
export function crestUrl(name: string, px = 96): string | null {
  const t = team(name);
  if (!t) return null;
  return `https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/${t.espn}.png&h=${px}&w=${px}`;
}
