#!/usr/bin/env bash
# shared helpers for the deploy scripts. these scripts never read, store or
# print a private key or mnemonic: gnokey asks for your key password itself.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

need() {
  command -v "$1" >/dev/null 2>&1 || { echo "missing: $1 (see README, 'deploy')" >&2; exit 1; }
}

network() {
  case "${1:-testnet}" in
    testnet) CHAIN_ID="onyx-1";     REMOTE="https://rpc.onyx.testnets.gno.land:443"; WEB="https://onyx.testnets.gno.land" ;;
    mainnet) CHAIN_ID="gnoland-1";  REMOTE="https://rpc.gno.land:443";              WEB="https://gno.land" ;;
    *) echo "unknown network: $1 (testnet or mainnet)" >&2; exit 1 ;;
  esac
}

# address_of KEYNAME prints the g1 address of a key in your local keybase.
address_of() {
  gnokey list | awk -v k="$1" '$2==k {for(i=1;i<=NF;i++) if($i ~ /^addr:/){print $(i+1); exit} }'
}

realm_path() {
  echo "gno.land/r/$1/matchday"
}

# stage_realm ADDR copies the realm (without tests) to a temp dir and
# points its module path at your namespace.
stage_realm() {
  local dir; dir="$(mktemp -d)"
  cp "$ROOT"/realm/*.gno "$dir"/
  rm -f "$dir"/*_test.gno
  printf 'module = "%s"\ngno = "0.9"\n' "$(realm_path "$1")" > "$dir/gnomod.toml"
  echo "$dir"
}
