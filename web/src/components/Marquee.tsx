import { kickoffText } from "../format";
import type { Match } from "../types";
import { Crest } from "./Crest";

// an endless strip of this week's fixtures. the list is drawn twice so the loop has no seam.
export function Marquee({ matches }: { matches: Match[] }) {
  if (matches.length === 0) return null;
  const items = matches.map((m) => (
    <span className="mq-item" key={m.id}>
      <Crest team={m.home} size="sm" />
      <b>{m.home}</b>
      {m.status === "final" ? (
        <span className="mq-score num">{m.homeGoals}–{m.awayGoals}</span>
      ) : (
        <em>v</em>
      )}
      <b>{m.away}</b>
      <Crest team={m.away} size="sm" />
      <span className="mq-time num">{kickoffText(m.kickoff)}</span>
      <i className="mq-ball" aria-hidden="true" />
    </span>
  ));
  return (
    <div className="marquee" aria-label="this week's fixtures">
      <div className="mq-track" style={{ animationDuration: `${Math.max(28, matches.length * 6)}s` }}>
        <div className="mq-group">{items}</div>
        <div className="mq-group" aria-hidden="true">{items}</div>
      </div>
    </div>
  );
}
