#!/usr/bin/env node
// bot check: proves the score bot can act for the realm, without sending anything.
//
//   1. reads the realm's admin and current week through the public rpc (no key)
//   2. finds the bot key in gnokey (the workflow recovers it from GNO_BOT_MNEMONIC)
//   3. reads the bot's session under the admin on chain: which paths it may call,
//      when it expires, and how much gas it may still spend
//   4. dry runs SetCurrentWeek(<the current week>) as the bot, through that session,
//      with gnokey's "-simulate only": the node runs the call in a sandbox and
//      throws the result away, gnokey never broadcasts it, and the copy the node
//      sees carries a blanked signature, so nobody can broadcast it either.
//      nothing changes on chain and no gnot is spent. the call is an admin-only
//      one that would only set the week to what it already is.
//
// it never sends SetResult or anything else. the score bot itself is
// scripts/auto-scores.mjs and is not touched by this check.
//
// env:
//   REALM_PATH     the realm, e.g. gno.land/r/g1.../matchday (required)
//   NETWORK        testnet (default) or mainnet
//   GNOKEY         gnokey binary (default: gnokey on PATH)
//   GNOKEY_HOME    gnokey home holding the bot key (default: gnokey's own)
//   KEY_NAME       bot key name in that home (default: matchday-bot)
//   KEY_PASSWORD   the bot key's password, passed to gnokey on stdin
//   RPC_URL, CHAIN_ID   override the network's rpc and chain id (for a local test chain)

import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const NETWORKS = {
  testnet: { chainId: "onyx-1", rpc: "https://rpc.onyx.testnets.gno.land:443" },
  mainnet: { chainId: "gnoland-1", rpc: "https://rpc.gno.land:443" },
};

const realm = (process.env.REALM_PATH ?? "").trim();
const netName = process.env.NETWORK === "mainnet" ? "mainnet" : "testnet";
const net = {
  chainId: process.env.CHAIN_ID || NETWORKS[netName].chainId,
  rpc: process.env.RPC_URL || NETWORKS[netName].rpc,
};
const gnokey = process.env.GNOKEY || "gnokey";
const keyName = process.env.KEY_NAME || "matchday-bot";
const home = process.env.GNOKEY_HOME || "";

const lines = [];
const log = (s) => {
  console.log(s);
  lines.push(s);
};
const pass = (s) => log(`- pass: ${s}`);
let failed = false;
const bad = (s) => {
  failed = true;
  log(`- FAIL: ${s}`);
};

function finish() {
  log(failed ? "\nresult: FAIL, the bot would not be able to enter scores" : "\nresult: PASS, the bot can enter scores when a match finishes");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### bot check\n\n${lines.join("\n")}\n`);
  process.exit(failed ? 1 : 0);
}

// -- chain reads (public rpc, no key)

async function abciQuery(path, data = "") {
  const res = await fetch(net.rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "abci_query",
      params: { path, data: Buffer.from(data).toString("base64") },
    }),
  });
  if (!res.ok) throw new Error(`rpc ${res.status}`);
  const base = (await res.json())?.result?.response?.ResponseBase;
  if (!base) throw new Error("unexpected rpc answer");
  return { error: base.Error ? shortLog(base.Log) : "", data: Buffer.from(base.Data ?? "", "base64").toString("utf8") };
}

// the one useful line of a chain error log
function shortLog(log) {
  const text = String(log ?? "");
  return text.match(/\d+\s+\S+:\d+ - (.+)/)?.[1]?.trim() || text.split("\n").find((l) => l.trim() && !l.includes("= Error =")) || "query failed";
}

// the first value stored under key anywhere inside a parsed json value
function find(v, key) {
  if (!v || typeof v !== "object") return undefined;
  if (Object.hasOwn(v, key)) return v[key];
  for (const child of Object.values(v)) {
    const got = find(child, key);
    if (got !== undefined) return got;
  }
  return undefined;
}

const coinsText = (c) => (Array.isArray(c) ? c.map((x) => `${x.amount}${x.denom}`).join(",") : String(c ?? "")) || "0ugnot";
const ugnot = (c) => Number(coinsText(c).match(/(\d+)ugnot/)?.[1] ?? 0);
const gnot = (u) => `${(u / 1e6).toLocaleString("en-US", { maximumFractionDigits: 2 })} gnot`;

function botAddress() {
  let out;
  try {
    out = execFileSync(gnokey, ["list", ...(home ? ["-home", home] : [])], { encoding: "utf8" });
  } catch {
    return "";
  }
  const line = out.split("\n").find((l) => l.includes(`${keyName} (`));
  return line?.match(/addr: (g1[0-9a-z]+)/)?.[1] ?? "";
}

// -- the check

if (!/^gno\.land\/r\/[a-z0-9_/.]+$/.test(realm)) {
  console.error("bot-check: set REALM_PATH to the realm, e.g. gno.land/r/g1.../matchday");
  process.exit(1);
}

