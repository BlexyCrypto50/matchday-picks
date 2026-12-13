package matchday

import (
	"strings"
	"testing"
	"time"

	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/p/nt/urequire/v0"
)

var (
	adminAddr = testutils.TestAddress("admin")
	alice     = testutils.TestAddress("alice")
	bob       = testutils.TestAddress("bob")
	carol     = testutils.TestAddress("carol")
)

func reset() {
	admin = adminAddr
	currentWeek = 1
	matches = avl.NewTree()
	weekLabels = avl.NewTree()
	weekIndex = avl.NewTree()
	picksByID = avl.NewTree()
	players = avl.NewTree()
	names = avl.NewTree()
	matchSeq = 0
	playerSeq = 0
	totalPicks = 0
}

// soon is a kickoff one minute from now. one block is five seconds.
func soon() int64 {
	return time.Now().Unix() + 60
}

func pastKickoff() {
	testing.SkipHeights(13)
}

func playerOf(t *testing.T, addr address) *player {
	p, ok := getPlayer(addr)
	urequire.True(t, ok, "player should exist")
	return p
}

func TestScorePick(t *testing.T) {
	uassert.Equal(t, 3, scorePick(2, 1, 2, 1))
	uassert.Equal(t, 1, scorePick(3, 1, 2, 1))
	uassert.Equal(t, 1, scorePick(0, 0, 2, 2))
	uassert.Equal(t, 0, scorePick(1, 2, 2, 1))
	uassert.Equal(t, 0, scorePick(1, 1, 2, 1))
	uassert.Equal(t, 3, scorePick(0, 0, 0, 0))
}

func TestAdminOnly(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "only the admin can do this", func() {
		AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())
	})
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	id := AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())
	uassert.Equal(t, "1", id)
	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "only the admin can do this", func() {
		VoidMatch(cross(cur), "1")
	})
	uassert.AbortsWithMessage(t, cur, "only the admin can do this", func() {
		TransferAdmin(cross(cur), bob)
	})
}

func TestAddMatchValidation(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	uassert.AbortsWithMessage(t, cur, "kickoff must be in the future", func() {
		AddMatch(cross(cur), 1, "Arsenal", "Chelsea", time.Now().Unix()-1)
	})
	uassert.AbortsWithMessage(t, cur, "a team cannot play itself", func() {
		AddMatch(cross(cur), 1, "Arsenal", "Arsenal", soon())
	})
	uassert.AbortsWithMessage(t, cur, "team names are 2 to 32 plain characters", func() {
		AddMatch(cross(cur), 1, "Arsenal](evil)", "Chelsea", soon())
	})
	uassert.AbortsWithMessage(t, cur, "weeks start at 1", func() {
		AddMatch(cross(cur), 0, "Arsenal", "Chelsea", soon())
	})
}

func TestAddMatchesBatch(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	k := soon()
	batch := "Arsenal|Chelsea|" + i64(k) + "; Liverpool|Everton|" + i64(k+3600) + ";"
	ids := AddMatches(cross(cur), 2, batch)
	uassert.Equal(t, "1,2", ids)
	ms := weekMatches(2)
	urequire.Equal(t, 2, len(ms))
	uassert.Equal(t, "Arsenal", ms[0].home)
	uassert.Equal(t, "Everton", ms[1].away)
	uassert.AbortsContains(t, cur, "each fixture needs", func() {
		AddMatches(cross(cur), 2, "Arsenal|Chelsea")
	})
}

func TestPickAndChange(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())

	testing.SetRealm(testing.NewUserRealm(alice))
	Pick(cross(cur), "1", 2, 1)
	m := mustMatch("1")
	uassert.Equal(t, 1, m.picks)
	uassert.Equal(t, 1, m.homeWins)

	// changing a pick moves the crowd counts and does not add a second pick
	Pick(cross(cur), "0001", 0, 0)
	uassert.Equal(t, 1, m.picks)
	uassert.Equal(t, 0, m.homeWins)
	uassert.Equal(t, 1, m.draws)
	uassert.Equal(t, 1, totalPicks)
	uassert.Equal(t, 1, playerOf(t, alice).picks.Size())

	uassert.AbortsContains(t, cur, "goals must be between 0 and", func() {
		Pick(cross(cur), "1", 21, 0)
	})
	uassert.AbortsContains(t, cur, "goals must be between 0 and", func() {
		Pick(cross(cur), "1", 0, -1)
	})
	uassert.AbortsWithMessage(t, cur, "unknown match 9", func() {
		Pick(cross(cur), "9", 1, 0)
	})
}

