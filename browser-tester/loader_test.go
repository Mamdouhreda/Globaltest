package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"

	"github.com/chromedp/chromedp"
)

const (
	pageBody    = `<h1>Shop</h1><p>Plenty of words about the things for sale here, and their prices.</p>`
	spinnerCSS  = `<style>@keyframes s{to{transform:rotate(360deg)}}.cover{position:fixed;inset:0;background:#ccc}.dot{width:40px;height:40px;border:2px solid;animation:s 1s linear infinite}</style>`
	clearsAfter = `<script>setTimeout(()=>document.querySelector('.cover').remove(),1500)</script>`
)

// chromeForTest returns a browser tab, or skips where there is no Chrome.
func chromeForTest(t *testing.T) context.Context {
	t.Helper()
	found := false
	for _, name := range []string{"chromium", "chromium-browser", "google-chrome", "headless-shell"} {
		if _, err := exec.LookPath(name); err == nil {
			found = true
		}
	}
	if _, err := os.Stat("/Applications/Google Chrome.app"); err == nil {
		found = true
	}
	if !found {
		t.Skip("no Chrome here")
	}
	alloc, cancelAlloc := chromedp.NewExecAllocator(context.Background(), append(chromedp.DefaultExecAllocatorOptions[:], chromedp.NoSandbox)...)
	t.Cleanup(cancelAlloc)
	ctx, cancel := chromedp.NewContext(alloc)
	t.Cleanup(cancel)
	if err := chromedp.Run(ctx, chromedp.EmulateViewport(1280, 720)); err != nil {
		t.Fatal(err)
	}
	return ctx
}

func openPage(t *testing.T, ctx context.Context, html string) {
	t.Helper()
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		w.Write([]byte("<!doctype html>" + html))
	}))
	t.Cleanup(server.Close)
	if err := chromedp.Run(ctx, chromedp.Navigate(server.URL)); err != nil {
		t.Fatal(err)
	}
}

func TestLoaderScript(t *testing.T) {
	ctx := chromeForTest(t)
	cases := []struct {
		name, html string
		want       bool
	}{
		{"plain page", pageBody, false},
		{"named loader", spinnerCSS + pageBody + `<div id="preloader" class="cover"></div>`, true},
		{"unnamed spinner", spinnerCSS + pageBody + `<div class="cover"><div class="dot"></div></div>`, true},
		{"hidden loader", spinnerCSS + pageBody + `<div id="loader" class="cover" style="display:none"></div>`, false},
		{"faded loader", spinnerCSS + pageBody + `<div id="loader" class="cover" style="opacity:0"></div>`, false},
		{"small spinner in the page", spinnerCSS + pageBody + `<div class="dot spinner"></div>`, false},
		{"animated background", spinnerCSS + `<div class="cover" style="z-index:-1"><div class="dot"></div></div><main style="height:720px">` + pageBody + `</main>`, false},
		{"pop-up with text", spinnerCSS + pageBody + `<div class="cover loading">Sign up to our newsletter for news and offers every week.</div>`, false},
	}
	for _, c := range cases {
		openPage(t, ctx, c.html)
		var got bool
		if err := chromedp.Run(ctx, chromedp.Evaluate(loaderScript, &got)); err != nil {
			t.Fatalf("%s: %v", c.name, err)
		}
		if got != c.want {
			t.Errorf("%s: covered = %t, want %t", c.name, got, c.want)
		}
	}
}

func TestWaitForLoader(t *testing.T) {
	ctx := chromeForTest(t)
	cover := spinnerCSS + pageBody + `<div class="cover"><div class="dot"></div></div>`

	openPage(t, ctx, cover+clearsAfter)
	waitForLoader(ctx, watchDownloads(ctx), 0)
	var covered bool
	if err := chromedp.Run(ctx, chromedp.Evaluate(loaderScript, &covered)); err != nil || covered {
		t.Errorf("after waiting: covered = %t, err %v", covered, err)
	}

	// One that never clears gives up when its time is over, and leaves the
	// tab usable for the screenshot.
	openPage(t, ctx, cover)
	short, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	start := time.Now()
	waitForLoader(short, watchDownloads(ctx), 4*time.Second)
	if took := time.Since(start); took > 3500*time.Millisecond {
		t.Errorf("waited %s, want about 2s", took)
	}
	var shot []byte
	if err := chromedp.Run(short, chromedp.CaptureScreenshot(&shot)); err != nil || len(shot) == 0 {
		t.Errorf("no screenshot after giving up: %v", err)
	}
}