try {
  log(`bot check for ${realm} on ${netName} (${net.chainId})\n`);

  // 1. the realm
  const q = await abciQuery("vm/qrender", `${realm}:api/summary`);
  if (q.error) throw new Error(`the realm did not answer: ${q.error}`);
  const summary = JSON.parse(q.data);
  const admin = summary.admin;
  const week = Number(summary.currentWeek);
  if (!/^g1[0-9a-z]+$/.test(admin ?? "") || !(week >= 1)) throw new Error("the realm's summary has no admin or current week");
  pass(`the realm answers on chain: admin ${admin}, current week ${week}, ${summary.matches} matches`);

  // 2. the bot key
  const bot = botAddress();
  if (!bot) {
    bad(`no key named ${keyName} in gnokey; check that the GNO_BOT_MNEMONIC secret holds the bot key's 24 words`);
    finish();
  }
  pass(`the bot key ${keyName} was recovered: ${bot}`);

  // 3. the session
  let master = "";
  if (bot === admin) {
    pass("the bot key is the admin key itself, so it needs no session");
  } else {
    master = admin;
    const s = await abciQuery(`auth/accounts/${admin}/session/${bot}`);
    if (s.error || !s.data || s.data === "null") {
      bad(`the chain has no session for ${bot} under the admin ${admin}${s.error ? ` (${s.error})` : ""}; create it with "gnokey maketx session create" (see the readme)`);
      finish();
    }
    const acc = JSON.parse(s.data);
    pass(`the admin has a session for the bot key on chain`);

    const paths = find(acc, "allow_paths") ?? [];
    const allowed = paths.some((p) => p === "*" || p === "vm/exec" || p === `vm/exec:${realm}`);
    if (paths.length) log(`  allowed: ${paths.join(", ")}`);
    if (paths.length && !allowed) bad("the session does not allow calls to this realm");

    const expires = Number(find(acc, "expires_at") ?? 0);
    const now = Number(summary.now) || Math.floor(Date.now() / 1000);
    if (expires === 0) log("  expires: never (until revoked)");
    else if (expires <= now) bad(`the session expired on ${new Date(expires * 1000).toISOString().slice(0, 16).replace("T", " ")} utc`);
    else {
      const days = Math.floor((expires - now) / 86400);
      log(`  expires: ${new Date(expires * 1000).toISOString().slice(0, 16).replace("T", " ")} utc, in ${days} day(s)`);
      if (days < 3) log("  note: the session ends in under 3 days; make a new one before the next matchweek");
    }

    const limit = ugnot(find(acc, "spend_limit"));
    const period = Number(find(acc, "spend_period") ?? 0);
    const reset = Number(find(acc, "spend_reset") ?? 0);
    const used = period && reset && now >= reset + period ? 0 : ugnot(find(acc, "spend_used"));
    if (!limit) bad("the session has no spend limit, so it cannot pay gas for any call");
    else {
      const left = Math.max(0, limit - used);
      log(`  gas budget: ${gnot(left)} left of ${gnot(limit)}${period ? ` per ${Math.round(period / 86400)} days` : ""}`);
      if (left < 1e6) bad("less than 1 gnot of gas budget is left, which is what one result can cost");
    }
  }

  // 4. the dry run
  const args = [
    "maketx", "call",
    ...(home ? ["-home", home] : []),
    ...(master ? ["-master", master] : []),
    "-pkgpath", realm, "-func", "SetCurrentWeek", "-args", String(week),
    "-gas-fee", "1000000ugnot", "-gas-wanted", "20000000",
    "-broadcast", "-simulate", "only",
    "-chainid", net.chainId, "-remote", net.rpc,
    "-insecure-password-stdin",
    keyName,
  ];
  const res = spawnSync(gnokey, args, { input: `${process.env.KEY_PASSWORD ?? ""}\n`, encoding: "utf8" });
  const out = `${res.stdout ?? ""}${res.stderr ?? ""}`;
  const height = Number(out.match(/HEIGHT:\s+(\d+)/)?.[1] ?? 0);
  const estimate = out.match(/estimated gas usage: (\d+)/)?.[1];
  if (height > 0) {
    bad(`gnokey reported block height ${height}, which means the call was sent; check the admin page and tell whoever set this up`);
  } else if (res.status === 0 && estimate) {
    pass(`dry run of SetCurrentWeek(${week}) as the bot${master ? " through the session" : ""}: the realm accepted it as the admin (about ${Number(estimate).toLocaleString("en-US")} gas). nothing was sent`);
  } else {
    const why = out.match(/^Data: (?!\S+\{)(.+)$/m)?.[1]?.trim() || out.match(/panic: (.+)/)?.[1]?.trim() ||
      out.trim().split("\n").filter((l) => l.trim() && !/^\s*\d+\s/.test(l)).slice(-2).join(" | ") || `gnokey exited with ${res.status}`;
    bad(`the dry run was refused: ${why}`);
  }
} catch (e) {
  bad(e instanceof Error ? e.message : String(e));
}

finish();
