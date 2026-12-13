#!/usr/bin/env bash
# load a fixtures csv into your deployed realm in one transaction.
#
#   ./scripts/add-fixtures.sh testnet <keyname> <week> fixtures/week17.csv ["dec 19 to 21"]
#
# csv columns: home,away,kickoff_unix_utc (extra columns are ignored).
source "$(dirname "$0")/common.sh"
need gnokey

NET="${1:?usage: add-fixtures.sh testnet|mainnet <keyname> <week> <csv> [label]}"
KEY="${2:?missing keyname}"
WEEK="${3:?missing week number}"
CSV="${4:?missing csv file}"
LABEL="${5:-}"
network "$NET"

ADDR="$(address_of "$KEY")"
[ -n "$ADDR" ] || { echo "no key named '$KEY' in gnokey list" >&2; exit 1; }
PKG="$(realm_path "$ADDR")"

BATCH="$(tail -n +2 "$CSV" | awk -F, 'NF>=3 {printf "%s%s|%s|%s", (n++?";":""), $1, $2, $3}')"
echo "adding $(tail -n +2 "$CSV" | grep -c .) fixtures to week $WEEK on $PKG"

call() {
  gnokey maketx call -pkgpath "$PKG" -func "$1" "${@:2}" \
    -gas-fee "${GAS_FEE:-1000000ugnot}" -gas-wanted "${GAS_WANTED:-20000000}" \
    -max-deposit "${MAX_DEPOSIT:-10000000ugnot}" \
    -broadcast -chainid "$CHAIN_ID" -remote "$REMOTE" "$KEY"
}

call AddMatches -args "$WEEK" -args "$BATCH"
[ -n "$LABEL" ] && call SetWeekLabel -args "$WEEK" -args "$LABEL"
call SetCurrentWeek -args "$WEEK"
echo "done: $WEB/r/$ADDR/matchday:week/$WEEK"
