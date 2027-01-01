package main

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
)

// fakeLookup answers 0.0.0.0 for the blocked hosts, as Cloudflare's filtering
// resolvers do, and fails for "down.example".
func fakeLookup(blocked ...string) hostLookup {
	return func(_ context.Context, _, host string) ([]netip.Addr, error) {
		if host == "down.example" {
			return nil, errors.New("timeout")
		}
		for _, b := range blocked {
			if host == b {
				return []netip.Addr{netip.MustParseAddr("0.0.0.0")}, nil
			}
		}
		return []netip.Addr{netip.MustParseAddr("93.184.216.34")}, nil
	}
}

func fakeResolvers(t *testing.T) {
	family, security := familyLookup, securityLookup
	t.Cleanup(func() { familyLookup, securityLookup = family, security })
	familyLookup = fakeLookup("adult.example", "malware.example", "0.0.0.0")
	securityLookup = fakeLookup("malware.example")
}

func TestAdultSite(t *testing.T) {
	fakeResolvers(t)
	for _, c := range []struct {
		host                 string
		adult, familyBlocked bool
	}{
		{"adult.example", true, true},
		{"malware.example", false, true},
		{"shop.example", false, false},
		{"down.example", false, false},
		{"93.184.216.34", false, false},
	} {
		if got := adultSite(context.Background(), c.host); got != c.adult {
			t.Errorf("adultSite(%s) = %v, want %v", c.host, got, c.adult)
		}
		if got := familyBlocked(context.Background(), c.host); got != c.familyBlocked {
			t.Errorf("familyBlocked(%s) = %v, want %v", c.host, got, c.familyBlocked)
		}
	}
}

// The page shows a 403's text to the visitor as it is.
func TestReceiveURLRefusesAdultSite(t *testing.T) {
	fakeResolvers(t)
	r := httptest.NewRequest(http.MethodPost, "/url", strings.NewReader(`{"url":"https://adult.example/page","region":"us"}`))
	w := httptest.NewRecorder()
	receiveURL(w, r)
	if w.Code != http.StatusForbidden || strings.TrimSpace(w.Body.String()) != adultSiteMessage {
		t.Errorf("got %d %q, want 403 %q", w.Code, w.Body.String(), adultSiteMessage)
	}
}
