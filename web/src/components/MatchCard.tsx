import { useState } from "react";
import { countdown, kickoffText } from "../format";
import type { Match, PlayerPick } from "../types";
import { Crest } from "./Crest";
import { CrowdMeter } from "./CrowdMeter";
import { Stepper } from "./Stepper";

interface Props {
  match: Match;
  now: number;
  mine?: PlayerPick;
  onPick?: (m: Match, home: number, away: number) => Promise<void>;
  featured?: boolean;
}

export function MatchCard({ match, now, mine, onPick, featured }: Props) {
  const [home, setHome] = useState(mine?.home ?? 1);
  const [away, setAway] = useState(mine?.away ?? 1);
  const [busy, setBusy] = useState(false);
  const open = match.status === "scheduled" && now < match.kickoff;
  const final = match.status === "final";

  let state: { text: string; tone: string };
  if (final) state = { text: "full time", tone: "ink" };
  else if (match.status === "void") state = { text: "void", tone: "muted" };
  else if (!open) state = { text: "locked", tone: "muted" };
  else state = { text: `locks in ${countdown(match.kickoff - now)}`, tone: "accent" };

  const changed = !mine || mine.home !== home || mine.away !== away;

  async function submit() {
    if (!onPick) return;
    setBusy(true);
    try {
      await onPick(match, home, away);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`card match${featured ? " match-featured" : ""}`}>
      <header className="match-head">
        <span className="match-time">{kickoffText(match.kickoff)}</span>
        <span className={`pill pill-${state.tone}`}>{state.text}</span>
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
              <b className="num">{match.picks}</b> picks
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
          <button className="btn btn-ink btn-sm" onClick={submit} disabled={busy || !changed}>
            {busy ? "check your wallet…" : mine ? (changed ? "update pick" : "pick saved") : "lock in pick"}
          </button>
        )}
      </footer>
    </article>
  );
}
