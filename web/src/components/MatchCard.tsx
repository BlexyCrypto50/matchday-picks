import { useEffect, useRef, useState, type CSSProperties } from "react";
import { burst } from "../motion";
import { countdown, kickoffText } from "../format";
import type { Match, PlayerPick } from "../types";
import { isOff, type LiveEvent } from "../live";
import { Crest } from "./Crest";
import { CrowdMeter } from "./CrowdMeter";
import { Stepper } from "./Stepper";

interface Props {
  match: Match;
  now: number;
  mine?: PlayerPick;
  onPick?: (m: Match, home: number, away: number) => Promise<boolean | void>;
  featured?: boolean;
  index?: number;
  live?: LiveEvent;
}

export function MatchCard({ match, now, mine, onPick, featured, index = 0, live }: Props) {
  const btn = useRef<HTMLButtonElement>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [home, setHome] = useState(mine?.home ?? 1);
  const [away, setAway] = useState(mine?.away ?? 1);
  const [busy, setBusy] = useState(false);
  // saved picks load after the card mounts (once the wallet connects), so show
  // them in the steppers when they arrive instead of the 1–1 starting value.
  useEffect(() => {
    if (!mine) return;
    setHome(mine.home);
    setAway(mine.away);
  }, [mine?.home, mine?.away]);
  const open = match.status === "scheduled" && now < match.kickoff;
  const final = match.status === "final";

  // the feed's score shows while a match is on and until its result is on chain.
  const feed = !final && match.status !== "void" && live && live.state !== "pre" && live.homeGoals !== null ? live : undefined;

  let state: { text: string; tone: string };
  if (final) state = { text: "full time", tone: "ink" };
  else if (live && isOff(live) && match.status === "scheduled") state = { text: live.status.replace("STATUS_", "").toLowerCase(), tone: "muted" };
  else if (feed?.state === "in") state = { text: `live · ${feed.detail.toLowerCase()}`, tone: "live" };
  else if (feed?.completed) state = { text: "full time · settling on chain", tone: "ink" };
  else if (match.status === "void") state = { text: "void", tone: "muted" };
  else if (!open) state = { text: "locked", tone: "muted" };
  else state = { text: `locks in ${countdown(match.kickoff - now)}`, tone: "accent" };

  const changed = !mine || mine.home !== home || mine.away !== away;

  async function submit() {
    if (!onPick) return;
    setBusy(true);
    try {
      const ok = await onPick(match, home, away);
      if (ok && btn.current) {
        const r = btn.current.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 2);
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 1600);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      className={`card match${featured ? " match-featured" : ""}${justSaved ? " is-saved" : ""}`}
      data-reveal={featured ? undefined : ""}
      data-spot=""
      style={{ "--i": index % 6 } as CSSProperties}
    >
      <span className="spot" aria-hidden="true" />
      <header className="match-head">
        <span className="match-time">{kickoffText(match.kickoff)}</span>
        <span className={`pill pill-${state.tone}`}>
          {state.tone === "live" && <i className="live-dot live-dot-sm" />}
          {state.text}
        </span>
      </header>

      <div className="match-teams">
        <div className="team">
          <Crest team={match.home} />
          <span className="team-name">{match.home}</span>
        </div>
        {final ? (
          <div className="score num">
            {match.homeGoals}<span>–</span>{match.awayGoals}
          </div>
        ) : feed ? (
          <div className={`score num score-feed${feed.state === "in" ? " is-live" : ""}`} title="from the live feed, not on chain yet">
            {feed.homeGoals}<span>–</span>{feed.awayGoals}
          </div>
        ) : open && onPick ? (
          <div className="score-pick">
            <Stepper value={home} onChange={setHome} label={`${match.home} goals`} disabled={busy} />
            <span className="score-dash">–</span>
            <Stepper value={away} onChange={setAway} label={`${match.away} goals`} disabled={busy} />
          </div>
        ) : (
          <div className="score score-vs">v</div>
        )}
        <div className="team team-away">
          <Crest team={match.away} />
          <span className="team-name">{match.away}</span>
        </div>
      </div>

      {match.picks > 0 && <CrowdMeter match={match} />}

      <footer className="match-foot">
        <span className="muted small">
          {match.picks > 0 ? (
            <>
              <b className="num">{match.picks}</b> {match.picks === 1 ? "pick" : "picks"}
              {match.top[0] && (
                <> · most picked <b className="num">{match.top[0].score}</b></>
              )}
            </>
          ) : (
            "no picks yet"
          )}
        </span>
        {mine && (
          <span className="small mine">
            your pick <b className="num">{mine.home}–{mine.away}</b>
            {mine.scored && <> · <b className="num">+{mine.points}</b></>}
          </span>
        )}
        {open && onPick && (
          <button ref={btn} className={`btn btn-ink btn-sm${busy ? " is-busy" : ""}`} onClick={submit} disabled={busy || !changed}>
            {busy ? <><i className="spinner" aria-hidden="true" /> check your wallet…</> : mine ? (changed ? "update pick" : <><i className="tick" aria-hidden="true" /> pick saved</>) : "lock in pick"}
          </button>
        )}
      </footer>
    </article>
  );
}
