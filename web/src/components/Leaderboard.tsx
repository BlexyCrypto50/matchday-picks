import { shortAddr } from "../format";
import type { Standing } from "../types";

export function Leaderboard({ rows, me, limit }: { rows: Standing[]; me?: string; limit?: number }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  if (rows.length === 0) {
    return <p className="muted">no picks yet. the first exact score takes the top spot.</p>;
  }
  return (
    <div className="table" role="table" aria-label="leaderboard">
      <div className="table-row table-head" role="row">
        <span role="columnheader">#</span>
        <span role="columnheader">player</span>
        <span role="columnheader" className="right">exact</span>
        <span role="columnheader" className="right hide-sm">right result</span>
        <span role="columnheader" className="right">points</span>
      </div>
      {shown.map((r) => (
        <div key={r.address} className={`table-row${r.address === me ? " is-me" : ""}`} role="row">
          <span className="num rank" role="cell">{String(r.rank).padStart(2, "0")}</span>
          <span role="cell" className="player">
            {r.name || shortAddr(r.address)}
            {r.address === me && <span className="pill pill-accent pill-xs">you</span>}
          </span>
          <span role="cell" className="num right">{r.exact}</span>
          <span role="cell" className="num right hide-sm">{r.correct}</span>
          <span role="cell" className="num right points">{r.points}</span>
        </div>
      ))}
    </div>
  );
}
