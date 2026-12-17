# matchday picks

a free football prediction league that lives in a gno.land realm.

pick a scoreline for each match before kickoff. an exact score earns **3 points**, the right result (home win, draw or away win) earns **1**. picks lock on chain at kickoff, a score bot enters the final score (the admin can enter or correct it by hand), and the realm scores every pick at once. the leaderboard renders straight in gnoweb.

nothing is staked and nothing is paid out. it costs players only the network fee for a pick, which the site sets at 1 gnot.

## try it

- **site:** https://matchday-picks.vercel.app (picks are signed with the [adena](https://adena.app) wallet)
- **realm on gnoweb:** https://gno.land/r/g1pafvtgd3n3n6027g9xcl2x72dy2eza3dehpv4y/matchday
- **realm path:** `gno.land/r/g1pafvtgd3n3n6027g9xcl2x72dy2eza3dehpv4y/matchday`
- **network:** gno.land mainnet, chain id `gnoland-1` (first built and tested on onyx testnet, `onyx-1`, at the same path)
- **admin dashboard:** https://matchday-picks.vercel.app/#/admin (opens only for the admin address in adena)

the dec 19 to 21 premier league fixtures are loaded (listed as week 17). connect adena on gno.land mainnet, pick a scoreline and lock it in before kickoff. a pick is a real mainnet transaction that the site sends with a 1 gnot network fee, so the wallet needs a little over 1 gnot.

## what's in here

```
realm/      the gno realm: state, scoring, admin calls, gnoweb pages, json api, tests
scripts/    deploy the realm, load fixtures and enter results with your own gnokey,
            plus auto-scores.mjs (enters full-time scores) and bot-check.mjs
.github/    the auto scores workflow (scheduled every 10 minutes) and the bot check workflow
fixtures/   premier league matchweek 17 (dec 19 to 21) as csv
web/        the frontend (vite, react, typescript), deployed on vercel
docs/       the design direction
```

## the realm

player calls:

| call | what it does |
|---|---|
| `Pick(matchID, home, away)` | make or change a pick. fails once kickoff has passed. goals are 0 to 20. |
| `SetName(name)` | optional display name, 3 to 20 characters of a-z, 0-9 or `_`. |

admin calls (the key that deploys the realm is the admin):

| call | what it does |
|---|---|
| `AddMatch(week, home, away, kickoff)` | add one fixture. kickoff is a unix time and must be in the future. |
| `AddMatches(week, "Home\|Away\|kickoff;...")` | add a batch of fixtures in one transaction. |
| `SetResult(matchID, home, away)` | enter the final score after kickoff. calling it again corrects the result and re-scores. |
| `VoidMatch(matchID)` | void a postponed or abandoned match and take back any points it gave. |
| `RescheduleMatch(matchID, kickoff)` | move a match that hasn't started. |
| `SetCurrentWeek(week)`, `SetWeekLabel(week, label)` | which week the home page shows, and its label. |
| `TransferAdmin(addr)` | hand the admin role to another address. |

ranking: points, then exact scores, then who joined first. players level on points and exact scores share a rank.

match pages hide individual picks until kickoff. before kickoff they show only the crowd: the home / draw / away split and the most picked scorelines. picks are stored on chain, so they are public data: each player's own page (`:player/<address>`) lists their picks, and that is how the site shows you yours.

### gnoweb pages

`:` home (this week) · `:week/17` · `:match/1` · `:leaderboard` · `:player/<address>` · `:rules`

each open match has a "pick" link that opens the transaction in a gnoconnect wallet such as adena.

### json for the frontend

`:api/summary` · `:api/week/<n>` · `:api/match/<id>` · `:api/leaderboard` · `:api/player/<address>`

### tests

from a gno checkout, copy `realm/` into `examples/gno.land/r/<anything>/matchday` and run:

```
gno test ./examples/gno.land/r/<anything>/matchday
gno lint ./examples/gno.land/r/<anything>/matchday
```

16 tests cover scoring, kickoff locks, picks after a void, corrected results, rescheduling, tied ranks, names, admin checks, rendering and the json api.

## deploy

