package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestResultStat(t *testing.T) {
	cases := []struct {
		res  resultResponse
		want string
	}{
		{resultResponse{Status: "ok"}, statTestOK},
		{resultResponse{Status: "ok", Blocked: true}, statTestBlocked},
		{resultResponse{Status: "error"}, statTestError},
	}
	for _, c := range cases {
		if got := resultStat(c.res); got != c.want {
			t.Errorf("resultStat(%+v) = %q, want %q", c.res, got, c.want)
		}
	}
}

// The browser never reads /event's answer, so whatever it sends gets a 204.
func TestReceiveEventAlwaysAnswers(t *testing.T) {
	t.Setenv("RATE_LIMIT_TABLE", "")
	for _, body := range []string{`{"name":"pricing_click"}`, `{"name":"made_up"}`, `not json`, strings.Repeat("x", 10_000)} {
		rec := httptest.NewRecorder()
		receiveEvent(rec, httptest.NewRequest(http.MethodPost, "/event", strings.NewReader(body)))
		if rec.Code != http.StatusNoContent {
			t.Errorf("body %.20q: status %d, want 204", body, rec.Code)
		}
	}
}

// The page's names for what it counts must be ones the backend knows, or the
// counts are silently dropped.
func TestBrowserStatsCoverThePage(t *testing.T) {
	for _, name := range []string{"pricing_click", "get_pro_click", "live_click", "offer_seen"} {
		if !browserStats[name] {
			t.Errorf("browserStats doesn't count %q", name)
		}
	}
}

// A DynamoDB that never answers must not hold a visitor's request up for
// longer than statsTimeout, nor fail it.
func TestCountEventGivesUpQuickly(t *testing.T) {
	t.Setenv("RATE_LIMIT_TABLE", "globaltest-rate-limits")
	t.Setenv("AWS_REGION", "us-east-1")
	t.Setenv("AWS_ACCESS_KEY_ID", "test")
	t.Setenv("AWS_SECRET_ACCESS_KEY", "test")
	// A non-routable address: connecting just hangs.
	t.Setenv("AWS_ENDPOINT_URL_DYNAMODB", "http://10.255.255.1")

	start := time.Now()
	countEvent(context.Background(), statTestStarted)
	if took := time.Since(start); took > statsTimeout+700*time.Millisecond {
		t.Errorf("countEvent took %v with DynamoDB unreachable, want about %v", took, statsTimeout)
	}
}

// Only count=off, which the owner's browsers send, keeps a checkout uncounted.
func TestCountingOff(t *testing.T) {
	cases := map[string]bool{
		"/billing/pass":                       false,
		"/billing/pass?ui=embedded":           false,
		"/billing/pass?count=on":              false,
		"/billing/pass?count=off":             true,
		"/billing/pass?ui=embedded&count=off": true,
	}
	for target, want := range cases {
		if got := countingOff(httptest.NewRequest(http.MethodPost, target, nil)); got != want {
			t.Errorf("countingOff(%s) = %t, want %t", target, got, want)
		}
	}
}
