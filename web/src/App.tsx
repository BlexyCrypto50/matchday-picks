import { useCallback, useEffect, useMemo, useState } from "react";
import { ACCOUNT_SWITCHED, connect, hasAdena, sendPick } from "./adena";
import { chain } from "./chain";
import { config, gnowebUrl } from "./config";
import { demoStandings, demoSummary, demoWeek } from "./demo";
import { shortAddr } from "./format";
import type { Match, PlayerPick, Standing, Summary, Week } from "./types";
import { Leaderboard } from "./components/Leaderboard";
import { MatchCard } from "./components/MatchCard";
import { Ticker } from "./components/Ticker";
import { Marquee } from "./components/Marquee";
import { LiveCountdown } from "./components/LiveCountdown";
import { Scrub, Words } from "./components/Words";
import { Ball } from "./components/Ball";
import type { CSSProperties } from "react";
import { useLive } from "./live";

const d = (i: number) => ({ "--i": i }) as CSSProperties;

type Toast = { text: string; tone: "ok" | "err" } | null;

export function App() {
  // adena injects itself after the page loads, so look again for a few seconds.
  const [adenaReady, setAdenaReady] = useState(hasAdena());
  useEffect(() => {
    if (adenaReady) return;
    let tries = 0;
    const t = setInterval(() => {
      tries++;
      if (hasAdena()) setAdenaReady(true);
      if (hasAdena() || tries > 10) clearInterval(t);
    }, 300);
    return () => clearInterval(t);
  }, [adenaReady]);
  const [summary, setSummary] = useState<Summary | null>(config.live ? null : demoSummary);
  const [weekNo, setWeekNo] = useState<number | null>(config.live ? null : 17);
  const [week, setWeek] = useState<Week | null>(config.live ? null : demoWeek);
  const [standings, setStandings] = useState<Standing[]>(config.live ? [] : demoStandings);
  const [me, setMe] = useState<string>("");
  const [myPicks, setMyPicks] = useState<Record<number, PlayerPick>>({});
  const [toast, setToast] = useState<Toast>(null);
  const [loadError, setLoadError] = useState("");
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000);
    return () => clearInterval(t);
  }, []);

  const refresh = useCallback(async () => {
    if (!config.live) return;
    try {
      const s = await chain.summary();
      setSummary(s);
      const w = weekNo ?? s.currentWeek;
      setWeekNo(w);
      const [wk, table] = await Promise.all([chain.week(w), chain.leaderboard()]);
      setWeek(wk);
      setStandings(table);
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, [weekNo]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const loadMine = useCallback(async (addr: string) => {
    if (!config.live || !addr) return;
    const p = await chain.player(addr);
    const map: Record<number, PlayerPick> = {};
    p?.picks.forEach((pk) => (map[pk.matchId] = pk));
    setMyPicks(map);
  }, []);

  // keep the fixtures, table and your own points current while the page is open,
  // so results that land on chain show up without a reload.
  useEffect(() => {
    if (!config.live) return;
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      refresh();
      if (me) loadMine(me).catch(() => {});
    }, 60_000);
    return () => clearInterval(t);
  }, [refresh, loadMine, me]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  async function onConnect() {
    if (!hasAdena()) {
      window.open("https://www.adena.app", "_blank", "noopener");
      return;
    }
    try {
      const addr = await connect();
      setMe(addr);
      await loadMine(addr);
    } catch (e) {
      setToast({ text: e instanceof Error ? e.message : String(e), tone: "err" });
    }
  }

  async function onPick(m: Match, home: number, away: number): Promise<boolean> {
    if (!config.live) {
      setMyPicks((p) => ({ ...p, [m.id]: { matchId: m.id, home, away, points: 0, scored: false } }));
      setToast({ text: "example mode: this pick stays in your browser until the realm is live", tone: "ok" });
      return true;
    }
    let addr = me;
    try {
      if (!addr) {
        addr = await connect();
        setMe(addr);
      }
      await sendPick(addr, m.id, home, away);
      setToast({ text: `pick saved on chain: ${m.home} ${home}–${away} ${m.away}`, tone: "ok" });
      await Promise.all([refresh(), loadMine(addr)]);
      return true;
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      // a different adena account: forget the old one so "connect wallet" shows again.
      if (text === ACCOUNT_SWITCHED) {
        setMe("");
        setMyPicks({});
      }
      setToast({ text, tone: "err" });
      return false;
    }
  }

  const matches = week?.matches ?? [];
  const featured = useMemo(() => {
    const open = matches.filter((m) => m.status === "scheduled" && m.kickoff > now);
    return [...(open.length ? open : matches)].sort((a, b) => b.picks - a.picks)[0];
  }, [matches, now]);
  const nextLock = useMemo(() => {
    const open = matches.filter((m) => m.status === "scheduled" && m.kickoff > now).map((m) => m.kickoff);
    return open.length ? Math.min(...open) : 0;
  }, [matches, now]);
  const myRow = standings.find((s) => s.address === me);
  const { events: live } = useLive(matches, now);

  return (
    <>
      <div className="scroll-progress" aria-hidden="true" />
      <nav className="nav" aria-label="main">
        <a href="#top" className="brand">
          <span className="brand-mark" aria-hidden="true" />
          matchday picks
        </a>
        <div className="nav-links">
          <a href="#fixtures">fixtures</a>
          <a href="#table">table</a>
          <a href="#how">how it works</a>
          <a href={gnowebUrl()} target="_blank" rel="noreferrer">gnoweb ↗</a>
        </div>
        {me ? (
          <span className="btn btn-ghost btn-sm num">{shortAddr(me)}</span>
        ) : (
          <button className="btn btn-ink btn-sm" data-magnet="" onClick={onConnect} disabled={!config.live}
            title={config.live ? "" : "the wallet connects once the realm is live"}>
            {adenaReady || !config.live ? "connect wallet" : "get adena"}
          </button>
        )}
      </nav>

      <main id="top">
        <section className="hero">
          <div className="hero-frame">
            <div className="hero-pitch" aria-hidden="true">
              <span className="pitch-border" />
              <span className="pitch-box"><span className="pitch-box-inner" /><span className="pitch-spot" /></span>
              <svg className="pitch-lines" viewBox="0 0 520 520" preserveAspectRatio="xMidYMid meet">
                <line x1="260" y1="-1200" x2="260" y2="1720" />
                <circle cx="260" cy="260" r="200" pathLength="1" />
                <circle cx="260" cy="260" r="6" className="spotdot" />
              </svg>
            </div>
            <div className="hero-balls" aria-hidden="true">
              <span className="float f1"><Ball /></span>
              <span className="roller"><span className="roller-spin"><Ball /></span></span>
              <span className="float f3"><Ball /></span>
            </div>
            <div className="hero-copy">
              <span className="in-up" style={d(0)}>
                {config.live ? (
                  <span className="pill pill-live pill-glow"><i className="live-dot" /> live on {config.network}</span>
                ) : (
                  <span className="pill pill-outline">example data · realm not deployed yet</span>
                )}
              </span>
              <h1 className="split is-in">
                <Words parts={["call the score.", <br key="br" />, "*beat* the crowd."]} start={1} />
              </h1>
              <p className="lede in-up" style={d(7)}>
                a free football prediction league on gno.land. pick the scoreline before kickoff.
                exact score scores <b>3</b>, the right result scores <b>1</b>. picks lock on chain at kickoff.
              </p>
              <div className="hero-cta in-up" style={d(8)}>
                <a href="#fixtures" className="btn btn-ink btn-shine" data-magnet="">
                  make your picks <span className="arrow" aria-hidden="true">↓</span>
                </a>
                <a href="#how" className="btn btn-ghost" data-magnet="">how scoring works</a>
              </div>
              <ul className="trust in-up" style={d(9)}>
                <li>free to play</li>
                <li>no tokens staked</li>
                <li>scored by a gno realm</li>
              </ul>
            </div>
            {featured && (
              <div className="hero-card-wrap in-up" style={d(5)}>
                <div className="hero-card" data-tilt="8">
                  <span className="hero-card-label small muted"><i className="live-dot live-dot-sm" /> most picked this week</span>
                  <MatchCard match={featured} now={now} featured live={live[featured.id]} />
                </div>
              </div>
            )}
            <a href="#fixtures" className="scroll-hint" aria-label="scroll to the fixtures">
              <span className="mouse" aria-hidden="true"><i /></span> scroll
            </a>
          </div>
        </section>

        <Marquee matches={matches} />

        <section className="stats" aria-label="league numbers">
          <div className="stat" data-reveal="" style={d(0)}>
            <span className="stat-num num"><Ticker value={summary?.players ?? 0} /></span>
            <span className="stat-label">players</span>
          </div>
          <div className="stat" data-reveal="" style={d(1)}>
            <span className="stat-num num"><Ticker value={summary?.picks ?? 0} /></span>
            <span className="stat-label">picks made</span>
          </div>
          <div className="stat" data-reveal="" style={d(2)}>
            <span className="stat-num num"><Ticker value={summary?.matches ?? 0} /></span>
            <span className="stat-label">matches</span>
          </div>
          <div className="stat" data-reveal="" style={d(3)}>
            <span className="stat-num num">{nextLock ? <LiveCountdown to={nextLock} /> : "—"}</span>
            <span className="stat-label">until the next lock</span>
          </div>
        </section>

        {loadError && (
          <p className="banner" role="alert">
            couldn't read the realm just now ({loadError}). <button className="link" onClick={refresh}>try again</button>
          </p>
        )}

        <section id="fixtures" className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow" data-reveal="">matchweek {week?.week ?? "…"}{week?.label ? ` · ${week.label}` : ""}</span>
              <h2 className="split" data-reveal=""><Words parts={["this week's *fixtures*"]} /></h2>
            </div>
            {summary && summary.weeks.length > 1 && (
              <div className="tabs" role="tablist" aria-label="matchweeks">
                {summary.weeks.map((w) => (
                  <button key={w.week} role="tab" aria-selected={w.week === weekNo}
                    className={`tab${w.week === weekNo ? " is-active" : ""}`} onClick={() => setWeekNo(w.week)}>
                    {w.week}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!config.live && (
            <p className="note small">
              fixtures and kickoff times are real. crowd numbers and players are example data until the realm goes live.
            </p>
          )}
          <div className="grid">
            {matches.map((m, i) => (
              <MatchCard key={m.id} match={m} now={now} mine={myPicks[m.id]} onPick={onPick} index={i} live={live[m.id]} />
            ))}
            {week && matches.length === 0 && <p className="muted">no fixtures yet for this week.</p>}
          </div>
        </section>

        <section id="table" className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow" data-reveal="">leaderboard</span>
              <h2 className="split" data-reveal=""><Words parts={["the *table*"]} /></h2>
            </div>
            {myRow && (
              <span className="pill pill-accent">you're <b className="num">#{myRow.rank}</b> on <b className="num">{myRow.points}</b> pts</span>
            )}
          </div>
          <div className="card table-card" data-reveal="">
            <Leaderboard rows={standings} me={me} limit={10} />
          </div>
          {config.live && (
            <a className="link small" href={gnowebUrl("leaderboard")} target="_blank" rel="noreferrer">full table on gnoweb ↗</a>
          )}
        </section>

        <section id="how" className="dark">
          <span className="eyebrow eyebrow-dark" data-reveal="">how it works</span>
          <h2 className="split" data-reveal=""><Words parts={["three steps. *zero* stakes."]} /></h2>
          <Scrub className="scrub"
            text="no tokens, no odds, no bookmaker. just you, your read of the game, and a gno realm that keeps everyone honest. call it right and climb the table." />
          <ol className="steps" data-reveal="">
            <li style={d(0)}>
              <span className="step-num num">01</span>
              <h3>pick the scoreline</h3>
              <p>choose a score for any open match. change it as often as you like until kickoff.</p>
            </li>
            <li style={d(1)}>
              <span className="step-num num">02</span>
              <h3>picks lock at kickoff</h3>
              <p>the realm uses the chain's block time, so nobody can sneak a pick in after the whistle.</p>
            </li>
            <li style={d(2)}>
              <span className="step-num num">03</span>
              <h3>the table updates</h3>
              <p>after full time the result goes on chain and every pick is scored at once.</p>
            </li>
          </ol>
          <div className="scoring">
            <div data-reveal="" style={d(0)}><span className="num big"><Ticker value={3} /></span><span>exact score</span></div>
            <div data-reveal="" style={d(1)}><span className="num big"><Ticker value={1} /></span><span>right result</span></div>
            <div data-reveal="" style={d(2)}><span className="num big">0</span><span>tokens at stake</span></div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="footer-links">
          <a href={config.repo} target="_blank" rel="noreferrer">source on github ↗</a>
          <a href={gnowebUrl("rules")} target="_blank" rel="noreferrer">rules on gnoweb ↗</a>
             <span className="muted">built on gno.land</span>
        </div>
        <div className="wordmark" aria-hidden="true" data-reveal="">
          {"matchday".split("").map((ch, i) => <span key={i} style={d(i)}>{ch}</span>)}
        </div>
      </footer>

      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status" key={toast.text}>{toast.text}</div>
      )}
    </>
  );
}