// A frame from another site is judged by the picture.
func TestWaitForLoaderInFrame(t *testing.T) {
	ctx := chromeForTest(t)
	inner := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		w.Write([]byte("<!doctype html>" + spinnerCSS + `<body style="font-size:40px">` + strings.Repeat(pageBody, 5) +
			`<div class="cover"><div class="dot" style="position:absolute;top:50%;left:50%"></div></div><script>setTimeout(()=>document.querySelector('.cover').remove(),2500)</script>`))
	}))
	defer inner.Close()
	openPage(t, ctx, `<body style="margin:0"><nav style="height:60px">Menu</nav><iframe src="`+inner.URL+`" style="width:100%;height:660px;border:0"></iframe>`)

	var shot []byte
	if err := chromedp.Run(ctx, chromedp.Sleep(500*time.Millisecond), chromedp.CaptureScreenshot(&shot)); err != nil || !middleEmpty(shot) {
		t.Fatalf("a spinner in a frame should look empty, err %v", err)
	}
	waitForLoader(ctx, watchDownloads(ctx), 0)
	if err := chromedp.Run(ctx, chromedp.CaptureScreenshot(&shot)); err != nil || middleEmpty(shot) {
		t.Errorf("still empty after waiting, err %v", err)
	}
}

const logoHTML = `<body style="margin:0;height:720px;display:flex;align-items:center;justify-content:center"><div id="logo" style="width:120px;height:60px;background:#14508c"></div>`

func TestOnlyLogo(t *testing.T) {
	ctx := chromeForTest(t)
	cases := []struct {
		name, html string
		want       cover
	}{
		{"logo", logoHTML, logoPage},
		{"nothing at all", `<body>`, noCover},
		{"page with text", `<h1>Shop</h1><p>` + strings.Repeat("Words about it. ", 5) + `</p>`, noCover},
		{"picture filling the page", `<body style="margin:0"><div style="height:400px;background:#14508c"></div>`, noCover},
		{"form drawn without text", logoHTML + `<div style="width:380px;height:240px;background:#2070d0"></div>`, noCover},
	}
	for _, c := range cases {
		openPage(t, ctx, c.html)
		if got := findCover(ctx); got != c.want {
			t.Errorf("%s: cover = %d, want %d", c.name, got, c.want)
		}
	}
}

// An app that downloads for a while behind its logo is waited for, past the
// time a loading screen gets.
func TestWaitForLogo(t *testing.T) {
	t.Parallel()
	ctx := chromeForTest(t)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/app.js" {
			w.Header().Set("Content-Type", "text/html")
			w.Write([]byte("<!doctype html>" + logoHTML + `<script>onload=()=>{const s=document.createElement('script');s.src='/app.js';document.body.append(s)}</script>`))
			return
		}
		w.Header().Set("Content-Type", "text/javascript")
		for range 12 {
			w.Write([]byte("//" + strings.Repeat("x", 20000) + "\n"))
			w.(http.Flusher).Flush()
			time.Sleep(time.Second)
		}
		w.Write([]byte(`document.body.innerHTML = '` + strings.Repeat(pageBody, 3) + `'`))
	}))
	defer server.Close()
	fetching := watchDownloads(ctx)
	if err := chromedp.Run(ctx, chromedp.Navigate(server.URL)); err != nil {
		t.Fatal(err)
	}
	waitForLoader(ctx, fetching, 0)
	if got := findCover(ctx); got != noCover {
		t.Errorf("cover after waiting = %d, want none", got)
	}
	var words bool
	if err := chromedp.Run(ctx, chromedp.Evaluate(`document.body.innerText.includes('Plenty')`, &words)); err != nil || !words {
		t.Errorf("the page didn't show, err %v", err)
	}
}

// A page that is only ever a logo doesn't hold the visitor up for long.
func TestLogoThatStays(t *testing.T) {
	t.Parallel()
	ctx := chromeForTest(t)
	openPage(t, ctx, logoHTML)
	start := time.Now()
	waitForLoader(ctx, watchDownloads(ctx), 0)
	if took := time.Since(start); took < logoQuiet-time.Second || took > logoQuiet+3*time.Second {
		t.Errorf("waited %s, want about %s", took, logoQuiet)
	}
}
