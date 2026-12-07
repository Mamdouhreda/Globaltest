package main

import (
	"strings"
	"testing"
)

func TestLooksBlocked(t *testing.T) {
	cases := []struct {
		name string
		page pageText
		want bool
	}{
		{"cloudflare block", pageText{"Attention Required! | Cloudflare", "Sorry, you have been blocked\nYou are unable to access barosvision.com\nWhy have I been blocked?"}, true},
		{"cloudflare block, own title", pageText{"barosvision.com", "Sorry, you have been blocked You are unable to access barosvision.com"}, true},
		{"cloudflare challenge", pageText{"Just a moment...", "Verify you are human by completing the action below."}, true},
		{"akamai", pageText{"Access Denied", "You don't have permission to access \"http://example.com/\" on this server. Reference #18.1"}, true},
		{"cloudfront", pageText{"ERROR: The request could not be satisfied", "403 ERROR The request could not be satisfied. Request blocked."}, true},
		{"imperva", pageText{"", "Request unsuccessful. Incapsula incident ID: 1234"}, true},
		{"real shop", pageText{"Custom T-Shirts | Picon", "Accueil Catalogue Contact High Quality Custom T-Shirts Since 2006"}, false},
		{"real page about blocking", pageText{"How to unblock a site", "Access denied errors happen when " + strings.Repeat("a firewall says request blocked. ", 80)}, false},
		{"empty page", pageText{"", ""}, false},
	}
	for _, c := range cases {
		if got := looksBlocked(c.page); got != c.want {
			t.Errorf("%s: looksBlocked = %v, want %v", c.name, got, c.want)
		}
	}
}
