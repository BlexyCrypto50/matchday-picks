#!/usr/bin/env node
// auto scores: reads the realm's fixtures, checks espn's public scoreboard,
// and enters the final score of every finished match with SetResult.
//
//   node scripts/auto-scores.mjs            check only: prints what it would send
//   node scripts/auto-scores.mjs --send     also signs and sends SetResult with gnokey
//
// env:
//   REALM_PATH     the realm, e.g. gno.land/r/g1.../matchday (required)
//   NETWORK        testnet (default) or mainnet
//   GNOKEY         gnokey binary (default: gnokey on PATH)
//   GNOKEY_HOME    gnokey home holding the bot key (default: gnokey's own)
//   KEY_NAME       bot key name in that home (default: matchday-bot)
//   KEY_PASSWORD   the bot key's password, passed to gnokey on stdin
//
// the bot key signs either as the realm admin itself, or as a session key of
// the admin (gnokey maketx session create), which it picks on its own.
//
// it never changes a result that is already on chain, never voids or moves
// a match, and only sends a score once espn marks the match as full time.
// postponed or abandoned matches are listed for the admin to handle.

import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const NETWORKS = {
  testnet: { chainId: "onyx-1", rpc: "https://rpc.onyx.testnets.gno.land:443" },
  mainnet: { chainId: "gnoland-1", rpc: "https://rpc.gno.land:443" },
};
const FEED = "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard";
const MAX_PER_RUN = 12; // a full matchweek is 10
const LOOKBACK_DAYS = 10; // ignore anything that kicked off longer ago
const OFF_STATUSES = ["STATUS_POSTPONED", "STATUS_CANCELED", "STATUS_ABANDONED", "STATUS_SUSPENDED", "STATUS_DELAYED"];

const send = process.argv.includes("--send");
const realm = (process.env.REALM_PATH ?? "").trim();
const netName = process.env.NETWORK === "mainnet" ? "mainnet" : "testnet";
const net = NETWORKS[netName];
const gnokey = process.env.GNOKEY || "gnokey";
const keyName = process.env.KEY_NAME || "matchday-bot";
const home = process.env.GNOKEY_HOME || "";

if (!/^gno\.land\/r\/[a-z0-9_/.]+$/.test(realm)) fail("set REALM_PATH to the realm, e.g. gno.land/r/g1.../matchday");

const norm = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const day = (unix) => new Date(unix * 1000).toISOString().slice(0, 10).replace(/-/g, "");

// -- chain reads (through the public rpc, no key needed)

async function render(path) {
  const data = Buffer.from(`${realm}:${path}`).toString("base64");
  const res = await fetch(net.rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "abci_query", params: { path: "vm/qrender", data } }),
  });
  if (!res.ok) throw new Error(`rpc ${res.status}`);
  const base = (await res.json())?.result?.response?.ResponseBase;
  if (!base) throw new Error("unexpected rpc answer");
  if (base.Error) throw new Error(base.Log || "query failed");
  return JSON.parse(Buffer.from(base.Data ?? "", "base64").toString("utf8"));
}

// -- feed reads

async function feedDay(d) {
  const res = await fetch(`${FEED}?dates=${d}`, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`feed ${res.status} for ${d}`);
  const body = await res.json();
  return (body.events ?? []).flatMap((ev) => {
    const comp = ev?.competitions?.[0];
    const home = comp?.competitors?.find((c) => c?.homeAway === "home");
    const away = comp?.competitors?.find((c) => c?.homeAway === "away");
    const type = (comp?.status ?? ev?.status)?.type ?? {};
    if (!home?.team?.displayName || !away?.team?.displayName) return [];
    return [{
      id: String(ev.id),
      home: home.team.displayName,
      away: away.team.displayName,
      kickoff: Math.floor(Date.parse(ev.date) / 1000),
      state: type.state,
      status: String(type.name ?? ""),
      completed: !!type.completed,
      homeGoals: Number(home.score),
      awayGoals: Number(away.score),
    }];
  });
}

// -- plan

