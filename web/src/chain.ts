import { config } from "./config";
import type { Player, Standing, Summary, Week } from "./types";

function toBase64(s: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(s)));
}

function fromBase64(s: string): string {
  const bin = atob(s);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

// render asks the realm's Render function for a path, through /api/rpc.
async function render(path: string): Promise<string> {
  const res = await fetch("/api/rpc", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "abci_query",
      params: { path: "vm/qrender", data: toBase64(`${config.realm}:${path}`) },
    }),
  });
  if (!res.ok) throw new Error(`rpc ${res.status}`);
  const body = await res.json();
  const base = body?.result?.response?.ResponseBase;
  if (!base) throw new Error(body?.error?.message ?? "unexpected rpc answer");
  if (base.Error) throw new Error(base.Log || "query failed");
  return fromBase64(base.Data ?? "");
}

async function api<T>(path: string): Promise<T> {
  const out = JSON.parse(await render(`api/${path}`));
  if (out?.error) throw new Error(out.error);
  return out as T;
}

export const chain = {
  summary: () => api<Summary>("summary"),
  week: (n: number) => api<Week>(`week/${n}`),
  leaderboard: () => api<{ players: Standing[] }>("leaderboard").then((r) => r.players),
  player: (addr: string) => api<Player>(`player/${addr}`).catch(() => null),
};