you need [gnokey](https://docs.gno.land) and a key with a little gnot for gas. the scripts never touch your key or password; gnokey asks for the password itself.

```
gnokey add mykey                                   # once, if you don't have a key yet
./scripts/deploy.sh testnet mykey                  # deploys gno.land/r/<your address>/matchday
./scripts/add-fixtures.sh testnet mykey 17 fixtures/week17.csv "dec 19 to 21"
./scripts/set-result.sh testnet mykey 1 2 1        # after full time: match 1 finished 2-1
```

swap `testnet` for `mainnet` when you're ready. a deployed realm can't be edited, so deploy a fresh path for changes.

## the frontend

```
cd web
cp .env.example .env.local    # set VITE_REALM_PATH to your realm path
npm install
npm run dev
```

with `VITE_REALM_PATH` empty the site shows clearly labelled example data. reads go through a small vercel edge function (`web/api/rpc.ts`) that only forwards realm render queries. picks are signed in the player's adena wallet.

on vercel, set `VITE_REALM_PATH` and `VITE_NETWORK` (`testnet` or `mainnet`) and redeploy.

## live scores and team crests

the site reads espn's public premier league scoreboard through `web/api/live.ts` (no key or signup). while a match is on, its card shows the live score and minute; after full time it shows the score until the result is on chain. live scores are display only: points come from the on-chain result.

club crests come from the same source, matched by team name in `web/src/teams.ts`. if a crest can't load, the card shows the team's initials. crests are the clubs' trademarks and are shown only to identify the teams.

## admin dashboard

open `#/admin` on the site and connect adena with the admin address (any other address sees a locked page, and the realm rejects admin calls from any other address anyway). it shows each fixture's on-chain state next to the live feed, and lets the admin enter or correct a result, move or void a match, add a fixture, set the current week and title a week.

every action can be done two ways:

- **adena:** connect adena with the admin address and press the button.
- **gnokey:** press "gnokey command", copy it, and run it in your terminal (type your key name in the box first).

## auto scores

`.github/workflows/auto-scores.yml` is scheduled every 10 minutes. github often runs frequent schedules late or skips some, so on a matchday you can also start it by hand (**actions → auto scores → run workflow**) or enter a result from the admin dashboard. it reads the realm's fixtures, checks espn's scoreboard, and sends `SetResult` for every match espn marks as full time. it never overwrites a result already on chain, and leaves postponed or abandoned matches to the admin (the run summary lists them).

without a key it only checks and lists what it would send. to let it sign, give it its own key, limited by a gno **session** to this realm only:

```
gnokey add matchday-bot                 # write down the 24 words it shows; keep them private
gnokey list                             # copy matchday-bot's "pub: gpub1..." value

gnokey maketx session create \
  -pubkey <matchday-bot gpub1...> \
  -allow-paths vm/exec:gno.land/r/<your address>/matchday \
  -spend-limit 15000000ugnot -spend-period 2592000 -expires-at 4w \
  -gas-fee 1000000ugnot -gas-wanted 20000000 \
  -broadcast -chainid gnoland-1 -remote https://rpc.gno.land:443 \
  mykey
```

`mykey` is the realm's admin key. the session lets the bot key call this realm as the admin and nothing else, pay at most 15 gnot in 30 days from the admin's balance (each result costs a little over 1 gnot: the 1 gnot gas fee plus a small storage deposit, so about 12 results), and it stops after 4 weeks. revoke it any time with `gnokey maketx session revoke`.

then on github: **settings → secrets and variables → actions → new repository secret**, name `GNO_BOT_MNEMONIC`, value the 24 words (keep the old one if you reuse the same bot key). on mainnet the bot also waits for a go-ahead, so it never spends gnot before its session exists: under **variables**, add `MATCHDAY_BOT` with the value `on`. remove it, or set it to `off`, to stop the bot sending.

the workflow runs on mainnet against `gno.land/r/g1pafvtgd3n3n6027g9xcl2x72dy2eza3dehpv4y/matchday` by default. for another realm or the testnet, add repository variables `MATCHDAY_REALM` and `MATCHDAY_NETWORK` (`testnet`); on testnet `MATCHDAY_BOT` isn't needed.

to check the bot before a match ends, run **actions → bot check → run workflow**. it recovers the bot key from `GNO_BOT_MNEMONIC`, reads the bot's session under the admin on chain (allowed paths, expiry, gas left) and dry runs one admin-only call, `SetCurrentWeek` with the week it already is, through that session with `gnokey -simulate only`. nothing is broadcast, the realm doesn't change and no gnot is spent. it ends with `result: PASS` or names what failed. the dry run proves the key, the session and admin access; it doesn't run `SetResult` itself, so the first real result is the first time the bot pays a storage deposit through the session.

run it by hand: `NETWORK=mainnet REALM_PATH=gno.land/r/<addr>/matchday node scripts/auto-scores.mjs` (add `--send` to sign with your local `matchday-bot` key). the scripts default to the testnet when `NETWORK` isn't set; the workflows always set it.

## license

mit
