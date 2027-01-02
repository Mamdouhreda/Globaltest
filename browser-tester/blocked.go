package main

import (
	"bytes"
	"image"
	"image/png"
	"strings"
)

// pageTextScript returns the page's title and the start of its visible text,
// for looksBlocked. Block pages are short, so the first few thousand
// characters are enough.
const pageTextScript = `(() => ({
	title: document.title || '',
	text: (document.body && document.body.innerText || '').slice(0, 4000),
}))()`

type pageText struct {
	Title string `json:"title"`
	Text  string `json:"text"`
}

// blockedTitles are page titles that firewalls and bot checks use. A title is
// matched on its own, since a real page is rarely titled like this.
var blockedTitles = []string{
	"attention required! | cloudflare",
	"just a moment...",
	"access denied",
	"403 forbidden",
	"forbidden",
	"request rejected",
	"error: the request could not be satisfied",
	"pardon our interruption",
	"sucuri website firewall - access denied",
	"blocked",
}

// blockedPhrases are wording from firewall and bot-check pages. They are
// only matched on a short page, so a long article that mentions one isn't
// mistaken for a block.
var blockedPhrases = []string{
	"sorry, you have been blocked",
	"you are unable to access",
	"you don't have permission to access",
	"you do not have permission to access",
	"the requested url was rejected",
	"request unsuccessful. incapsula incident id",
	"incapsula incident id",
	"the request could not be satisfied",
	"request blocked",
	"access to this page has been denied",
	"verify you are human",
	"checking your browser before accessing",
	"checking if the site connection is secure",
	"enable javascript and cookies to continue",
	"cloudflare ray id",
	"blocked by website firewall",
	"why have i been blocked",
	"pardon our interruption",
}

// blockedPageMaxText is the most visible text a page can have and still be
// read as a block page. Block pages say a few sentences; real pages say more.
const blockedPageMaxText = 1500

// looksBlocked reports whether the page is a firewall or bot-check page rather
// than the site itself. Tests run from cloud servers, which many firewalls
// refuse whatever country they're in, so the visitor needs telling it was the
// firewall and not their site's visitors in that country.
func looksBlocked(page pageText) bool {
	title := strings.ToLower(strings.TrimSpace(page.Title))
	for _, blocked := range blockedTitles {
		if title == blocked {
			return true
		}
	}
	text := strings.ToLower(strings.TrimSpace(page.Text))
	if len(text) > blockedPageMaxText {
		return false
	}
	for _, phrase := range blockedPhrases {
		if strings.Contains(text, phrase) || strings.Contains(title, phrase) {
			return true
		}
	}
	return false
}

// challengePhrases are wording from bot checks that clear on their own in a
// real browser after a few seconds, unlike a flat block page.
var challengePhrases = []string{
	"performing security verification",
	"checking your browser before accessing",
	"checking if the site connection is secure",
	"verifying you are human",
	"verify you are human by completing the action below",
	"this page is displayed while the website verifies you are not a bot",
}

// looksLikeChallenge reports whether the page is a bot check that may still
// let the browser through, such as Cloudflare's "Just a moment..." page.
// A hard block ("Sorry, you have been blocked") is not one: waiting won't
// change it. openiconlibrary.com on 20 Dec passed the check in one country
// after 5s and was captured mid-check in the other.
func looksLikeChallenge(page pageText, r pageResponse) bool {
	title := strings.ToLower(strings.TrimSpace(page.Title))
	text := strings.ToLower(strings.TrimSpace(page.Text))
	if strings.Contains(text, "sorry, you have been blocked") || strings.Contains(text, "you are unable to access") {
		return false
	}
	if title == "just a moment..." || strings.EqualFold(r.CFMitigated, "challenge") {
		return true
	}
	if len(text) > blockedPageMaxText {
		return false
	}
	for _, phrase := range challengePhrases {
		if strings.Contains(text, phrase) {
			return true
		}
	}
	return false
}

// pageResponse is what the server sent for the page itself (the main frame's
// last document response, after any redirects).
type pageResponse struct {
	Status int64
	// CFMitigated is Cloudflare's cf-mitigated header, "challenge" when it
	// answered with its bot check instead of the site.
	CFMitigated string
}

