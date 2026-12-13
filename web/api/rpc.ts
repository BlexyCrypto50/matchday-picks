// a narrow read-only proxy to the gno.land rpc. it only forwards
// abci_query calls for vm/qrender, so it cannot be used to send transactions
// or as an open relay. picks are signed and sent by the player's own wallet.

const REMOTES: Record<string, string> = {
  testnet: "https://rpc.onyx.testnets.gno.land:443",
  mainnet: "https://rpc.gno.land:443",
};

export const config = { runtime: "edge" };

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") {
    return json({ error: "use POST" }, 405);
  }
  let body: { method?: string; params?: { path?: string; data?: string } };
  try {
    body = await req.json();
  } catch {
    return json({ error: "bad json" }, 400);
  }
  if (body?.method !== "abci_query" || body?.params?.path !== "vm/qrender" || typeof body.params.data !== "string") {
    return json({ error: "only vm/qrender queries are allowed" }, 400);
  }
  if (body.params.data.length > 512) {
    return json({ error: "query too long" }, 400);
  }
  const network = process.env.VITE_NETWORK === "mainnet" ? "mainnet" : "testnet";
  const upstream = await fetch(REMOTES[network], {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "abci_query",
      params: { path: "vm/qrender", data: body.params.data },
    }),
  });
  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: { "content-type": "application/json", "cache-control": "s-maxage=5, stale-while-revalidate=20" },
  });
}

function json(v: unknown, status: number): Response {
  return new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
}