func TestPickLocksAtKickoff(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())
	pastKickoff()
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "picks locked at kickoff", func() {
		Pick(cross(cur), "1", 1, 0)
	})
}

func TestResultScoring(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())

	testing.SetRealm(testing.NewUserRealm(alice))
	Pick(cross(cur), "1", 2, 1) // exact
	testing.SetRealm(testing.NewUserRealm(bob))
	Pick(cross(cur), "1", 3, 0) // right result
	testing.SetRealm(testing.NewUserRealm(carol))
	Pick(cross(cur), "1", 0, 2) // wrong

	testing.SetRealm(testing.NewUserRealm(adminAddr))
	uassert.AbortsWithMessage(t, cur, "the match has not kicked off yet", func() {
		SetResult(cross(cur), "1", 2, 1)
	})
	pastKickoff()
	SetResult(cross(cur), "1", 2, 1)

	uassert.Equal(t, 3, playerOf(t, alice).points)
	uassert.Equal(t, 1, playerOf(t, alice).exact)
	uassert.Equal(t, 1, playerOf(t, bob).points)
	uassert.Equal(t, 1, playerOf(t, bob).correct)
	uassert.Equal(t, 0, playerOf(t, carol).points)

	rows := standings()
	uassert.Equal(t, alice, rows[0].addr)
	uassert.Equal(t, bob, rows[1].addr)
	uassert.Equal(t, carol, rows[2].addr)

	// correcting a result re-scores without double counting
	SetResult(cross(cur), "1", 0, 2)
	uassert.Equal(t, 0, playerOf(t, alice).points)
	uassert.Equal(t, 0, playerOf(t, alice).exact)
	uassert.Equal(t, 0, playerOf(t, bob).points)
	uassert.Equal(t, 3, playerOf(t, carol).points)
	uassert.Equal(t, 1, playerOf(t, carol).settled)
	uassert.Equal(t, carol, standings()[0].addr)
}

func TestVoidTakesPointsBack(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())
	testing.SetRealm(testing.NewUserRealm(alice))
	Pick(cross(cur), "1", 1, 1)
	pastKickoff()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	SetResult(cross(cur), "1", 1, 1)
	uassert.Equal(t, 3, playerOf(t, alice).points)

	VoidMatch(cross(cur), "1")
	uassert.Equal(t, 0, playerOf(t, alice).points)
	uassert.Equal(t, 0, playerOf(t, alice).exact)
	uassert.Equal(t, 0, playerOf(t, alice).settled)
	uassert.AbortsWithMessage(t, cur, "this match is void", func() {
		SetResult(cross(cur), "1", 1, 0)
	})
}

func TestVoidClosesPicks(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())
	VoidMatch(cross(cur), "1")
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "this match is void, picks are closed", func() {
		Pick(cross(cur), "1", 1, 0)
	})
}

func TestReschedule(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())
	RescheduleMatch(cross(cur), "1", time.Now().Unix()+7200)
	pastKickoff()
	testing.SetRealm(testing.NewUserRealm(alice))
	Pick(cross(cur), "1", 1, 0) // still open after the move
	uassert.Equal(t, 1, mustMatch("1").picks)
}

func TestTiesShareRank(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())
	AddMatch(cross(cur), 1, "Spurs", "Fulham", soon())
	testing.SetRealm(testing.NewUserRealm(alice))
	Pick(cross(cur), "1", 1, 0) // right result: 1
	Pick(cross(cur), "2", 1, 1) // exact: 3
	testing.SetRealm(testing.NewUserRealm(bob))
	Pick(cross(cur), "1", 2, 0) // exact: 3
	Pick(cross(cur), "2", 2, 2) // right result: 1
	testing.SetRealm(testing.NewUserRealm(carol))
	Pick(cross(cur), "1", 3, 0) // right result: 1
	pastKickoff()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	SetResult(cross(cur), "1", 2, 0)
	SetResult(cross(cur), "2", 1, 1)

	rows := standings()
	uassert.Equal(t, 1, rows[0].rank)
	uassert.Equal(t, 1, rows[1].rank)
	uassert.Equal(t, alice, rows[0].addr) // joined first
	uassert.Equal(t, 3, rows[2].rank)
}

func TestSetName(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(alice))
	SetName(cross(cur), "gunner_99")
	uassert.Equal(t, "gunner_99", playerOf(t, alice).name)
	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "that name is taken", func() {
		SetName(cross(cur), "gunner_99")
	})
	uassert.AbortsContains(t, cur, "names are 3 to 20", func() {
		SetName(cross(cur), "No Caps")
	})
	testing.SetRealm(testing.NewUserRealm(alice))
	SetName(cross(cur), "new_name")
	testing.SetRealm(testing.NewUserRealm(bob))
	SetName(cross(cur), "gunner_99") // the old name is free again
	uassert.Equal(t, "gunner_99", playerOf(t, bob).name)
}

