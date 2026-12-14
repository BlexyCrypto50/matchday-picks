import { useState } from "react";
import { initials } from "../format";
import { crestUrl } from "../teams";

// the club crest, or the team's initials when there is no crest or it fails to load.
export function Crest({ team, size }: { team: string; size?: "sm" }) {
  const src = crestUrl(team);
  const [failed, setFailed] = useState(false);
  const cls = `crest${size === "sm" ? " crest-sm" : ""}`;
  if (!src || failed) {
    return (
      <span className={cls} aria-hidden="true">
        {initials(team)}
      </span>
    );
  }
  return (
    <span className={`${cls} crest-img`} aria-hidden="true">
      <img src={src} alt="" width={40} height={40} loading="lazy" decoding="async" onError={() => setFailed(true)} />
    </span>
  );
}
