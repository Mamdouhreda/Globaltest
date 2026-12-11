package main

import (
	"context"
	"fmt"
	"time"

	"github.com/chromedp/cdproto/cdp"
	"github.com/chromedp/cdproto/page"
	"github.com/chromedp/cdproto/runtime"
	"github.com/chromedp/chromedp"
)

// A cookie banner covers part of the page in many countries' screenshots.
// The visitor sees the page as it first appears, banner and all, and also
// the page behind it: the browser accepts the banner and takes a second
// screenshot. That difference is part of the answer, since visitors in
// Europe often see a banner that visitors in the US don't.

// consentSettle is how long the page gets to take the banner away after its
// accept button is clicked.
const consentSettle = 1500 * time.Millisecond

// acceptConsentScript is a function that clicks a cookie banner's accept
// button and returns true if it found one. It knows the common consent tools
// by their own button ids, and otherwise looks for a visible button labelled
// as accepting, inside a banner (fixed, sticky or a dialog) that talks about
// cookies or consent, so that it never presses an ordinary "Accept" on the
// page itself. Called with inFrame set, it runs inside an embedded frame,
// where consent tools such as Sourcepoint draw their banner: the frame is
// then the banner, if its text talks about cookies or consent.
const acceptConsentScript = `(inFrame) => {
	const visible = el => {
		const r = el.getBoundingClientRect();
		const s = getComputedStyle(el);
		return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0';
	};
	const press = el => { el.click(); return true; };

	// The consent tools most sites use, by the id or class of their accept button.
	const known = [
		'#onetrust-accept-btn-handler',
		'#accept-recommended-btn-handler',
		'#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
		'#CybotCookiebotDialogBodyButtonAccept',
		'#didomi-notice-agree-button',
		'#hs-eu-confirmation-button',
		'#truste-consent-button',
		'.qc-cmp2-summary-buttons button[mode="primary"]',
		'.cky-btn-accept',
		'.cmplz-accept',
		'.osano-cm-accept-all',
		'.iubenda-cs-accept-btn',
		'.cm-btn-accept-all',
		'.cc-allow',
		'.cc-accept-all',
		'[data-tid="banner-accept"]',
		'[data-testid="uc-accept-all-button"]',
		'[data-cookiefirst-action="accept"]',
		'#axeptio_btn_acceptAll',
		'.fc-cta-consent',
		'#L2AGLb',
	];
	for (const selector of known) {
		const el = document.querySelector(selector);
		if (el && visible(el)) return press(el);
	}

	// Usercentrics draws its banner inside a shadow root.
	const uc = document.querySelector('#usercentrics-root');
	const ucButton = uc && uc.shadowRoot && uc.shadowRoot.querySelector('[data-testid="uc-accept-all-button"]');
	if (ucButton) return press(ucButton);

	// A label that is one of these, or starts with one of the first group
	// followed by more words ("Accept additional cookies", "Einwilligen und
	// weiter"), accepts, unless it also rejects or opens settings.
	const acceptStart = /^(accept|allow|agree|i agree|i accept|consent|yes,? i agree|einwilligen|akzeptieren|alle akzeptieren|zustimmen|alle zulassen|einverstanden|tout accepter|accepter|j'accepte|aceptar|aceptar todo|aceitar|aceitar todos|accetta|accetta tutti|accetto|alles accepteren|accepteren|acceptera|godkänn|terima|setuju)( |$)/i;
	const acceptExact = /^(got it|ok|okay|ok, got it|同意する|すべて同意|同意して閉じる|모두 동의|동의|동의합니다|接受|全部接受|同意|接受全部|ยอมรับ|ยอมรับทั้งหมด)$/i;
	const notAccept = /reject|decline|refuse|deny|only|necessary|essential|settings|manage|choose|customi[sz]e|preferences|ablehnen|nur|notwendig|einstellungen|refuser|paramètres|rechazar|configurar|rejeitar|rifiuta|weiger|neka|거부|拒否|拒绝/i;
	const about = /cookie|consent|gdpr|privacy|datenschutz|einwilligung|privacidad|confidentialité|privacidade|riservatezza|integritet|クッキー|쿠키/i;
	const inBanner = el => {
		if (inFrame) return about.test(document.body ? document.body.innerText : '');
		for (let node = el; node && node !== document.body; node = node.parentElement) {
			const s = getComputedStyle(node);
			const overlay = s.position === 'fixed' || s.position === 'sticky' ||
				node.getAttribute('role') === 'dialog' || node.getAttribute('aria-modal') === 'true';
			if (overlay) return about.test(node.innerText || '');
		}
		return false;
	};
	for (const el of document.querySelectorAll('button, a[role="button"], [role="button"], input[type="button"], input[type="submit"]')) {
		const label = (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
		const accepts = label.length <= 40 && (acceptExact.test(label) || (acceptStart.test(label) && !notAccept.test(label)));
		if (accepts && visible(el) && inBanner(el)) return press(el);
	}
	return false;
}`

// maxConsentFrames is how many embedded frames are searched for a banner,
// so a page full of ad frames can't hold up the test.
const maxConsentFrames = 20

// acceptCookieBanner presses the page's cookie banner accept button, if it
// has one, and reports whether it did. It looks in the page first, then in
// its embedded frames, which Chrome keeps in the same process here (chromedp
// turns site-per-process off), so each can be reached through an isolated
// world of its own. Any failure counts as no banner: it never fails the test.
func acceptCookieBanner(ctx context.Context) bool {
	accepted := clickConsent(ctx, 0)
	if !accepted {
		var tree *page.FrameTree
		if err := chromedp.Run(ctx, chromedp.ActionFunc(func(ctx context.Context) error {
			var err error
			tree, err = page.GetFrameTree().Do(ctx)
			return err
		})); err == nil {
			frames := childFrames(tree, nil)
			if len(frames) > maxConsentFrames {
				frames = frames[:maxConsentFrames]
			}
			for _, frame := range frames {
				var contextID runtime.ExecutionContextID
				if err := chromedp.Run(ctx, chromedp.ActionFunc(func(ctx context.Context) error {
					var err error
					contextID, err = page.CreateIsolatedWorld(frame).WithWorldName("consent").Do(ctx)
					return err
				})); err != nil {
					continue
				}
				if clickConsent(ctx, contextID) {
					accepted = true
					break
				}
			}
		}
	}
	if accepted {
		_ = chromedp.Run(ctx, chromedp.Sleep(consentSettle))
	}
	return accepted
}

// clickConsent runs acceptConsentScript in the page (contextID 0) or in the
// frame of the given execution context.
func clickConsent(ctx context.Context, contextID runtime.ExecutionContextID) bool {
	inFrame := contextID != 0
	expression := fmt.Sprintf("(%s)(%t)", acceptConsentScript, inFrame)
	var accepted bool
	err := chromedp.Run(ctx, chromedp.Evaluate(expression, &accepted, func(p *runtime.EvaluateParams) *runtime.EvaluateParams {
		if inFrame {
			return p.WithContextID(contextID)
		}
		return p
	}))
	return err == nil && accepted
}

// childFrames lists the ids of every frame below the top one.
func childFrames(tree *page.FrameTree, ids []cdp.FrameID) []cdp.FrameID {
	for _, child := range tree.ChildFrames {
		ids = append(ids, child.Frame.ID)
		ids = childFrames(child, ids)
	}
	return ids
}
