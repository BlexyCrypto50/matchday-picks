import type { CSSProperties, ReactNode } from "react";

// splits a heading into words that rise out of a mask one after another.
// pass plain strings; wrap a word in *stars* to set it in the italic accent serif.
export function Words({ parts, start = 0 }: { parts: (string | ReactNode)[]; start?: number }) {
  let i = start;
  const out: ReactNode[] = [];
  parts.forEach((part, pi) => {
    if (typeof part !== "string") {
      out.push(part);
      return;
    }
    part.split(/(\s+)/).forEach((tok, ti) => {
      if (!tok) return;
      if (/^\s+$/.test(tok)) {
        out.push(" ");
        return;
      }
      const em = /^\*(.+)\*$/.exec(tok);
      const style = { "--i": i++ } as CSSProperties;
      out.push(
        <span className="wd" key={`${pi}-${ti}`}>
          <span className="wd-in" style={style}>{em ? <em>{em[1]}</em> : tok}</span>
        </span>,
      );
    });
  });
  return <>{out}</>;
}

// a paragraph whose words light up as you scroll through it
export function Scrub({ text, className }: { text: string; className?: string }) {
  return (
    <p className={className} data-scrub>
      {text.split(" ").map((w, i) => (
        <span key={i} className="w">{w} </span>
      ))}
    </p>
  );
}