async function plan() {
  const now = Math.floor(Date.now() / 1000);
  const summary = await render("api/summary");
  const due = [];
  for (const w of summary.weeks) {
    const wk = await render(`api/week/${w.week}`);
    for (const m of wk.matches) {
      if (m.status === "scheduled" && m.kickoff <= now && m.kickoff >= now - LOOKBACK_DAYS * 86400) due.push(m);
    }
  }
  const days = [...new Set(due.flatMap((m) => [day(m.kickoff - 86400), day(m.kickoff), day(m.kickoff + 86400)]))];
  const events = (await Promise.all(days.map(feedDay))).flat();

  const todo = [];
  const notes = [];
  for (const m of due) {
    const ev = events.find((e) => norm(e.home) === norm(m.home) && norm(e.away) === norm(m.away) &&
      Math.abs(e.kickoff - m.kickoff) <= 3 * 86400);
    const label = `#${m.id} ${m.home} v ${m.away}`;
    if (!ev) {
      const swapped = events.find((e) => norm(e.home) === norm(m.away) && norm(e.away) === norm(m.home));
      notes.push(`${label}: ${swapped ? "the feed has home and away the other way round, left for the admin" : "not in the feed yet"}`);
      continue;
    }
    if (OFF_STATUSES.includes(ev.status)) {
      notes.push(`${label}: the feed says ${ev.status.replace("STATUS_", "").toLowerCase()}, the admin can void or move it`);
      continue;
    }
    if (ev.state !== "post" || !ev.completed) {
      notes.push(`${label}: ${ev.state === "in" ? `in play, ${ev.homeGoals}-${ev.awayGoals}` : "not started in the feed"}`);
      continue;
    }
    const ok = (g) => Number.isInteger(g) && g >= 0 && g <= 20;
    if (!ok(ev.homeGoals) || !ok(ev.awayGoals)) {
      notes.push(`${label}: the feed gave an odd score, left for the admin`);
      continue;
    }
    todo.push({ id: m.id, label, home: ev.homeGoals, away: ev.awayGoals });
  }
  return { admin: summary.admin, due, send: todo.slice(0, MAX_PER_RUN), notes };
}

// -- signing

function botAddress() {
  const out = execFileSync(gnokey, ["list", ...(home ? ["-home", home] : [])], { encoding: "utf8" });
  const line = out.split("\n").find((l) => l.includes(`${keyName} (`));
  const addr = line?.match(/addr: (g1[0-9a-z]+)/)?.[1];
  if (!addr) fail(`no key named ${keyName} in gnokey`);
  return addr;
}

function setResult(r, master) {
  const args = [
    "maketx", "call",
    ...(home ? ["-home", home] : []),
    ...(master ? ["-master", master] : []),
    "-pkgpath", realm, "-func", "SetResult",
    "-args", String(r.id), "-args", String(r.home), "-args", String(r.away),
    "-gas-fee", process.env.GAS_FEE || "1000000ugnot", "-gas-wanted", process.env.GAS_WANTED || "20000000",
    "-broadcast", "-chainid", net.chainId, "-remote", net.rpc,
    "-insecure-password-stdin",
    keyName,
  ];
  const res = spawnSync(gnokey, args, { input: `${process.env.KEY_PASSWORD ?? ""}\n`, encoding: "utf8" });
  const out = `${res.stdout ?? ""}${res.stderr ?? ""}`.trim();
  return { ok: res.status === 0, out: out.split("\n").slice(-4).join(" | ") };
}

// -- main

const lines = [];
const log = (s) => {
  console.log(s);
  lines.push(s);
};

try {
  const p = await plan();
  log(`realm ${realm} on ${netName}: ${p.due.length} match(es) past kickoff without a result, ${p.send.length} finished in the feed`);
  p.notes.forEach((n) => log(`- ${n}`));

  if (p.send.length && send) {
    const me = botAddress();
    const master = me === p.admin ? "" : p.admin;
    log(master ? `signing as a session key of the admin ${p.admin}` : `signing as the admin ${me}`);
    for (const r of p.send) {
      const res = setResult(r, master);
      if (!res.ok) process.exitCode = 1;
      log(`- ${r.label}: ${r.home}-${r.away} ${res.ok ? "sent" : `failed (${res.out})`}`);
    }
  } else {
    p.send.forEach((r) => log(`- ${r.label}: full time ${r.home}-${r.away}${send ? "" : ", would send SetResult"}`));
  }

  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `todo=${p.send.length}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### auto scores\n\n${lines.join("\n")}\n`);
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}

function fail(msg) {
  console.error(`auto-scores: ${msg}`);
  process.exit(1);
}
