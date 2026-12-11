package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// The relay (frontend/worker/live.js) checks these tokens, so they must be
// made exactly its way. The expected value was made with Node's crypto the
// same way the relay checks it.
func TestMintLiveTokenMatchesRelay(t *testing.T) {
	got := mintLiveToken("test-secret", "0123456789abcdef0123456789abcdef", "viewer", time.Unix(1800000000, 0))
	const want = "eyJzaWQiOiIwMTIzNDU2Nzg5YWJjZGVmMDEyMzQ1Njc4OWFiY2RlZiIsInJvbGUiOiJ2aWV3ZXIiLCJleHAiOjE4MDAwMDAwMDB9.BsyNwI0HZdvYqG0BBroW3Y1X4VbbA_z8ZRnsSupz0vw"
	if got != want {
		t.Errorf("token\n got %s\nwant %s", got, want)
	}
}

func TestLiveNeedsSignIn(t *testing.T) {
	t.Setenv("CLERK_ISSUER", "https://example.clerk.accounts.dev")
	for _, c := range []struct {
		path, auth string
		handler    http.HandlerFunc
	}{
		{"/live/start", "", receiveLiveStart},
		{"/live/start", "Basic abc", receiveLiveStart},
		{"/live/stop", "", receiveLiveStop},
	} {
		r := httptest.NewRequest(http.MethodPost, c.path, strings.NewReader(`{"url":"https://example.com","region":"japan"}`))
		r.RemoteAddr = "203.0.113.7"
		if c.auth != "" {
			r.Header.Set("Authorization", c.auth)
		}
		w := httptest.NewRecorder()
		c.handler(w, r)
		if w.Code != http.StatusUnauthorized {
			t.Errorf("%s with %q: got %d, want 401", c.path, c.auth, w.Code)
		}
	}
}

func TestLiveRefusesBlockedAddress(t *testing.T) {
	blocked := blockedNetworks[0].Addr().String()
	r := httptest.NewRequest(http.MethodPost, "/live/start", strings.NewReader(`{}`))
	r.RemoteAddr = blocked
	w := httptest.NewRecorder()
	receiveLiveStart(w, r)
	if w.Code != http.StatusForbidden {
		t.Errorf("got %d, want 403", w.Code)
	}
}

func TestLiveMonthlyCounterFollowsBillingMonth(t *testing.T) {
	t.Setenv("LIVE_SESSIONS_PRO_MONTHLY", "12")
	a := account{UserID: "user_1", PeriodStart: 1796000000, PeriodEnd: 1798592000}
	counter, err := liveMonthlyCounter(a, time.Unix(1797000000, 0))
	if err != nil {
		t.Fatal(err)
	}
	if counter.key != "live#user#user_1#period#1796000000" || counter.limit != 12 {
		t.Errorf("got %q limit %d", counter.key, counter.limit)
	}
	// Kept apart from the test allowance, so live sessions never use up tests.
	tests, _ := func() (dailyCounter, error) {
		t.Setenv("RATE_LIMIT_PRO_MONTHLY", "1000")
		return proMonthlyCounter(a, time.Unix(1797000000, 0))
	}()
	if tests.key == counter.key {
		t.Error("live sessions and tests share a counter")
	}
}