// responseBlocked reports whether the server refused the page outright. It
// catches bot checks whose text isn't on screen yet when the screenshot is
// taken: Cloudflare's challenge can still be blank then, so looksBlocked has
// nothing to read. A 403, 429 or 451 is a refusal however the page looks: 451
// (unavailable for legal reasons) is what some hosts answer countries they
// block, with an empty page (natxo.cat from Japan on 30 Dec).
func responseBlocked(r pageResponse) bool {
	return strings.EqualFold(r.CFMitigated, "challenge") || r.Status == 403 || r.Status == 429 || r.Status == 451
}

// Why a page was blocked, when it can be told. Anything else is left empty: a
// plain "Request blocked" may be a country rule or a rule against automated
// browsers, and the visitor is told it could be either.
const (
	// The site turns away visitors from the country the test ran in.
	blockReasonCountry = "country"
	// The site checks for automated browsers, whatever country they're in.
	blockReasonBot = "bot"
)

// countryBlockPhrases are wording from pages that refuse a whole country:
// CloudFront's geographic restriction, Cloudflare's error 1009, and sites'
// own notices.
var countryBlockPhrases = []string{
	"configured to block access from your country",
	"has banned the country or region your ip address is in",
	"has banned your access based on your country",
	"not available in your country",
	"not available in your region",
	"not available in your location",
	"unavailable in your country",
	"unavailable in your region",
}

// botBlockPhrases are wording from pages that are only about telling people
// from automated browsers.
var botBlockPhrases = []string{
	"verify you are human",
	"verifying you are human",
	"verifies you are not a bot",
	"checking your browser before accessing",
	"pardon our interruption",
	"unusual traffic from your computer network",
}

// blockReason says why a blocked page was blocked. It is only asked about a
// page already known to be blocked, so an article that mentions one of these
// phrases is never read as a block because of it.
func blockReason(page pageText, r pageResponse) string {
	title := strings.ToLower(page.Title)
	// A sentence can break over two lines, so compare with single spaces.
	text := strings.Join(strings.Fields(strings.ToLower(page.Text)), " ")
	if r.Status == 451 {
		return blockReasonCountry
	}
	for _, phrase := range countryBlockPhrases {
		if strings.Contains(text, phrase) || strings.Contains(title, phrase) {
			return blockReasonCountry
		}
	}
	if looksLikeChallenge(page, r) {
		return blockReasonBot
	}
	for _, phrase := range botBlockPhrases {
		if strings.Contains(text, phrase) || strings.Contains(title, phrase) {
			return blockReasonBot
		}
	}
	return ""
}

// blankShare is how much of a screenshot must be one colour for the page to
// count as blank. Even a lone small logo covers more than the rest, so only a
// page with nothing drawn (or just a tiny spinner) gets past it.
const blankShare = 0.998

// looksBlank reports whether a PNG screenshot is (almost) all one colour.
// Every 4th pixel each way is enough to tell, and keeps a 2560x1440 image
// quick to check. An image that can't be read isn't called blank.
func looksBlank(screenshot []byte) bool {
	img, err := png.Decode(bytes.NewReader(screenshot))
	if err != nil {
		return false
	}
	return oneColourShare(img, img.Bounds()) >= blankShare
}

// oneColourShare is how much of b, a part of img, is its commonest colour.
func oneColourShare(img image.Image, b image.Rectangle) float64 {
	counts := map[[3]uint8]int{}
	total := 0
	for y := b.Min.Y; y < b.Max.Y; y += 4 {
		for x := b.Min.X; x < b.Max.X; x += 4 {
			r, g, bl, _ := img.At(x, y).RGBA()
			// Ignore the lowest bits, so JPEG-like noise and anti-aliasing in
			// a flat background still count as the same colour.
			counts[[3]uint8{uint8(r>>8) &^ 3, uint8(g>>8) &^ 3, uint8(bl>>8) &^ 3}]++
			total++
		}
	}
	if total == 0 {
		return 0
	}
	most := 0
	for _, n := range counts {
		most = max(most, n)
	}
	return float64(most) / float64(total)
}
