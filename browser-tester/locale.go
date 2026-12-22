package main

import (
	"context"
	"strings"

	"github.com/chromedp/cdproto/browser"
	"github.com/chromedp/cdproto/emulation"
	"github.com/chromedp/chromedp"
)

// countryLocale is how a typical visitor's browser in a country is set up:
// the language it asks sites for and the clock it keeps. Sites that pick a
// language from the browser rather than the visitor's address, and pages
// that show local times, then match what a real visitor there sees.
type countryLocale struct {
	// locale is the browser's own language, as navigator.language reports it.
	locale string
	// languages is navigator.languages, most preferred first. Chrome turns it
	// into the Accept-Language header, adding the q= weights itself (given
	// them here, it would leak them into navigator.languages).
	languages string
	timezone  string
}

// countryLocales is keyed by the testing region's name, which the backend
// passes as COUNTRY. Each time zone is the city the region's browser runs in.
var countryLocales = map[string]countryLocale{
	"us":          {"en-US", "en-US,en", "America/New_York"},
	"uk":          {"en-GB", "en-GB,en", "Europe/London"},
	"germany":     {"de-DE", "de-DE,de,en", "Europe/Berlin"},
	"australia":   {"en-AU", "en-AU,en", "Australia/Sydney"},
	"ireland":     {"en-IE", "en-IE,en", "Europe/Dublin"},
	"india":       {"en-IN", "en-IN,en,hi", "Asia/Kolkata"},
	"brazil":      {"pt-BR", "pt-BR,pt,en", "America/Sao_Paulo"},
	"canada":      {"en-CA", "en-CA,en,fr-CA", "America/Toronto"},
	"france":      {"fr-FR", "fr-FR,fr,en", "Europe/Paris"},
	"sweden":      {"sv-SE", "sv-SE,sv,en", "Europe/Stockholm"},
	"japan":       {"ja-JP", "ja-JP,ja,en", "Asia/Tokyo"},
	"southkorea":  {"ko-KR", "ko-KR,ko,en", "Asia/Seoul"},
	"singapore":   {"en-SG", "en-SG,en,zh-SG", "Asia/Singapore"},
	"switzerland": {"de-CH", "de-CH,de,fr-CH,en", "Europe/Zurich"},
	"italy":       {"it-IT", "it-IT,it,en", "Europe/Rome"},
	"spain":       {"es-ES", "es-ES,es,en", "Europe/Madrid"},
	"southafrica": {"en-ZA", "en-ZA,en,af", "Africa/Johannesburg"},
	"hongkong":    {"zh-HK", "zh-HK,zh,en", "Asia/Hong_Kong"},
	"taiwan":      {"zh-TW", "zh-TW,zh,en", "Asia/Taipei"},
	"indonesia":   {"id-ID", "id-ID,id,en", "Asia/Jakarta"},
	"malaysia":    {"ms-MY", "ms-MY,ms,en", "Asia/Kuala_Lumpur"},
	"thailand":    {"th-TH", "th-TH,th,en", "Asia/Bangkok"},
	"newzealand":  {"en-NZ", "en-NZ,en", "Pacific/Auckland"},
	"mexico":      {"es-MX", "es-MX,es,en", "America/Mexico_City"},
	"chile":       {"es-CL", "es-CL,es,en", "America/Santiago"},
}

// emulateCountry sets the page's language and time zone to the country's.
// An unknown or missing country (a local run, or a backend from before
// COUNTRY existed) leaves Chrome's defaults. The user agent itself is kept
// as Chrome reports it; only the language it sends changes.
func emulateCountry(country string) chromedp.Action {
	l, ok := countryLocales[country]
	if !ok {
		return chromedp.ActionFunc(func(context.Context) error { return nil })
	}
	return chromedp.ActionFunc(func(ctx context.Context) error {
		_, _, _, userAgent, _, err := browser.GetVersion().Do(ctx)
		if err != nil {
			return err
		}
		if err := emulation.SetUserAgentOverride(userAgent).WithAcceptLanguage(l.languages).Do(ctx); err != nil {
			return err
		}
		if err := emulation.SetLocaleOverride().WithLocale(strings.ReplaceAll(l.locale, "-", "_")).Do(ctx); err != nil {
			return err
		}
		return emulation.SetTimezoneOverride(l.timezone).Do(ctx)
	})
}
