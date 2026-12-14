import { pct } from "../format";
import type { Match } from "../types";

export function CrowdMeter({ match }: { match: Match }) {
  const { home, draw, away } = match.crowd;
  const total = home + draw + away;
  const parts = [
    { key: "home", label: "home", value: pct(home, total) },
    { key: "draw", label: "draw", value: pct(draw, total) },
    { key: "away", label: "away", value: pct(away, total) },
  ];
  return (
    <div className="meter" aria-label={`the crowd says: ${parts.map((p) => `${p.label} ${p.value}%`).join(", ")}`}>
      <div className="meter-bar">
        {parts.map((p) => (
          <span key={p.key} className={`meter-seg meter-${p.key}`} style={{ flexGrow: Math.max(p.value, 2) }}>
            <i />
          </span>
        ))}
      </div>
      <div className="meter-legend">
        {parts.map((p) => (
          <span key={p.key}>
            <i className={`dot meter-${p.key}`} /> {p.label} <b className="num">{p.value}%</b>
          </span>
        ))}
      </div>
    </div>
  );
}
