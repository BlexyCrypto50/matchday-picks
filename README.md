# matchday picks

a free football prediction league that lives in a gno.land realm.

pick a scoreline for each match before kickoff. an exact score earns **3 points**, the right result (home win, draw or away win) earns **1**. picks lock on chain at kickoff, an admin enters the final score, and the realm scores every pick at once. the leaderboard renders straight in gnoweb.

nothing is staked and nothing is paid out. it costs players only the gas for a pick.

## try it

- **site:** https://matchday-picks.vercel.app (picks are signed with the [adena](https://adena.app) wallet)
- **realm on gnoweb:** https://onyx.testnets.gno.land/r/g1pafvtgd3n3n6027g9xcl2x72dy2eza3dehpv4y/matchday
- **realm path:** `gno.land/r/g1pafvtgd3n3n6027g9xcl2x72dy2eza3dehpv4y/matchday`
- **network:** onyx testnet, chain id `onyx-1`

premier league matchweek 17 (dec 19 to 21) is loaded. connect adena, pick a scoreline and lock it in before kickoff.

## what's in here

```
realm/      the gno realm: state, scoring, admin calls, gnoweb pages, json api, tests
scripts/    deploy the realm, load fixtures and enter results with your own gnokey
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

individual picks stay hidden until kickoff, so nobody can copy the crowd. before kickoff you only see the home / draw / away split.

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

## license

mit
