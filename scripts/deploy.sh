#!/usr/bin/env bash
# deploy the matchday realm under your own address.
#
#   ./scripts/deploy.sh testnet <keyname>
#   ./scripts/deploy.sh mainnet <keyname>
#
# the key that deploys becomes the admin (it adds fixtures and enters results).
source "$(dirname "$0")/common.sh"
need gnokey

NET="${1:?usage: deploy.sh testnet|mainnet <keyname>}"
KEY="${2:?usage: deploy.sh testnet|mainnet <keyname>}"
network "$NET"

ADDR="$(address_of "$KEY")"
[ -n "$ADDR" ] || { echo "no key named '$KEY' in gnokey list" >&2; exit 1; }
PKG="$(realm_path "$ADDR")"
DIR="$(stage_realm "$ADDR")"

echo "network:  $NET ($CHAIN_ID)"
echo "admin:    $ADDR"
echo "realm:    $PKG"
echo
echo "gnokey simulates the transaction first and only broadcasts if it passes."
echo "it will ask for your key password."
echo

gnokey maketx addpkg \
  -pkgpath "$PKG" \
  -pkgdir "$DIR" \
  -gas-fee "${GAS_FEE:-1000000ugnot}" \
  -gas-wanted "${GAS_WANTED:-60000000}" \
  -max-deposit "${MAX_DEPOSIT:-20000000ugnot}" \
  -broadcast \
  -chainid "$CHAIN_ID" \
  -remote "$REMOTE" \
  "$KEY"

echo
echo "done. open it at: $WEB/r/$ADDR/matchday"
echo "for the frontend, set VITE_REALM_PATH=$PKG and VITE_NETWORK=$NET in vercel."
