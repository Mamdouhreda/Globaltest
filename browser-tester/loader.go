package main

// Some pages finish loading while still covered by their own "loading"
// screen: uat.technocratwatch.com from the US on 28 Dec gave its visitor a
// screenshot of a spinner. Give such a cover a while to go away before the
// screenshot.

import (
	"bytes"
	"context"
	"image"
	"image/png"
	"log"
	"time"

	"github.com/chromedp/chromedp"
)

const (
	// loaderWait is how long a loading screen gets to clear. After that the
	// page is taken as it is, since that's what a visitor there sees too.
	loaderWait = 10 * time.Second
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

// waitForLoader waits up to loaderWait for a loading screen to clear, keeping
// reserve of the time left for what comes after. It only ever delays the
// screenshot: a page it can't read is taken as it is.
func waitForLoader(ctx context.Context, reserve time.Duration) {
	wait := loaderWait
	if deadline, ok := ctx.Deadline(); ok {
		wait = min(wait, time.Until(deadline)-reserve)
	}
	if wait <= 0 {
		return
	}
	waitCtx, cancel := context.WithTimeout(ctx, wait)
	defer cancel()

	covered := func() bool {
		var loader, frame bool
		if chromedp.Run(waitCtx, chromedp.Evaluate(loaderScript, &loader), chromedp.Evaluate(frameScript, &frame)) != nil {
			return false
		}
		if loader || !frame {
			return loader
		}
		var shot []byte
		return chromedp.Run(waitCtx, chromedp.CaptureScreenshot(&shot)) == nil && middleEmpty(shot)
	}
	if !covered() {
		return
	}
	log.Printf("loading screen on the page, waiting up to %s for it to clear", wait)
	for chromedp.Run(waitCtx, chromedp.Sleep(500*time.Millisecond)) == nil {
		if waitCtx.Err() == nil && !covered() && waitCtx.Err() == nil {
			log.Print("loading screen cleared")
			_ = chromedp.Run(ctx, chromedp.Sleep(loaderSettle))
			return
		}
	}
	log.Print("loading screen still there, capturing the page as it is")
}
