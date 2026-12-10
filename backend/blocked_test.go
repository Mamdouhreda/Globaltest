package main

import (
	"net/http"
	"net/http/httptest"
	"net/netip"
	"testing"
)

func TestIsBlocked(t *testing.T) {
	cases := map[string]bool{
		"193.200.229.92": true,
		"193.200.229.93": false,
		"203.0.113.7":    false,
		"2001:db8::1":    false,
	}
	for input, want := range cases {
		if got := isBlocked(netip.MustParseAddr(input)); got != want {
			t.Errorf("isBlocked(%s) = %v, want %v", input, got, want)
		}
	}
}

func TestAllowTestRefusesBlockedAddress(t *testing.T) {
	r := httptest.NewRequest(http.MethodPost, "/url", nil)
	r.RemoteAddr = "193.200.229.92"
	w := httptest.NewRecorder()

	if _, ok := allowTest(w, r, "token", "us", false); ok {
		t.Fatal("allowTest allowed a blocked address")
	}
	if w.Code != http.StatusForbidden {
		t.Errorf("status = %d, want %d", w.Code, http.StatusForbidden)
	}
}
