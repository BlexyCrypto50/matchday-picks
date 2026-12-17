// the admin dashboard at #/admin. it only opens once adena connects with the
// realm's admin address, read from chain; everyone else sees a locked page.
// that lock is for looks: the real guard is the realm itself, which rejects
// every admin call that isn't signed by the admin address. the admin signs
// with adena or by pasting the gnokey command shown for each action.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ACCOUNT_SWITCHED, callRealm, connect, hasAdena } from "./adena";
import { chain } from "./chain";
import { config, gnowebUrl } from "./config";
import { demoSummary, demoWeek } from "./demo";
import { kickoffText, shortAddr } from "./format";
import { isOff, useLive, type LiveEvent } from "./live";
import { TEAM_NAMES } from "./teams";
import type { Match, Summary, Week } from "./types";
import { Crest } from "./components/Crest";

const GAS = { fee: "1000000ugnot", wanted: "20000000" };

const shq = (s: string) => (/^[A-Za-z0-9_./:-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);

function gnokeyCommand(keyName: string, func: string, args: string[]): string {
  const remote = config.rpc;
  return [
    "gnokey maketx call",
    `-pkgpath ${config.realm || "gno.land/r/<your-address>/matchday"}`,
    `-func ${func}`,
    ...args.map((a) => `-args ${shq(a)}`),
    `-gas-fee ${GAS.fee} -gas-wanted ${GAS.wanted}`,
    `-broadcast -chainid ${config.chainId} -remote ${remote}`,
    shq(keyName || "mykey"),
  ].join(" \\\n  ");
}

type Run = { status: string; conclusion: string | null; created_at: string; html_url: string } | null;

const toLocalInput = (unix: number) => {
  const d = new Date(unix * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocalInput = (v: string) => (v ? Math.floor(new Date(v).getTime() / 1000) : 0);

export function Admin() {
  const [summary, setSummary] = useState<Summary | null>(config.live ? null : demoSummary);
  const [weekNo, setWeekNo] = useState<number | null>(config.live ? null : 17);
  const [week, setWeek] = useState<Week | null>(config.live ? null : demoWeek);
  const [me, setMe] = useState("");
  const [keyName, setKeyName] = useState(() => localStorage.getItem("matchday.keyName") ?? "");
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [error, setError] = useState("");
  const [run, setRun] = useState<Run>(null);
  const now = Math.floor(Date.now() / 1000);

  useEffect(() => localStorage.setItem("matchday.keyName", keyName), [keyName]);

  const refresh = useCallback(async () => {
    if (!config.live) return;
    try {
      const s = await chain.summary();
      setSummary(s);
      const w = weekNo ?? s.currentWeek;
      setWeekNo(w);
      setWeek(await chain.week(w));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [weekNo]);
  useEffect(() => {
    refresh();
  }, [refresh]);

  // the last run of the auto-scores job, from github's public api.
  useEffect(() => {
    const repo = config.repo.replace("https://github.com/", "");
    fetch(`https://api.github.com/repos/${repo}/actions/workflows/auto-scores.yml/runs?per_page=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => setRun(b?.workflow_runs?.[0] ?? null))
      .catch(() => setRun(null));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const matches = week?.matches ?? [];
  const { events: feed, error: feedError } = useLive(matches, now, true);
  const admin = summary?.admin ?? "";
  const isAdmin = !!me && me === admin;

  const counts = useMemo(() => {
    const due = matches.filter((m) => m.status === "scheduled" && m.kickoff <= now);
    return {
      due: due.length,
      ready: due.filter((m) => feed[m.id]?.completed && !isOff(feed[m.id])).length,
      playing: due.filter((m) => feed[m.id]?.state === "in").length,
      final: matches.filter((m) => m.status === "final").length,
    };
  }, [matches, feed, now]);

  async function onConnect() {
    if (!hasAdena()) return window.open("https://www.adena.app", "_blank", "noopener");
    try {
      setMe(await connect());
    } catch (e) {
      setToast({ text: e instanceof Error ? e.message : String(e), tone: "err" });
    }
  }

  async function sign(func: string, args: string[]) {
    try {
      const hash = await callRealm(me, func, args);
      setToast({ text: `${func} sent${hash ? ` · ${hash.slice(0, 10)}…` : ""}`, tone: "ok" });
      await refresh();
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      // a different adena account: forget the old one so "connect wallet" shows again.
      if (text === ACCOUNT_SWITCHED) setMe("");
      setToast({ text, tone: "err" });
    }
  }

  const act = (func: string, args: string[]) => ({ func, args, keyName, isAdmin, sign });

  const nav = (
      <nav className="nav" aria-label="main">
        <a href="#top" className="brand" onClick={(e) => (e.preventDefault(), (location.hash = ""))}>
          <span className="brand-mark" aria-hidden="true" />
          matchday picks <span className="pill pill-muted pill-xs">admin</span>
        </a>
        <div className="nav-links">
          <a href="#" onClick={(e) => (e.preventDefault(), (location.hash = ""))}>back to the game</a>
          <a href={gnowebUrl()} target="_blank" rel="noreferrer">gnoweb ↗</a>
        </div>
        {me ? (
          <span className={`btn btn-sm num ${isAdmin ? "btn-ink" : "btn-ghost"}`}>{shortAddr(me)}</span>
        ) : (
          <button className="btn btn-ink btn-sm" onClick={onConnect} disabled={!config.live}>connect wallet</button>
        )}
      </nav>
  );

  if (!isAdmin) {
    const checking = !!me && !summary;
    return (
      <>
        {nav}
        <main className="admin admin-locked" id="top">
          <div className="lock-card">
            <span className="lock-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
              </svg>
            </span>
            <span className="eyebrow">admin only</span>
            <h1>this page is for the <em>league admin</em></h1>
            {checking ? (
              <p className="muted">checking your address against the realm…</p>
            ) : me ? (
              <p className="muted">
                <span className="num">{shortAddr(me)}</span> isn't the admin address on chain, so the dashboard stays locked.
                the realm rejects admin calls from any other address too.
              </p>
            ) : (
              <p className="muted">connect adena with the admin address to open the dashboard.</p>
            )}
            <div className="hero-cta">
              {!me && (
                <button className="btn btn-ink" onClick={onConnect} disabled={!config.live}>
                  {hasAdena() || !config.live ? "connect wallet" : "get adena"}
                </button>
              )}
              <a className="btn btn-ghost" href="#" onClick={(e) => (e.preventDefault(), (location.hash = ""))}>back to the game</a>
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      {nav}

      <main className="admin" id="top">
        <header className="admin-head">
          <span className="eyebrow">admin dashboard</span>
          <h1>run the <em>league</em></h1>
          <p className="muted">
            fixtures and results live on chain. only the admin address can change them, by signing in adena
            or by pasting the gnokey command next to each action into your own terminal.
          </p>
        </header>

        {error && <p className="banner" role="alert">couldn't read the realm ({error}). <button className="link" onClick={refresh}>try again</button></p>}

        <section className="admin-grid">
          <div className="card admin-card">
            <h3>who's signing</h3>
            <dl className="kv">
              <dt>realm</dt><dd className="num">{config.realm || "not deployed"}</dd>
              <dt>network</dt><dd>{config.chainName} <span className="muted num">({config.chainId})</span></dd>
              <dt>admin</dt><dd className="num">{admin ? shortAddr(admin) : "…"}</dd>
              <dt>you</dt>
              <dd>
                {me ? <span className="num">{shortAddr(me)}</span> : <span className="muted">not connected</span>}{" "}
                {me && <span className={`pill pill-xs ${isAdmin ? "pill-accent" : "pill-muted"}`}>{isAdmin ? "admin" : "read only"}</span>}
              </dd>
            </dl>
            <label className="field">
              <span className="small muted">your gnokey key name (for the commands)</span>
              <input value={keyName} onChange={(e) => setKeyName(e.target.value.trim())} placeholder="mykey" spellCheck={false} />
            </label>
          </div>

          <div className="card admin-card">
            <h3>auto scores</h3>
            <div className="mini-stats">
              <div><b className="num">{counts.due}</b><span>waiting for a result</span></div>
              <div><b className="num">{counts.playing}</b><span>in play now</span></div>
              <div><b className="num">{counts.ready}</b><span>full time, settling</span></div>
              <div><b className="num">{counts.final}</b><span>settled on chain</span></div>
            </div>
            <p className="small muted">
              every 10 minutes a github action reads espn's public scoreboard and enters each full-time score with
              SetResult. you can still enter or correct any result by hand below.
            </p>
            <p className="small">
              last run:{" "}
              {run ? (
                <a className="link" href={run.html_url} target="_blank" rel="noreferrer">
                  {run.conclusion ?? run.status} · {new Date(run.created_at).toLocaleString()}
                </a>
              ) : (
                <span className="muted">none yet</span>
              )}
              {feedError && <span className="muted"> · feed: {feedError}</span>}
            </p>
          </div>
        </section>

        <section className="admin-section">
          <div className="section-head">
            <h2 className="admin-h2">matchweek {week?.week ?? "…"}{week?.label ? <span className="muted"> · {week.label}</span> : null}</h2>
            {summary && summary.weeks.length > 1 && (
              <div className="tabs" role="tablist" aria-label="matchweeks">
                {summary.weeks.map((w) => (
                  <button key={w.week} role="tab" aria-selected={w.week === weekNo}
                    className={`tab${w.week === weekNo ? " is-active" : ""}`} onClick={() => setWeekNo(w.week)}>{w.week}</button>
                ))}
              </div>
            )}
          </div>
          <div className="admin-rows">
            {matches.map((m) => (
              <MatchRow key={m.id} m={m} ev={feed[m.id]} now={now} act={act} />
            ))}
            {week && matches.length === 0 && <p className="muted">no fixtures in this week yet.</p>}
          </div>
        </section>

        <section className="admin-grid admin-section">
          <AddFixture week={weekNo ?? 1} act={act} now={now} />
          <WeekSettings summary={summary} week={weekNo ?? 1} label={week?.label ?? ""} act={act} />
        </section>
      </main>

      {toast && <div className={`toast toast-${toast.tone}`} role="status" key={toast.text}>{toast.text}</div>}
    </>
  );
}

type Act = (func: string, args: string[]) => ActionProps;
interface ActionProps {
  func: string;
  args: string[];
  keyName: string;
  isAdmin: boolean;
  sign: (func: string, args: string[]) => Promise<void>;
}

function Action({ func, args, keyName, isAdmin, sign, label, disabled, why }: ActionProps & { label: string; disabled?: boolean; why?: string }) {
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  const cmd = gnokeyCommand(keyName, func, args);
  return (
    <div className="action">
      <div className="action-btns">
        <button className="btn btn-ink btn-sm" disabled={!isAdmin || disabled || busy}
          title={why || (isAdmin ? "" : "connect the admin address in adena to sign here")}
          onClick={async () => { setBusy(true); await sign(func, args); setBusy(false); }}>
          {busy ? "check your wallet…" : label}
        </button>
        <button className="btn btn-ghost btn-sm" disabled={disabled} onClick={() => setShow((s) => !s)}>
          {show ? "hide command" : "gnokey command"}
        </button>
      </div>
      {why && disabled && <span className="small muted">{why}</span>}
      {show && !disabled && (
        <div className="cmd">
          <pre>{cmd}</pre>
          <button className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard.writeText(cmd).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>
            {copied ? "copied" : "copy"}
          </button>
        </div>
      )}
    </div>
  );
}

function MatchRow({ m, ev, now, act }: { m: Match; ev?: LiveEvent; now: number; act: Act }) {
  const fromFeed = ev && ev.state === "post" && ev.homeGoals !== null;
  const [home, setHome] = useState(m.homeGoals ?? (fromFeed ? ev!.homeGoals! : 0));
  const [away, setAway] = useState(m.awayGoals ?? (fromFeed ? ev!.awayGoals! : 0));
  const [mode, setMode] = useState<"result" | "move" | "void" | null>(null);
  const [when, setWhen] = useState(toLocalInput(m.kickoff));
  useEffect(() => {
    if (m.status !== "final" && fromFeed) {
      setHome(ev!.homeGoals!);
      setAway(ev!.awayGoals!);
    }
  }, [m.status, fromFeed, ev]);

  const started = now >= m.kickoff;
  const chainText = m.status === "final" ? `${m.homeGoals}–${m.awayGoals}` : m.status === "void" ? "void" : started ? "needs result" : "scheduled";
  const feedText = !ev ? "not in feed" : isOff(ev) ? ev.status.replace("STATUS_", "").toLowerCase()
    : ev.state === "pre" ? "not started" : `${ev.homeGoals}–${ev.awayGoals} · ${ev.detail.toLowerCase()}`;
  const mismatch = m.status === "final" && ev?.completed && (ev.homeGoals !== m.homeGoals || ev.awayGoals !== m.awayGoals);
  const newKick = fromLocalInput(when);

  return (
    <div className="card arow">
      <div className="arow-main">
        <span className="num muted arow-id">#{m.id}</span>
        <span className="arow-teams">
          <Crest team={m.home} size="sm" /> <b>{m.home}</b> <span className="muted">v</span> <b>{m.away}</b> <Crest team={m.away} size="sm" />
        </span>
        <span className="small muted">{kickoffText(m.kickoff)}</span>
        <span className={`pill pill-xs ${m.status === "final" ? "pill-ink" : started && m.status === "scheduled" ? "pill-accent" : "pill-muted"}`}>chain: {chainText}</span>
        <span className={`pill pill-xs ${mismatch ? "pill-warn" : "pill-outline"}`}>feed: {feedText}{mismatch ? " · differs" : ""}</span>
        <span className="arow-tools">
          {m.status !== "void" && <button className={`tab${mode === "result" ? " is-active" : ""}`} onClick={() => setMode(mode === "result" ? null : "result")}>{m.status === "final" ? "correct" : "result"}</button>}
          {m.status === "scheduled" && <button className={`tab${mode === "move" ? " is-active" : ""}`} onClick={() => setMode(mode === "move" ? null : "move")}>move</button>}
          {m.status !== "void" && <button className={`tab${mode === "void" ? " is-active" : ""}`} onClick={() => setMode(mode === "void" ? null : "void")}>void</button>}
        </span>
      </div>
      {mode === "result" && (
        <div className="arow-form">
          <label className="goal">{m.home} <input type="number" min={0} max={20} value={home} onChange={(e) => setHome(Math.max(0, Math.min(20, +e.target.value)))} /></label>
          <label className="goal">{m.away} <input type="number" min={0} max={20} value={away} onChange={(e) => setAway(Math.max(0, Math.min(20, +e.target.value)))} /></label>
          <Action {...act("SetResult", [String(m.id), String(home), String(away)])} label="save result"
            disabled={!started} why={started ? undefined : "results open at kickoff"} />
        </div>
      )}
      {mode === "move" && (
        <div className="arow-form">
          <label className="goal">new kickoff (your time) <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
          <Action {...act("RescheduleMatch", [String(m.id), String(newKick)])} label="move match"
            disabled={newKick <= now} why={newKick <= now ? "pick a time in the future" : undefined} />
        </div>
      )}
      {mode === "void" && (
        <div className="arow-form">
          <span className="small">voiding cancels the match and takes back any points it gave. it can't be undone.</span>
          <Action {...act("VoidMatch", [String(m.id)])} label="void match" />
        </div>
      )}
    </div>
  );
}

function AddFixture({ week, act, now }: { week: number; act: Act; now: number }) {
  const [wk, setWk] = useState(week);
  const [home, setHome] = useState(TEAM_NAMES[0]);
  const [away, setAway] = useState(TEAM_NAMES[1]);
  const [when, setWhen] = useState(toLocalInput(now + 7 * 86400));
  useEffect(() => setWk(week), [week]);
  const kick = fromLocalInput(when);
  const why = home === away ? "pick two different teams" : kick <= now ? "kickoff must be in the future" : undefined;
  return (
    <div className="card admin-card">
      <h3>add a fixture</h3>
      <div className="form-grid">
        <label className="field"><span className="small muted">week</span><input type="number" min={1} value={wk} onChange={(e) => setWk(Math.max(1, +e.target.value))} /></label>
        <label className="field"><span className="small muted">kickoff (your time)</span><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
        <label className="field"><span className="small muted">home</span>
          <select value={home} onChange={(e) => setHome(e.target.value)}>{TEAM_NAMES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="field"><span className="small muted">away</span>
          <select value={away} onChange={(e) => setAway(e.target.value)}>{TEAM_NAMES.map((t) => <option key={t}>{t}</option>)}</select></label>
      </div>
      <Action {...act("AddMatch", [String(wk), home, away, String(kick)])} label="add fixture" disabled={!!why} why={why} />
    </div>
  );
}

function WeekSettings({ summary, week, label, act }: { summary: Summary | null; week: number; label: string; act: Act }) {
  const [cw, setCw] = useState(summary?.currentWeek ?? week);
  const [lbl, setLbl] = useState(label);
  useEffect(() => setCw(summary?.currentWeek ?? week), [summary, week]);
  useEffect(() => setLbl(label), [label]);
  const badLabel = lbl.length > 40 || /[<>[\]]/.test(lbl);
  return (
    <div className="card admin-card">
      <h3>matchweeks</h3>
      <label className="field"><span className="small muted">week the home page shows (now {summary?.currentWeek ?? "…"})</span>
        <input type="number" min={1} value={cw} onChange={(e) => setCw(Math.max(1, +e.target.value))} /></label>
      <Action {...act("SetCurrentWeek", [String(cw)])} label="set current week" />
      <label className="field"><span className="small muted">title for week {week}</span>
        <input value={lbl} maxLength={40} onChange={(e) => setLbl(e.target.value)} placeholder="dec 19 to 21" /></label>
      <Action {...act("SetWeekLabel", [String(week), lbl.trim()])} label="save title" disabled={badLabel} why={badLabel ? "plain text, 40 characters at most" : undefined} />
    </div>
  );
}
