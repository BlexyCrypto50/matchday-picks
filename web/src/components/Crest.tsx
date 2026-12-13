import { initials } from "../format";

export function Crest({ team }: { team: string }) {
  return (
    <span className="crest" aria-hidden="true">
      {initials(team)}
    </span>
  );
}
