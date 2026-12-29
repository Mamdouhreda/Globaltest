package main

// Some pages finish loading while still covered by their own "loading"
// screen: uat.technocratwatch.com from the US on 28 Dec gave its visitor a
// screenshot of a spinner. Give such a cover a while to go away before the
// screenshot. The same goes for a page that is only a logo while the app
// behind it downloads (metrade.magnum.co.in from the US and UK on 29 Dec).

import (
	"bytes"
	"context"
	"image"
	"image/png"
	"log"
	"sync"
	"time"

	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/chromedp"
)

const (
	// loaderWait is how long a loading screen gets to clear. After that the
	// page is taken as it is, since that's what a visitor there sees too.
	loaderWait = 10 * time.Second
	// logoWait is the same for a page that is only a logo so far, which can
	// have several megabytes of app still to download: 10 to 25s for metrade.
	logoWait = 30 * time.Second
	// logoQuiet ends that wait early: with no download under way for this
	// long, the logo is all there is.
	logoQuiet = 8 * time.Second
	// loaderSettle lets the page behind the cover finish fading in.
	loaderSettle = time.Second
	// videoNeeds is the time the scroll video and saving take, which waiting
	// for a loading screen must leave.
	videoNeeds = 35 * time.Second
	// saveNeeds is the same without a video.
	saveNeeds = 10 * time.Second
)

// loaderScript reports whether a loading screen covers the page: something
// laid over most of the window, with next to no text, that is named like a
// loader or holds an animation that never ends. An animated background
// doesn't count, as the page's own content is on top of it.
const loaderScript = `(() => {
	const named = /(^|[^a-z])(pre-?)?(loader|loading|spinner)/i;
	const w = innerWidth, h = innerHeight;
	const label = el => el.id + ' ' + (el.getAttribute('class') || '');
	const onTop = el => [[.5,.5],[.25,.35],[.75,.65]].every(([x, y]) => {
		const hit = document.elementFromPoint(w * x, h * y);
		return hit && (el === hit || el.contains(hit));
	});
	for (const el of document.querySelectorAll('body *')) {
		const style = getComputedStyle(el);
		if (style.position !== 'fixed' && style.position !== 'absolute') continue;
		if (style.visibility !== 'visible' || style.display === 'none' || +style.opacity < 0.1) continue;
		const r = el.getBoundingClientRect();
		const seenW = Math.min(r.right, w) - Math.max(r.left, 0);
		const seenH = Math.min(r.bottom, h) - Math.max(r.top, 0);
		if (seenW < w * 0.8 || seenH < h * 0.7) continue;
		if ((el.innerText || '').trim().length > 40 || !onTop(el)) continue;
		if (named.test(label(el)) || [...el.querySelectorAll('*')].some(c => named.test(label(c)))) return true;
		if (el.getAnimations({subtree: true}).some(a => a.effect && a.effect.getTiming().iterations === Infinity)) return true;
	}
	return false;
})()`

// frameScript reports whether another page, in a frame, fills the middle of
// the window. A frame from another site can't be looked into, so whether it's
// still loading is told from the picture: see middleEmpty.
const frameScript = `(() => {
	const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
	if (!el || el.tagName !== 'IFRAME') return false;
	const r = el.getBoundingClientRect();
	return r.width >= innerWidth * 0.7 && Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) >= innerHeight * 0.6;
})()`

// emptyShare is how much of the middle must be one colour to count as empty:
// a spinner's thin ring leaves more than this, a line of text less.
const emptyShare = 0.985

// middleEmpty reports whether the middle of a screenshot has nothing in it
// but, at most, a spinner. The edges may have a menu or a chat button.
func middleEmpty(screenshot []byte) bool {
	img, err := png.Decode(bytes.NewReader(screenshot))
	if err != nil {
		return false
	}
	b := img.Bounds()
	w, h := b.Dx(), b.Dy()
	return oneColourShare(img, image.Rect(b.Min.X+w/10, b.Min.Y+h/4, b.Max.X-w/10, b.Max.Y-h/10)) >= emptyShare
}

// logoShare is how much of a screenshot must be one colour for a page without
// text to count as only a logo. A login form leaves less than this.
const logoShare = 0.975

