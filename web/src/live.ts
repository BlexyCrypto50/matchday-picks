// live and final scores from the site's /api/live feed (espn's public
// scoreboard). this is display only: results count once they are on chain.
import { useEffect, useMemo, useState } from "react";
import { config } from "./config";
import type { Match } from "./types";

export interface LiveEvent {
  id: string;
  home: string;
  away: string;
  kickoff: number;
  state: "pre" | "in" | "post";
  status: string;
  detail: string;
  completed: boolean;
  homeGoals: number | null;
  awayGoals: number | null;
}

const OFF = ["STATUS_POSTPONED", "STATUS_CANCELED", "STATUS_ABANDONED", "STATUS_SUSPENDED", "STATUS_DELAYED"];
export const isOff = (e: LiveEvent) => OFF.includes(e.status);

const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const day = (unix: number) => new Date(unix * 1000).toISOString().slice(0, 10).replace(/-/g, "");

export async function fetchLive(fromUnix: number, toUnix: number): Promise<LiveEvent[]> {
  const res = await fetch(`/api/live?from=${day(fromUnix)}&to=${day(toUnix)}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.error ?? `feed ${res.status}`);
  return body.events as LiveEvent[];
}

// matchEvents pairs each fixture with its feed event, by team names and a
// kickoff within three days (so a moved match still pairs up).
export function matchEvents(matches: Match[], events: LiveEvent[]): Record<number, LiveEvent> {
  const out: Record<number, LiveEvent> = {};
  for (const m of matches) {
    const ev = events.find(
      (e) => norm(e.home) === norm(m.home) && norm(e.away) === norm(m.away) && Math.abs(e.kickoff - m.kickoff) <= 3 * 86400,
    );
    if (ev) out[m.id] = ev;
  }
  return out;
}

// the span of days to ask the feed about for these matches, capped at 10.
export function feedSpan(matches: Match[]): [number, number] | null {
  if (matches.length === 0) return null;
  const ks = matches.map((m) => m.kickoff);
  const from = Math.min(...ks) - 86400;
  const to = Math.min(Math.max(...ks) + 86400, from + 9 * 86400);
  return [from, to];
}

// useLive polls the feed once a minute while any match on screen is around
// kickoff or played but not yet settled on chain. otherwise it stays quiet.
export function useLive(matches: Match[], now: number, always = false): { events: Record<number, LiveEvent>; error: string } {
  const watch = useMemo(
    () =>
      always
        ? matches
        : matches.filter((m) => m.status === "scheduled" && m.kickoff <= now + 15 * 60 && m.kickoff >= now - 3 * 86400),
    [matches, now, always],
  );
  const span = feedSpan(watch);
  const key = span ? `${span[0]}-${span[1]}` : "";
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!config.live || !span) return;
    let stop = false;
    const load = () =>
      fetchLive(span[0], span[1])
        .then((e) => !stop && (setEvents(e), setError("")))
        .catch((e) => !stop && setError(e instanceof Error ? e.message : String(e)));
    load();
    const t = setInterval(load, 60_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { events: useMemo(() => matchEvents(watch, events), [watch, events]), error };
}
