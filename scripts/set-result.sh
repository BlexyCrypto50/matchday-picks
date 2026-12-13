#!/usr/bin/env bash
# enter a final score after full time.
#
#   ./scripts/set-result.sh testnet <keyname> <match id> <home goals> <away goals>
source "$(dirname "$0")/common.sh"
need gnokey
NET="${1:?usage: set-result.sh testnet|mainnet <keyname> <id> <home> <away>}"
KEY="${2:?missing keyname}"; ID="${3:?missing match id}"; H="${4:?missing home goals}"; A="${5:?missing away goals}"
network "$NET"
ADDR="$(address_of "$KEY")"
gnokey maketx call -pkgpath "$(realm_path "$ADDR")" -func SetResult -args "$ID" -args "$H" -args "$A" \
  -gas-fee "${GAS_FEE:-1000000ugnot}" -gas-wanted "${GAS_WANTED:-20000000}" \
  -broadcast -chainid "$CHAIN_ID" -remote "$REMOTE" "$KEY"
