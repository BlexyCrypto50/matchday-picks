// a thin wrapper over the adena wallet extension. the wallet holds the keys
// and asks the player to approve every transaction; this site never sees them.
import { config } from "./config";

interface AdenaResponse<T = unknown> {
  code?: number;
  status: "success" | "failure";
  type: string;
  message: string;
  data: T;
}

interface Adena {
  AddEstablish(name: string): Promise<AdenaResponse>;
  GetAccount(): Promise<AdenaResponse<{ address: string; chainId: string }>>;
  SwitchNetwork(chainId: string): Promise<AdenaResponse>;
  AddNetwork(net: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaResponse>;
  DoContract(tx: {
    messages: { type: string; value: Record<string, unknown> }[];
    gasFee: number;
    gasWanted: number;
    memo?: string;
  }): Promise<AdenaResponse<{ hash?: string }>>;
}

declare global {
  interface Window {
    adena?: Adena;
  }
}

export function hasAdena(): boolean {
  return typeof window !== "undefined" && !!window.adena;
}

function wallet(): Adena {
  const adena = window.adena;
  if (!adena) throw new Error("install the adena wallet to play");
  return adena;
}

async function account(adena: Adena) {
  const acct = await adena.GetAccount();
  if (acct.status !== "success") {
    throw new Error(acct.message ? `adena: ${acct.message.toLowerCase()}` : "unlock adena and try again");
  }
  return acct.data;
}

// ensureNetwork makes sure adena is on the same chain as the realm. it asks
// adena to switch, and adds the network first if adena doesn't know it yet.
async function ensureNetwork(adena: Adena): Promise<string> {
  let acct = await account(adena);
  if (acct.chainId === config.chainId) return acct.address;

  let sw = await adena.SwitchNetwork(config.chainId);
  if (sw.status !== "success" && typeof adena.AddNetwork === "function") {
    await adena.AddNetwork({ chainId: config.chainId, chainName: config.chainName, rpcUrl: config.rpc });
    sw = await adena.SwitchNetwork(config.chainId);
  }
  acct = await account(adena);
  if (acct.chainId !== config.chainId) {
    throw new Error(`switch adena to ${config.chainName} (${config.chainId}) and try again`);
  }
  return acct.address;
}

export async function connect(): Promise<string> {
  const adena = wallet();
  const est = await adena.AddEstablish("matchday picks");
  // ALREADY_CONNECTED comes back as a failure, which is fine.
  if (est.status !== "success" && est.type !== "ALREADY_CONNECTED") {
    throw new Error(est.message ? `adena: ${est.message.toLowerCase()}` : "adena did not connect");
  }
  return ensureNetwork(adena);
}

// thrown when adena now holds a different account from the one the page connected.
export const ACCOUNT_SWITCHED = "adena switched accounts: connect again";

export async function callRealm(caller: string, func: string, args: string[]): Promise<string | undefined> {
  const adena = wallet();
  const addr = await ensureNetwork(adena);
  if (addr !== caller) throw new Error(ACCOUNT_SWITCHED);
  const res = await adena.DoContract({
    messages: [
      {
        type: "/vm.m_call",
        value: { caller, send: "", max_deposit: "", pkg_path: config.realm, func, args },
      },
    ],
    // a pick costs well under this; the same limits load the fixtures on testnet.
    gasFee: 1000000,
    gasWanted: 20000000,
    memo: "",
  });
  if (res.status !== "success") throw new Error(res.message || "the wallet did not send it");
  return res.data?.hash;
}

// the realm takes the match id as a string and the two scores as ints.
export const pickArgs = (matchId: number, home: number, away: number) => [String(matchId), String(home), String(away)];

export const sendPick = (caller: string, matchId: number, home: number, away: number) =>
  callRealm(caller, "Pick", pickArgs(matchId, home, away));

export const sendName = (caller: string, name: string) => callRealm(caller, "SetName", [name]);
