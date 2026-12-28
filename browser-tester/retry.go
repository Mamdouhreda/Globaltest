package main

// One automatic second try for a page that came up empty. Some loads get
// stuck for no reason of the site's (example.com from the US on 23 Dec), and
// the same page opens at once in a fresh browser.

import (
	"context"
	"errors"
	"log"
	"time"
)

const (
	// firstAnswerWait is how long a site gets to send anything at all on the
	// first try. The second try gives it the full loadWait, so a site that is
	// only slow to answer still gets its time.
	firstAnswerWait = 12 * time.Second
	// retryNeeds is the time a second try can take without a video: starting
	// the browser, loadWait, and the wait for a body. With less than this
	// left of captureBudget, the first try's outcome stands. A loading screen
	// (loader.go) only gets what's left over.
	retryNeeds = 35 * time.Second
)

// errNotLoaded is a page that showed nothing in the time it was given.
var errNotLoaded = errors.New(notLoadedError)

// captureFunc makes one try at a site. If answerWait isn't zero, it gives up
// with errNotLoaded when the site has sent nothing by then.
type captureFunc func(ctx context.Context, answerWait time.Duration) (captureResult, error)

// cameUpEmpty reports whether a try has nothing to show the visitor. A
// firewall's page is an answer, and so is a network error such as a name that
// doesn't exist: trying again wouldn't change those.
func cameUpEmpty(c captureResult, err error) bool {
	if err != nil {
		return errors.Is(err, errNotLoaded)
	}
	return !c.blocked && looksBlank(c.png)
}

// captureWithRetry tries once more, in a new browser, when the first try came
// up empty and there is time left for another.
func captureWithRetry(ctx context.Context, capture captureFunc) (captureResult, error) {
	first, firstErr := capture(ctx, firstAnswerWait)
	if !cameUpEmpty(first, firstErr) {
		return first, firstErr
	}
	if deadline, ok := ctx.Deadline(); ctx.Err() != nil || (ok && time.Until(deadline) < retryNeeds) {
		log.Print("page came up empty, no time left to try again")
		return first, firstErr
	}
	log.Printf("page came up empty (%v), trying again in a new browser", firstErr)
	second, secondErr := capture(ctx, 0)
	if secondErr != nil && ctx.Err() != nil {
		// Out of time, which says less than what the first try saw.
		return first, firstErr
	}
	log.Printf("second try came up empty: %v", cameUpEmpty(second, secondErr))
	return second, secondErr
}
