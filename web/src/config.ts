const realm = (import.meta.env.VITE_REALM_PATH ?? "").trim();
const network = import.meta.env.VITE_NETWORK === "mainnet" ? "mainnet" : "testnet";

export const config = {
  realm,
  network,
  live: realm !== "",
  chainId: network === "mainnet" ? "gnoland-1" : "onyx-1",
  chainName: network === "mainnet" ? "gno.land" : "gno.land onyx testnet",
  rpc: network === "mainnet" ? "https://rpc.gno.land:443" : "https://rpc.onyx.testnets.gno.land:443",
  gnoweb: network === "mainnet" ? "https://gno.land" : "https://onyx.testnets.gno.land",
  repo: "https://github.com/BlexyCrypto50/matchday-picks",
};

// the realm's page on gnoweb, e.g. https://onyx.testnets.gno.land/r/g1.../matchday:rules
export function gnowebUrl(path = ""): string {
  if (!config.live) return config.gnoweb;
  const base = config.gnoweb + config.realm.replace(/^gno\.land/, "");
  return path ? `${base}:${path}` : base;
}
