// a thin wrapper over the adena wallet extension. the wallet holds the keys
// and asks the player to approve every transaction; this site never sees them.
import { config } from "./config";

interface AdenaResponse<T = unknown> {
  status: "success" | "failure";
  type: string;
  message: string;
  data: T;
}

interface Adena {
  AddEstablish(name: string): Promise<AdenaResponse>;
  GetAccount(): Promise<AdenaResponse<{ address: string; chainId: string }>>;
  SwitchNetwork(chainId: string): Promise<AdenaResponse>;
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

export async function connect(): Promise<string> {
  const adena = window.adena;
  if (!adena) throw new Error("install the adena wallet to play");
  await adena.AddEstablish("matchday picks");
  let acct = await adena.GetAccount();
  if (acct.status !== "success") throw new Error(acct.message || "could not read your wallet");
  if (acct.data.chainId !== config.chainId) {
    await adena.SwitchNetwork(config.chainId);
    acct = await adena.GetAccount();
  }
  return acct.data.address;
}

async function call(caller: string, func: string, args: string[]): Promise<string | undefined> {
  const adena = window.adena;
  if (!adena) throw new Error("install the adena wallet to play");
  const res = await adena.DoContract({
    messages: [
      {
        type: "/vm.m_call",
        value: { caller, send: "", pkg_path: config.realm, func, args },
      },
    ],
    gasFee: 1000000,
    gasWanted: 10000000,
    memo: "",
  });
  if (res.status !== "success") throw new Error(res.message || "the wallet did not send it");
  return res.data?.hash;
}

export const sendPick = (caller: string, matchId: number, home: number, away: number) =>
  call(caller, "Pick", [String(matchId), String(home), String(away)]);

export const sendName = (caller: string, name: string) => call(caller, "SetName", [name]);