func TestTransferAdmin(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	TransferAdmin(cross(cur), bob)
	uassert.Equal(t, bob, Admin())
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	uassert.AbortsWithMessage(t, cur, "only the admin can do this", func() {
		SetCurrentWeek(cross(cur), 2)
	})
	testing.SetRealm(testing.NewUserRealm(bob))
	SetCurrentWeek(cross(cur), 2)
	uassert.Equal(t, 2, CurrentWeek())
}

func TestRender(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())
	SetWeekLabel(cross(cur), 1, "dec 19 to 21")
	testing.SetRealm(testing.NewUserRealm(alice))
	SetName(cross(cur), "alice_fc")
	Pick(cross(cur), "1", 2, 1)

	home := Render("")
	uassert.True(t, strings.Contains(home, "# matchday picks"))
	uassert.True(t, strings.Contains(home, "matchweek 1: dec 19 to 21"))
	uassert.True(t, strings.Contains(home, "Arsenal v Chelsea"))
	uassert.True(t, strings.Contains(home, "$help&func=Pick&matchID=1"))
	uassert.True(t, strings.Contains(home, "alice_fc"))

	// individual picks stay hidden until kickoff
	m := Render("match/1")
	uassert.True(t, strings.Contains(m, "100%"))
	uassert.False(t, strings.Contains(m, "## every pick"))
	pastKickoff()
	m = Render("match/1")
	uassert.True(t, strings.Contains(m, "## every pick"))

	uassert.True(t, strings.Contains(Render("rules"), "exact score: 3 points"))
	uassert.True(t, strings.Contains(Render("leaderboard"), "alice_fc"))
	uassert.True(t, strings.Contains(Render("player/"+alice.String()), "alice_fc"))
	uassert.True(t, strings.Contains(Render("nope/[x](y)"), "nope/xy"))
}

func TestAPI(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	AddMatch(cross(cur), 1, "Arsenal", "Chelsea", soon())
	testing.SetRealm(testing.NewUserRealm(alice))
	Pick(cross(cur), "1", 2, 1)

	s := Render("api/summary")
	uassert.True(t, strings.Contains(s, `"currentWeek":1`))
	uassert.True(t, strings.Contains(s, `"weeks":[{"week":1,"label":"","matches":1}]`))

	w := Render("api/week/1")
	uassert.True(t, strings.Contains(w, `"home":"Arsenal"`))
	uassert.True(t, strings.Contains(w, `"crowd":{"home":1,"draw":0,"away":0}`))
	uassert.True(t, strings.Contains(w, `"top":[{"score":"2-1","count":1}]`))

	uassert.True(t, strings.Contains(Render("api/match/1"), `"picks":[]`))
	pastKickoff()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	SetResult(cross(cur), "1", 2, 1)
	uassert.True(t, strings.Contains(Render("api/match/1"), `"points":3,"scored":true`))
	uassert.True(t, strings.Contains(Render("api/leaderboard"), `"rank":1`))
	uassert.True(t, strings.Contains(Render("api/player/"+alice.String()), `"matchId":1,"home":2,"away":1,"points":3`))
	uassert.Equal(t, `{"error":"not found"}`, Render("api/bogus"))
}

// the same batch scripts/add-fixtures.sh builds from fixtures/week17.csv
func TestWeek17Fixtures(cur realm, t *testing.T) {
	reset()
	testing.SetRealm(testing.NewUserRealm(adminAddr))
	batch := "Brentford|Newcastle United|1797683400;AFC Bournemouth|Coventry City|1797692400;Leeds United|Fulham|1797692400;Manchester City|Hull City|1797692400;Nottingham Forest|Everton|1797692400;Liverpool|Tottenham Hotspur|1797701400;Brighton & Hove Albion|Ipswich Town|1797775200;Sunderland|Crystal Palace|1797775200;Arsenal|Manchester United|1797784200;Chelsea|Aston Villa|1797883200"
	ids := AddMatches(cross(cur), 17, batch)
	uassert.Equal(t, "1,2,3,4,5,6,7,8,9,10", ids)
	ms := weekMatches(17)
	urequire.Equal(t, 10, len(ms))
	uassert.Equal(t, "Brentford", ms[0].home)
	uassert.Equal(t, "Brighton & Hove Albion", ms[6].home)
	uassert.Equal(t, "Aston Villa", ms[9].away)
}
