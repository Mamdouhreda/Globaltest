package main

import "strings"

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
