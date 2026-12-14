import { useEffect, useState } from "react";

// counts down to the next lock second by second; each changing digit flips in.
export function LiveCountdown({ to }: { to: number }) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  if (!to) return <>—</>;
  let s = Math.max(0, to - now);
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  const parts: [string, string][] = d > 0
    ? [[String(d), "d"], [pad(h), "h"], [pad(m), "m"], [pad(s), "s"]]
    : [[pad(h), "h"], [pad(m), "m"], [pad(s), "s"]];
  return (
    <span className="cd" aria-label={`${d ? `${d} days ` : ""}${h} hours ${m} minutes`}>
      {parts.map(([v, unit]) => (
        <span className="cd-part" key={unit}>
          {v.split("").map((ch, i) => (
            <span className="cd-digit" key={`${unit}${i}-${ch}`}>{ch}</span>
          ))}
          <small>{unit}</small>
        </span>
      ))}
    </span>
  );
}
