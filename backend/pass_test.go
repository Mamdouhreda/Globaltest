package main

import (
	"testing"
	"time"
)

func TestHasPass(t *testing.T) {
	now := time.Date(2026, 12, 21, 12, 0, 0, 0, time.UTC)
	cases := []struct {
		name  string
		until int64
		want  bool
	}{
		{"never bought", 0, false},
		{"running", now.Add(time.Hour).Unix(), true},
		{"just ended", now.Unix(), false},
		{"ended yesterday", now.Add(-24 * time.Hour).Unix(), false},
	}
	for _, c := range cases {
		if got := (account{PassUntil: c.until}).hasPass(now); got != c.want {
			t.Errorf("%s: hasPass = %v, want %v", c.name, got, c.want)
		}
	}
}

func TestPassWindow(t *testing.T) {
	now := time.Date(2026, 12, 21, 12, 0, 0, 0, time.UTC)

	start, until := passWindow(account{}, now)
	if start != now.Unix() || until != now.Add(24*time.Hour).Unix() {
		t.Errorf("first pass: got %d-%d, want 24 hours from now", start, until)
	}

	// Bought with 5 hours left: those 5 hours are kept.
	running := account{PassStart: now.Add(-19 * time.Hour).Unix(), PassUntil: now.Add(5 * time.Hour).Unix()}
	start, until = passWindow(running, now)
	if start != now.Unix() || until != now.Add(29*time.Hour).Unix() {
		t.Errorf("second pass: got %d-%d, want now to 29 hours from now", start, until)
	}
}

func TestPassCountersAreOwnPerPass(t *testing.T) {
	a := account{UserID: "user_1", PassStart: 100, PassUntil: 200}
	b := account{UserID: "user_1", PassStart: 300, PassUntil: 400}
	if passCounter(a).key == passCounter(b).key {
		t.Error("two passes share a test counter")
	}
	if passCounter(a).limit != passTests || passLiveCounter(a).limit != passLiveSessions {
		t.Error("pass counters have the wrong limits")
	}
	if passLiveCounter(a).key == passCounter(a).key {
		t.Error("tests and live sessions share a counter")
	}
}

func TestLiveCounterForPass(t *testing.T) {
	now := time.Date(2026, 12, 21, 12, 0, 0, 0, time.UTC)
	a := account{UserID: "user_1", PassStart: now.Unix(), PassUntil: now.Add(time.Hour).Unix()}
	counter, err := liveMonthlyCounter(a, now)
	if err != nil {
		t.Fatal(err)
	}
	if counter.limit != passLiveSessions {
		t.Errorf("live limit on a pass = %d, want %d", counter.limit, passLiveSessions)
	}
}
