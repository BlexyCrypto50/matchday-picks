import { useCallback, useEffect, useMemo, useState } from "react";
import { connect, hasAdena, sendPick } from "./adena";
import { chain } from "./chain";
import { config, gnowebUrl } from "./config";
import { demoStandings, demoSummary, demoWeek } from "./demo";
import { countdown, shortAddr } from "./format";
import type { Match, PlayerPick, Standing, Summary, Week } from "./types";
import { Leaderboard } from "./components/Leaderboard";
import { MatchCard } from "./components/MatchCard";
import { Ticker } from "./components/Ticker";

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

  async function onPick(m: Match, home: number, away: number) {
    if (!config.live) {
      setMyPicks((p) => ({ ...p, [m.id]: { matchId: m.id, home, away, points: 0, scored: false } }));
      setToast({ text: "example mode: this pick stays in your browser until the realm is live", tone: "ok" });
      return;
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
    } catch (e) {
      setToast({ text: e instanceof Error ? e.message : String(e), tone: "err" });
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

  return (
    <>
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
          <button className="btn btn-ink btn-sm" onClick={onConnect} disabled={!config.live}
            title={config.live ? "" : "the wallet connects once the realm is live"}>
            {adenaReady || !config.live ? "connect wallet" : "get adena"}
          </button>
        )}
      </nav>

      <main id="top">
        <section className="hero">
          <div className="hero-frame">
            <div className="hero-pitch" aria-hidden="true" />
            <div className="hero-copy reveal">
              {config.live ? (
                <span className="pill pill-live"><i className="live-dot" /> live on {config.network}</span>
              ) : (
                <span className="pill pill-outline">example data · realm not deployed yet</span>
              )}
              <h1>
                call the score.<br />
                <em>beat</em> the crowd.
              </h1>
              <p className="lede">
                a free football prediction league on gno.land. pick the scoreline before kickoff.
                exact score scores <b>3</b>, the right result scores <b>1</b>. picks lock on chain at kickoff.
              </p>
              <div className="hero-cta">
                <a href="#fixtures" className="btn btn-ink">make your picks</a>
                <a href="#how" className="btn btn-ghost">how scoring works</a>
              </div>
              <ul className="trust">
                <li>free to play</li>
                <li>no tokens staked</li>
                <li>scored by a gno realm</li>
              </ul>
            </div>
            {featured && (
              <div className="hero-card reveal">
                <span className="hero-card-label small muted">most picked this week</span>
                <MatchCard match={featured} now={now} featured />
              </div>
            )}
          </div>
        </section>

        <section className="stats reveal" aria-label="league numbers">
          <div className="stat">
            <span className="stat-num num"><Ticker value={summary?.players ?? 0} /></span>
            <span className="stat-label">players</span>
          </div>
          <div className="stat">
            <span className="stat-num num"><Ticker value={summary?.picks ?? 0} /></span>
            <span className="stat-label">picks made</span>
          </div>
          <div className="stat">
            <span className="stat-num num">{summary?.matches ?? 0}</span>
            <span className="stat-label">matches</span>
          </div>
          <div className="stat">
            <span className="stat-num num">{nextLock ? countdown(nextLock - now) : "—"}</span>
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
              <span className="eyebrow">matchweek {week?.week ?? "…"}{week?.label ? ` · ${week.label}` : ""}</span>
              <h2>this week's <em>fixtures</em></h2>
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
            {matches.map((m) => (
              <MatchCard key={m.id} match={m} now={now} mine={myPicks[m.id]} onPick={onPick} />
            ))}
            {week && matches.length === 0 && <p className="muted">no fixtures yet for this week.</p>}
          </div>
        </section>

        <section id="table" className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">leaderboard</span>
              <h2>the <em>table</em></h2>
            </div>
            {myRow && (
              <span className="pill pill-accent">you're <b className="num">#{myRow.rank}</b> on <b className="num">{myRow.points}</b> pts</span>
            )}
          </div>
          <div className="card table-card">
            <Leaderboard rows={standings} me={me} limit={10} />
          </div>
          {config.live && (
            <a className="link small" href={gnowebUrl("leaderboard")} target="_blank" rel="noreferrer">full table on gnoweb ↗</a>
          )}
        </section>

        <section id="how" className="dark">
          <span className="eyebrow eyebrow-dark">how it works</span>
          <h2>three steps. <em>zero</em> stakes.</h2>
          <ol className="steps">
            <li>
              <span className="step-num num">01</span>
              <h3>pick the scoreline</h3>
              <p>choose a score for any open match. change it as often as you like until kickoff.</p>
            </li>
            <li>
              <span className="step-num num">02</span>
              <h3>picks lock at kickoff</h3>
              <p>the realm uses the chain's block time, so nobody can sneak a pick in after the whistle.</p>
            </li>
            <li>
              <span className="step-num num">03</span>
              <h3>the table updates</h3>
              <p>after full time the result goes on chain and every pick is scored at once.</p>
            </li>
          </ol>
          <div className="scoring">
            <div><span className="num big">3</span><span>exact score</span></div>
            <div><span className="num big">1</span><span>right result</span></div>
            <div><span className="num big">0</span><span>tokens at stake</span></div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="footer-links">
          <a href={config.repo} target="_blank" rel="noreferrer">source on github ↗</a>
          <a href={gnowebUrl("rules")} target="_blank" rel="noreferrer">rules on gnoweb ↗</a>
          <span className="muted">built on gno.land</span>
        </div>
        <div className="wordmark" aria-hidden="true">matchday</div>
      </footer>

      {toast && (
        <div className={`toast toast-${toast.tone}`} role="status">{toast.text}</div>
      )}
    </>
  );
}
