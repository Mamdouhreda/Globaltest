package main

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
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

func TestLooksLikeChallenge(t *testing.T) {
	cases := []struct {
		name string
		page pageText
		resp pageResponse
		want bool
	}{
		{"just a moment", pageText{"Just a moment...", ""}, pageResponse{Status: 403}, true},
		{"verifying, site's own title", pageText{"openiconlibrary.com", "openiconlibrary.com\nPerforming security verification\nThis website uses a security service to protect against malicious bots. This page is displayed while the website verifies you are not a bot.\nVerifying..."}, pageResponse{}, true},
		{"challenge header, blank page", pageText{"", ""}, pageResponse{Status: 403, CFMitigated: "challenge"}, true},
		{"hard block", pageText{"Attention Required! | Cloudflare", "Sorry, you have been blocked\nYou are unable to access iptvv.ca"}, pageResponse{Status: 403}, false},
		{"plain forbidden", pageText{"403 Forbidden", "Forbidden"}, pageResponse{Status: 403}, false},
		{"real page", pageText{"Shadow Line", "Welcome to Shadow Line"}, pageResponse{Status: 200}, false},
	}
	for _, c := range cases {
		if got := looksLikeChallenge(c.page, c.resp); got != c.want {
			t.Errorf("%s: looksLikeChallenge = %v, want %v", c.name, got, c.want)
		}
	}
}

func TestResponseBlocked(t *testing.T) {
	cases := []struct {
		name string
		resp pageResponse
		want bool
	}{
		{"cloudflare challenge", pageResponse{Status: 403, CFMitigated: "challenge"}, true},
		{"challenge header alone", pageResponse{Status: 200, CFMitigated: "challenge"}, true},
		{"forbidden", pageResponse{Status: 403}, true},
		{"rate limited", pageResponse{Status: 429}, true},
		{"country refused", pageResponse{Status: 451}, true},
		{"ok", pageResponse{Status: 200}, false},
		{"not found is the site's own page", pageResponse{Status: 404}, false},
		{"maintenance is the site's own page", pageResponse{Status: 503}, false},
		{"unknown", pageResponse{}, false},
	}
	for _, c := range cases {
		if got := responseBlocked(c.resp); got != c.want {
			t.Errorf("%s: responseBlocked = %v, want %v", c.name, got, c.want)
		}
	}
}

// screenshotPNG draws a 2560x1440 screenshot of one colour with a square of
// another in it, side pixels wide (0 for none).
func screenshotPNG(t *testing.T, bg, fg color.Color, side int) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 2560, 1440))
	for y := 0; y < 1440; y++ {
		for x := 0; x < 2560; x++ {
			c := bg
			if x >= 1000 && x < 1000+side && y >= 500 && y < 500+side {
				c = fg
			}
			img.Set(x, y, c)
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestLooksBlank(t *testing.T) {
	white := color.RGBA{255, 255, 255, 255}
	nearWhite := color.RGBA{254, 253, 255, 255}
	black := color.RGBA{0, 0, 0, 255}
	cases := []struct {
		name string
		png  []byte
		want bool
	}{
		{"all white", screenshotPNG(t, white, black, 0), true},
		{"all dark", screenshotPNG(t, black, white, 0), true},
		{"white with a faint speck", screenshotPNG(t, white, nearWhite, 400), true},
		{"tiny spinner", screenshotPNG(t, white, black, 60), true},
		{"small logo", screenshotPNG(t, white, black, 300), false},
		{"real content", screenshotPNG(t, white, black, 1200), false},
		{"not a png", []byte("nope"), false},
	}
	for _, c := range cases {
		if got := looksBlank(c.png); got != c.want {
			t.Errorf("%s: looksBlank = %v, want %v", c.name, got, c.want)
		}
	}
}

func TestBlockReason(t *testing.T) {
	cases := []struct {
		name string
		page pageText
		resp pageResponse
		want string
	}{
		{"cloudfront country rule", pageText{"ERROR: The request could not be satisfied", "403 ERROR\nThe request could not be satisfied.\nThe Amazon CloudFront distribution is configured to block access\nfrom your country."}, pageResponse{Status: 403}, blockReasonCountry},
		// san.smg.sg from the US on 2 Jan: doesn't say why.
		{"cloudfront, no reason", pageText{"ERROR: The request could not be satisfied", "403 ERROR\nThe request could not be satisfied.\nRequest blocked. We can't connect to the server for this app or website at this time. There might be too much traffic or a configuration error."}, pageResponse{Status: 403}, ""},
		{"cloudflare 1009", pageText{"Access denied | example.com used Cloudflare to restrict access", "Error 1009\nThe owner of this website (example.com) has banned the country or region your IP address is in (US) from accessing this website."}, pageResponse{Status: 403}, blockReasonCountry},
		{"451, empty page", pageText{"", ""}, pageResponse{Status: 451}, blockReasonCountry},
		{"cloudflare check", pageText{"Just a moment...", "Verify you are human by completing the action below."}, pageResponse{Status: 403}, blockReasonBot},
		{"challenge header, blank page", pageText{"", ""}, pageResponse{Status: 403, CFMitigated: "challenge"}, blockReasonBot},
		// Cloudflare shows this for country rules and bot rules alike.
		{"cloudflare hard block", pageText{"Attention Required! | Cloudflare", "Sorry, you have been blocked\nYou are unable to access iptvv.ca"}, pageResponse{Status: 403}, ""},
		{"plain forbidden", pageText{"403 Forbidden", "Forbidden"}, pageResponse{Status: 403}, ""},
	}
	for _, c := range cases {
		if got := blockReason(c.page, c.resp); got != c.want {
			t.Errorf("%s: blockReason = %q, want %q", c.name, got, c.want)
		}
	}
}
