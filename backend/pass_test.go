package main

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v84"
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
	if start != now.Unix() || until != now.Add(48*time.Hour).Unix() {
		t.Errorf("first pass: got %d-%d, want 48 hours from now", start, until)
	}

	// Bought with 5 hours left: those 5 hours are kept.
	running := account{PassStart: now.Add(-43 * time.Hour).Unix(), PassUntil: now.Add(5 * time.Hour).Unix()}
	start, until = passWindow(running, now)
	if start != now.Unix() || until != now.Add(53*time.Hour).Unix() {
		t.Errorf("second pass: got %d-%d, want now to 53 hours from now", start, until)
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

func TestPassKeys(t *testing.T) {
	key, err := newPassKey()
	if err != nil {
		t.Fatal(err)
	}
	id, err := guestUserID(key)
	if err != nil {
		t.Fatal(err)
	}
	// Stored under a hash: the user ID must not work as, or contain, the key.
	if !strings.HasPrefix(id, guestIDPrefix) || strings.Contains(id, key) || strings.Contains(id, key[:16]) {
		t.Errorf("guest ID %q", id)
	}
	if again, _ := guestUserID(key); again != id {
		t.Error("the same key gave two IDs")
	}
	other, _ := newPassKey()
	if otherID, _ := guestUserID(other); otherID == id {
		t.Error("two keys share an ID")
	}
	for _, bad := range []string{"", "abc", strings.Repeat("g", 64), strings.ToUpper(key), key + "0"} {
		if _, err := guestUserID(bad); err == nil {
			t.Errorf("accepted pass key %q", bad)
		}
	}
}

// A pass key opens what a pass covers, and never what needs an account.
func TestPassKeyIsNotASignIn(t *testing.T) {
	key, _ := newPassKey()
	r := httptest.NewRequest(http.MethodGet, "/me", nil)
	r.Header.Set("Authorization", "Guest "+key)

	id, err := passHolder(r)
	if err != nil || !strings.HasPrefix(id, guestIDPrefix) {
		t.Errorf("passHolder = %q, %v", id, err)
	}
	w := httptest.NewRecorder()
	if requireUser(w, r) != "" || w.Code != http.StatusUnauthorized {
		t.Errorf("requireUser let a pass key in: %d", w.Code)
	}

	r.Header.Set("Authorization", "Guest nope")
	if _, err := passHolder(r); err == nil || errors.Is(err, errSignedOut) {
		t.Errorf("a malformed key should be an error, not signed out: %v", err)
	}
}

func TestPassCheckoutUI(t *testing.T) {
	embedded := &stripe.CheckoutSessionCreateParams{}
	setPassCheckoutUI(embedded, "https://x.test", true)
	if embedded.UIMode == nil || *embedded.UIMode != "embedded" || embedded.ReturnURL == nil || *embedded.ReturnURL != "https://x.test/?pass=welcome" {
		t.Errorf("embedded checkout has the wrong mode or return URL: %+v", embedded)
	}
	if embedded.SuccessURL != nil || embedded.CancelURL != nil {
		t.Error("embedded checkout can't have success or cancel URLs")
	}
	if b := embedded.BrandingSettings; b == nil || b.Icon != nil || b.Logo != nil || b.DisplayName != nil {
		t.Errorf("embedded checkout can't have an icon, logo or name: %+v", b)
	}

	hosted := &stripe.CheckoutSessionCreateParams{}
	setPassCheckoutUI(hosted, "https://x.test", false)
	if hosted.UIMode != nil || hosted.ReturnURL != nil || hosted.SuccessURL == nil || hosted.CancelURL == nil {
		t.Errorf("hosted checkout has the wrong URLs: %+v", hosted)
	}
}
