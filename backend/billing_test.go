package main

import (
	"crypto/rand"
	"crypto/rsa"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

// A signed-out visitor tests from the free regions without an account, and
// from other regions too, where the one free try per address
// (freeTryCounter, which this local run without the table skips) is what
// limits them. Video stays Pro only.
func TestFreeVisitorsGetFreeRegionsWithoutVideo(t *testing.T) {
	t.Setenv("TURNSTILE_SECRET_KEY", "")
	t.Setenv("RATE_LIMIT_TABLE", "")
	t.Setenv("AWS_LAMBDA_RUNTIME_API", "")

	cases := []struct {
		region string
		video  bool
		want   int
	}{
		{"us", false, http.StatusOK},
		{"uk", false, http.StatusOK},
		{"india", false, http.StatusOK},
		{"japan", false, http.StatusOK},
		{"us", true, http.StatusForbidden},
		{"japan", true, http.StatusForbidden},
	}
	for _, c := range cases {
		r := httptest.NewRequest(http.MethodPost, "/url", nil)
		r.RemoteAddr = "203.0.113.7"
		w := httptest.NewRecorder()
		_, allowed := allowTest(w, r, "", c.region, c.video)
		got := w.Code
		if allowed {
			got = http.StatusOK
		}
		if got != c.want {
			t.Errorf("region=%s video=%v: status %d, want %d (%s)", c.region, c.video, got, c.want, w.Body)
		}
	}
}

func TestBrokenSignInIsRefusedNotTreatedAsFree(t *testing.T) {
	t.Setenv("CLERK_ISSUER", "https://example.clerk.accounts.dev")
	r := httptest.NewRequest(http.MethodPost, "/url", nil)
	r.RemoteAddr = "203.0.113.7"
	r.Header.Set("Authorization", "Basic abc")
	w := httptest.NewRecorder()
	if _, ok := allowTest(w, r, "", "us", false); ok || w.Code != http.StatusUnauthorized {
		t.Errorf("got %d, want 401", w.Code)
	}
}

func TestVerifyClerkToken(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	other, _ := rsa.GenerateKey(rand.Reader, 2048)
	const issuer = "https://example.clerk.accounts.dev"
	now := time.Now()
	parties := []string{"https://testglobally.com"}

	sign := func(k *rsa.PrivateKey, claims jwt.MapClaims) string {
		s, err := jwt.NewWithClaims(jwt.SigningMethodRS256, claims).SignedString(k)
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	valid := func() jwt.MapClaims {
		return jwt.MapClaims{"sub": "user_1", "iss": issuer, "azp": "https://testglobally.com", "exp": now.Add(time.Minute).Unix(), "nbf": now.Add(-time.Second).Unix()}
	}
	keyfunc := func(*jwt.Token) (any, error) { return &key.PublicKey, nil }

	if user, err := verifyClerkToken(sign(key, valid()), keyfunc, issuer, parties, now); err != nil || user != "user_1" {
		t.Fatalf("valid token: user %q, err %v", user, err)
	}

	expired := valid()
	expired["exp"] = now.Add(-time.Minute).Unix()
	otherSite := valid()
	otherSite["azp"] = "https://evil.example"
	otherIssuer := valid()
	otherIssuer["iss"] = "https://other.clerk.accounts.dev"

	for name, token := range map[string]string{
		"expired":      sign(key, expired),
		"other site":   sign(key, otherSite),
		"other issuer": sign(key, otherIssuer),
		"wrong key":    sign(other, valid()),
	} {
		if _, err := verifyClerkToken(token, keyfunc, issuer, parties, now); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

func TestSiteURLFollowsAllowedOrigin(t *testing.T) {
	t.Setenv("SITE_URL", "https://testglobally.com")
	t.Setenv("CLERK_AUTHORIZED_PARTIES", "https://testglobally.com, https://testglobally.example.workers.dev")

	for origin, want := range map[string]string{
		"https://testglobally.example.workers.dev": "https://testglobally.example.workers.dev",
		"https://evil.example":                     "https://testglobally.com",
		"":                                         "https://testglobally.com",
	} {
		r := httptest.NewRequest(http.MethodPost, "/billing/checkout", nil)
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		if got := siteURL(r); got != want {
			t.Errorf("origin %q: got %q, want %q", origin, got, want)
		}
	}
}
