// live and final premier league scores for the site, from espn's public
// scoreboard feed (no key needed). it only reads; results reach the chain
// through the auto-scores job, never through this function.
//
//   GET /api/live?from=20261219&to=20261221   (utc days, at most 10)

export const config = { runtime: "edge" };

const FEED = "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard";

export interface LiveEvent {
  id: string;
  home: string;
  away: string;
  kickoff: number; // unix seconds
  state: "pre" | "in" | "post";
  status: string; // e.g. STATUS_FIRST_HALF, STATUS_FULL_TIME, STATUS_POSTPONED
  detail: string; // e.g. "54'", "HT", "FT"
  completed: boolean;
  homeGoals: number | null;
  awayGoals: number | null;
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? from;
  const days = dayRange(from, to);
  if (!days) return json({ error: "from and to are utc days like 20261219, at most 10 days apart" }, 400);

  try {
    const lists = await Promise.all(days.map(fetchDay));
    const seen = new Set<string>();
    const events = lists.flat().filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true)));
    return json({ source: "espn", fetchedAt: Math.floor(Date.now() / 1000), events }, 200, 30);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "feed failed" }, 502);
  }
}

async function fetchDay(day: string): Promise<LiveEvent[]> {
  const res = await fetch(`${FEED}?dates=${day}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`feed ${res.status}`);
  const body = (await res.json()) as { events?: unknown[] };
  return (body.events ?? []).map(toEvent).filter((e): e is LiveEvent => e !== null);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toEvent(ev: any): LiveEvent | null {
  const comp = ev?.competitions?.[0];
  const teams = comp?.competitors ?? [];
  const home = teams.find((c: any) => c?.homeAway === "home");
  const away = teams.find((c: any) => c?.homeAway === "away");
  const type = (comp?.status ?? ev?.status)?.type ?? {};
  if (!home?.team?.displayName || !away?.team?.displayName) return null;
  const state = type.state === "in" || type.state === "post" ? type.state : "pre";
  const goals = (c: any) => (state === "pre" || c?.score === undefined || c?.score === "" ? null : Number(c.score));
  return {
    id: String(ev.id),
    home: home.team.displayName,
    away: away.team.displayName,
    kickoff: Math.floor(Date.parse(ev.date) / 1000),
    state,
    status: String(type.name ?? ""),
    detail: String(type.shortDetail ?? type.detail ?? ""),
    completed: !!type.completed,
    homeGoals: goals(home),
    awayGoals: goals(away),
  };
}

function dayRange(from: string, to: string): string[] | null {
  if (!/^\d{8}$/.test(from) || !/^\d{8}$/.test(to)) return null;
  const parse = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
  const a = parse(from);
  const b = parse(to);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a || b - a > 9 * 86400_000) return null;
  const out: string[] = [];
  for (let t = a; t <= b; t += 86400_000) out.push(new Date(t).toISOString().slice(0, 10).replace(/-/g, ""));
  return out;
}

function json(v: unknown, status: number, maxAge = 0): Response {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (maxAge) headers["cache-control"] = `s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 2}`;
  return new Response(JSON.stringify(v), { status, headers });
}