// fewWordsScript reports whether the page has next to no text of its own. An
// app that draws its text as a picture never has any, so the screenshot is
// what tells its logo from its pages.
const fewWordsScript = `(document.body?.innerText || '').trim().length <= 40`

// onlyLogo reports whether a screenshot shows something small on an otherwise
// empty page. One with nothing at all is left to the second try in retry.go.
func onlyLogo(screenshot []byte) bool {
	img, err := png.Decode(bytes.NewReader(screenshot))
	if err != nil {
		return false
	}
	share := oneColourShare(img, img.Bounds())
	return share >= logoShare && share < blankShare
}

// downloads keeps track of what a page is still fetching. Chrome doesn't say
// how far a script has come, only when each request starts and ends, so it has
// to listen from before the page opens.
type downloads struct {
	mu   sync.Mutex
	open map[network.RequestID]bool
	last time.Time
}

func watchDownloads(ctx context.Context) *downloads {
	d := &downloads{open: map[network.RequestID]bool{}, last: time.Now()}
	chromedp.ListenTarget(ctx, func(ev any) {
		d.mu.Lock()
		defer d.mu.Unlock()
		switch ev := ev.(type) {
		case *network.EventRequestWillBeSent:
			d.open[ev.RequestID] = true
		case *network.EventLoadingFinished:
			delete(d.open, ev.RequestID)
		case *network.EventLoadingFailed:
			delete(d.open, ev.RequestID)
		default:
			return
		}
		d.last = time.Now()
	})
	return d
}

// quietFor is how long nothing has been downloading.
func (d *downloads) quietFor() time.Duration {
	d.mu.Lock()
	defer d.mu.Unlock()
	if len(d.open) > 0 {
		return 0
	}
	return time.Since(d.last)
}

// cover is what hides a page that isn't ready yet.
type cover int

const (
	noCover cover = iota
	loadingScreen
	logoPage
)

// findCover looks for a cover on the page. One it can't read has none.
func findCover(ctx context.Context) cover {
	var loader, frame, fewWords bool
	if chromedp.Run(ctx,
		chromedp.Evaluate(loaderScript, &loader),
		chromedp.Evaluate(frameScript, &frame),
		chromedp.Evaluate(fewWordsScript, &fewWords),
	) != nil {
		return noCover
	}
	if loader {
		return loadingScreen
	}
	if !frame && !fewWords {
		return noCover
	}
	var shot []byte
	if chromedp.Run(ctx, chromedp.CaptureScreenshot(&shot)) != nil {
		return noCover
	}
	switch {
	case frame && middleEmpty(shot):
		return loadingScreen
	case !frame && onlyLogo(shot):
		return logoPage
	}
	return noCover
}

// waitForLoader waits for a loading screen (up to loaderWait) or a lone logo
// (up to logoWait) to clear, keeping reserve of the time left for what comes
// after. It only ever delays the screenshot: a page it can't read is taken as
// it is.
func waitForLoader(ctx context.Context, fetching *downloads, reserve time.Duration) {
	left := logoWait
	if deadline, ok := ctx.Deadline(); ok {
		left = min(left, time.Until(deadline)-reserve)
	}
	if left <= 0 {
		return
	}
	start := time.Now()
	waitCtx, cancel := context.WithTimeout(ctx, left)
	defer cancel()

	found := findCover(waitCtx)
	if found == noCover {
		return
	}
	log.Printf("page not ready (only a logo: %t), waiting up to %s", found == logoPage, left)
	for {
		if found == loadingScreen && time.Since(start) >= loaderWait {
			break
		}
		if found == logoPage && fetching.quietFor() >= logoQuiet {
			break
		}
		if chromedp.Run(waitCtx, chromedp.Sleep(500*time.Millisecond)) != nil {
			break
		}
		next := findCover(waitCtx)
		if waitCtx.Err() != nil {
			break
		}
		if next == noCover {
			log.Printf("page ready after %s", time.Since(start).Round(100*time.Millisecond))
			settle := loaderSettle
			if found == logoPage {
				// An app's first page is still drawing itself.
				settle = screenshotSettle
			}
			_ = chromedp.Run(ctx, chromedp.Sleep(settle))
			return
		}
		found = next
	}
	log.Printf("still not ready after %s, capturing the page as it is", time.Since(start).Round(100*time.Millisecond))
}
