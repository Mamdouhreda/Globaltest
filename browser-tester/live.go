package main

// Live mode (MODE=live): instead of one screenshot, keep the browser open and
// let a visitor drive it. Chromium's screencast sends a JPEG whenever the
// screen changes; each one goes to the viewer over a websocket, and the
// viewer's clicks, keys and scrolling come back and are replayed in Chromium.
//
// With LIVE_RELAY_URL set (production), browser-tester dials out to the
// relay on testglobally.com (frontend/worker/live.js) with LIVE_TOKEN, and
// the viewer connects there too, so the task needs no open port. Without
// it (local runs), browser-tester serves the websocket itself on LIVE_ADDR.
// All of Chromium's traffic still goes through the proxy in proxy.go, and
// every URL the visitor opens passes checkTargetURL.

import (
	"bufio"
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/chromedp/cdproto/browser"
	"github.com/chromedp/cdproto/cdp"
	"github.com/chromedp/cdproto/input"
	"github.com/chromedp/cdproto/page"
	"github.com/chromedp/chromedp"
	"github.com/gobwas/ws"
	"github.com/gobwas/ws/wsutil"
)

const (
	liveWidth  = 1280
	liveHeight = 800
	// liveMaxSession is the longest a session may run, and liveIdle how long
	// it may go without any input from the visitor.
	liveMaxSession = 5 * time.Minute
	liveIdle       = 60 * time.Second
	// liveWaitForViewer is how long the browser waits for the viewer to
	// connect before giving up, so a session nobody opens stops billing.
	liveWaitForViewer = 2 * time.Minute
	liveJPEGQuality   = 60
	// liveMaxFPS caps the frame rate. Chromium sends a frame for every
	// change, up to 60 a second while anything on the page moves, which is
	// several MB a second; the cap keeps a session to a few hundred KB a
	// second without making scrolling feel stuck.
	liveMaxFPS = 15
	// liveIdleFPS is the cap once the visitor has done nothing for
	// liveQuiet: a page that keeps animating (a carousel, a moving
	// background) would otherwise stream at the full rate while nobody
	// looks closely, at about 1 MB a second.
	liveIdleFPS = 3
	liveQuiet   = 5 * time.Second
	// liveViewerSilence is how long the viewer may send nothing at all
	// (it pings every second) before it counts as gone: a closed laptop or
	// a lost connection doesn't always close the websocket.
	liveViewerSilence = 15 * time.Second
)

// sameTabScript keeps the visitor in the one tab the screencast shows:
// links meant for a new tab, and window.open, open in this tab instead.
const sameTabScript = `(() => {
	window.open = (url) => { if (url) location.href = url; return window; };
	document.addEventListener('click', (e) => {
		const a = e.target && e.target.closest && e.target.closest('a[target]');
		if (a) a.removeAttribute('target');
	}, true);
})()`

// liveInput is one message from the viewer.
type liveInput struct {
	T string `json:"t"` // mouse, wheel, key, nav, ping

	// mouse and wheel
	Type    string  `json:"type"`
	X       float64 `json:"x"`
	Y       float64 `json:"y"`
	Button  string  `json:"button"`
	Buttons int64   `json:"buttons"`
	Clicks  int64   `json:"clicks"`
	DX      float64 `json:"dx"`
	DY      float64 `json:"dy"`

	// key
	Key       string `json:"key"`
	Code      string `json:"code"`
	KeyCode   int64  `json:"keyCode"`
	Modifiers int64  `json:"modifiers"`

	// nav: back, forward, reload or go (with URL)
	Action string `json:"action"`
	URL    string `json:"url"`

	// text: what a phone keyboard typed
	Text string `json:"text"`

	// ping
	ID float64 `json:"id"`
}

// liveStatus is a message to the viewer. Frames themselves go as binary
// messages, the bare JPEG.
type liveStatus struct {
	T         string  `json:"t"` // status, pong, error, end
	URL       string  `json:"url,omitempty"`
	Title     string  `json:"title,omitempty"`
	Remaining int     `json:"remaining,omitempty"`
	ID        float64 `json:"id,omitempty"`
	Message   string  `json:"message,omitempty"`
	Width     int     `json:"width,omitempty"`
	Height    int     `json:"height,omitempty"`
}

// delayLine holds each message for a fixed time before passing it on, to
// imitate a visitor far from the region (LIVE_DELAY_MS, one way). With no
// delay it passes messages straight through.
type delayLine[T any] struct {
	in  chan delayed[T]
	out chan T
}

type delayed[T any] struct {
	v  T
	at time.Time
}

func newDelayLine[T any](ctx context.Context, delay time.Duration, size int) *delayLine[T] {
	d := &delayLine[T]{in: make(chan delayed[T], size), out: make(chan T, size)}
	go func() {
		for {
			select {
			case <-ctx.Done():
				return
			case m := <-d.in:
				if wait := time.Until(m.at.Add(delay)); wait > 0 {
					select {
					case <-time.After(wait):
					case <-ctx.Done():
						return
					}
				}
				select {
				case d.out <- m.v:
				case <-ctx.Done():
					return
				}
			}
		}
	}()
	return d
}

// push queues v, or drops it (and reports false) if the line is full.
func (d *delayLine[T]) push(v T) bool {
	select {
	case d.in <- delayed[T]{v: v, at: time.Now()}:
		return true
	default:
		return false
	}
}

type liveMessage struct {
	op   ws.OpCode
	data []byte
}

// liveConn is the websocket to the viewer: either one browser-tester dialed
// to the relay (client) or one a viewer opened to it directly (server). The
// two sides frame messages differently.
type liveConn struct {
	net.Conn
	client bool
}

func (c liveConn) read() ([]byte, ws.OpCode, error) {
	if c.client {
		return wsutil.ReadServerData(c.Conn)
	}
	return wsutil.ReadClientData(c.Conn)
}

func (c liveConn) write(op ws.OpCode, data []byte) error {
	if c.client {
		return wsutil.WriteClientMessage(c.Conn, op, data)
	}
	return wsutil.WriteServerMessage(c.Conn, op, data)
}

// bufferedConn reads through the bufio.Reader ws.Dial returns when the
// server sent more than its handshake in the same packet.
type bufferedConn struct {
	net.Conn
	r *bufio.Reader
}

func (c bufferedConn) Read(p []byte) (int, error) { return c.r.Read(p) }

// runLive runs one live session and returns when it ends.
func runLive(targetURL string) error {
	started := time.Now()
	mark := func(what string) { log.Printf("live: %-22s %6dms", what, time.Since(started).Milliseconds()) }

	ctx, cancel := context.WithTimeout(context.Background(), liveWaitForViewer+liveMaxSession)
	defer cancel()

	if err := checkTargetURL(ctx, targetURL); err != nil {
		return err
	}
	filter := newSiteFilter()
	if err := checkLiveURL(ctx, filter, targetURL); err != nil {
		return err
	}

	proxyAddr, stopProxy, err := startPublicProxy(filter.dial)
	if err != nil {
		return fmt.Errorf("start proxy: %w", err)
	}
	defer stopProxy()

	allocCtx, allocCancel := chromedp.NewExecAllocator(ctx, append(
		chromedp.DefaultExecAllocatorOptions[:],
		chromedp.NoSandbox,
		chromedp.Flag("disable-gpu", true),
		chromedp.Flag("mute-audio", true),
		chromedp.ProxyServer("http://"+proxyAddr),
		chromedp.Flag("proxy-bypass-list", "<-loopback>"),
		chromedp.Flag("force-webrtc-ip-handling-policy", "disable_non_proxied_udp"),
		chromedp.WindowSize(liveWidth, liveHeight),
		chromedp.Flag("force-device-scale-factor", "1"),
	)...)
	defer allocCancel()

	taskCtx, taskCancel := chromedp.NewContext(allocCtx)
	defer taskCancel()

	if err := chromedp.Run(taskCtx,
		chromedp.EmulateViewport(liveWidth, liveHeight),
		emulateCountry(os.Getenv("COUNTRY")),
		browser.SetDownloadBehavior(browser.SetDownloadBehaviorBehaviorDeny),
		page.SetInterceptFileChooserDialog(true),
		chromedp.ActionFunc(func(ctx context.Context) error {
			_, err := page.AddScriptToEvaluateOnNewDocument(sameTabScript).Do(ctx)
			return err
		}),
	); err != nil {
		return fmt.Errorf("failed to start Chrome: %w", err)
	}
	mark("chrome started")

	// Load the page while waiting for the viewer, so it's ready when they
	// arrive. A slow page doesn't hold the session up: they see it load.
	go func() {
		navCtx, navCancel := context.WithTimeout(taskCtx, 30*time.Second)
		defer navCancel()
		if err := chromedp.Run(navCtx, chromedp.Navigate(targetURL)); err != nil {
			log.Printf("live: first load: %v", err)
		}
		mark("page loaded")
	}()

	var conn liveConn
	if relay := os.Getenv("LIVE_RELAY_URL"); relay != "" {
		conn, err = dialRelay(ctx, relay, os.Getenv("LIVE_TOKEN"))
	} else {
		conn, err = waitForViewer(ctx)
	}
	if err != nil {
		return err
	}
	defer conn.Close()
	mark("viewer connected")

	return serveViewer(taskCtx, conn, filter, mark)
}

// checkLiveURL refuses a URL the visitor typed whose site the filter blocks,
// with a message the viewer can show. A link to one fails in the browser
// itself, at the proxy.
func checkLiveURL(ctx context.Context, filter *siteFilter, rawURL string) error {
	u, err := url.Parse(rawURL)
	if err != nil {
		return err
	}
	return filter.check(ctx, u.Hostname())
}

// relayKeepalive is how often browser-tester pings the relay while no
// viewer has joined, so the idle connection isn't dropped.
const relayKeepalive = 30 * time.Second

// dialRelay connects to the relay and waits for it to say a viewer has
// joined, for up to liveWaitForViewer.
func dialRelay(ctx context.Context, relayURL, token string) (liveConn, error) {
	u, err := url.Parse(relayURL)
	if err != nil {
		return liveConn{}, fmt.Errorf("relay URL: %w", err)
	}
	q := u.Query()
	q.Set("token", token)
	u.RawQuery = q.Encode()

	dialCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	raw, br, _, err := ws.Dial(dialCtx, u.String())
	cancel()
	if err != nil {
		return liveConn{}, fmt.Errorf("connect to relay: %w", err)
	}
	conn := liveConn{Conn: raw, client: true}
	if br != nil {
		conn.Conn = bufferedConn{Conn: raw, r: br}
	}
	log.Printf("live: connected to the relay, waiting for a viewer")

	// Keep the connection alive while waiting. Stopped before returning,
	// since the session's writer must be the only one writing.
	stop := make(chan struct{})
	pinged := make(chan struct{})
	go func() {
		defer close(pinged)
		t := time.NewTicker(relayKeepalive)
		defer t.Stop()
		for {
			select {
			case <-stop:
				return
			case <-t.C:
				if conn.write(ws.OpPing, nil) != nil {
					return
				}
			}
		}
	}()
	defer func() {
		close(stop)
		<-pinged
	}()

	_ = conn.SetReadDeadline(time.Now().Add(liveWaitForViewer))
	for {
		data, op, err := conn.read()
		if err != nil {
			conn.Close()
			return liveConn{}, fmt.Errorf("no viewer connected: %w", err)
		}
		var in liveInput
		if op == ws.OpText && json.Unmarshal(data, &in) == nil && in.T == "viewer" {
			return conn, nil
		}
	}
}

// waitForViewer serves one websocket connection on LIVE_ADDR, checking
// LIVE_TOKEN when it is set, and returns it.
func waitForViewer(ctx context.Context) (liveConn, error) {
	addr := os.Getenv("LIVE_ADDR")
	if addr == "" {
		addr = ":8090"
	}
	token := os.Getenv("LIVE_TOKEN")

	listener, err := net.Listen("tcp", addr)
	if err != nil {
		return liveConn{}, err
	}
	conns := make(chan net.Conn, 1)
	server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if token != "" && r.URL.Query().Get("token") != token {
			http.Error(w, "wrong token", http.StatusForbidden)
			return
		}
		conn, _, _, err := ws.UpgradeHTTP(r, w)
		if err != nil {
			return
		}
		select {
		case conns <- conn:
		default:
			conn.Close() // one viewer per session
		}
	})}
	go server.Serve(listener)
	log.Printf("live: waiting for a viewer on %s", addr)

	select {
	case conn := <-conns:
		// The upgraded connection is hijacked, so closing the server only
		// stops new viewers.
		server.Close()
		return liveConn{Conn: conn}, nil
	case <-time.After(liveWaitForViewer):
		server.Close()
		return liveConn{}, errors.New("no viewer connected")
	case <-ctx.Done():
		server.Close()
		return liveConn{}, ctx.Err()
	}
}

func serveViewer(taskCtx context.Context, conn liveConn, filter *siteFilter, mark func(string)) error {
	sessionCtx, endSession := context.WithTimeout(taskCtx, liveMaxSession)
	defer endSession()
	deadline, _ := sessionCtx.Deadline()

	delay := time.Duration(0)
	if ms, err := strconv.Atoi(os.Getenv("LIVE_DELAY_MS")); err == nil && ms > 0 {
		delay = time.Duration(ms) * time.Millisecond
		log.Printf("live: adding %v each way", delay)
	}
	outbound := newDelayLine[liveMessage](sessionCtx, delay, 64)
	inbound := newDelayLine[liveInput](sessionCtx, delay, 256)

	// Writer: the only goroutine that writes to the websocket.
	var (
		frames, frameBytes atomic.Int64
		writeErr           = make(chan error, 1)
	)
	go func() {
		for {
			select {
			case <-sessionCtx.Done():
				return
			case m := <-outbound.out:
				if err := conn.write(m.op, m.data); err != nil {
					writeErr <- err
					return
				}
			}
		}
	}()
	sendJSON := func(v any) {
		data, _ := json.Marshal(v)
		outbound.push(liveMessage{op: ws.OpText, data: data})
	}

	// Frames: each goes to the viewer, then is acked so Chrome sends the
	// next. A frame that doesn't fit in the queue is dropped; a newer one
	// follows when the screen changes again.
	// Chrome sends the next frame only after the last is acked, so holding
	// the ack back is what caps the frame rate. A frame the same as the last
	// one (a blinking caret that's mid-blink, say) isn't sent.
	var (
		firstFrame sync.Once
		frameMu    sync.Mutex
		lastFrame  []byte
		nextAck    time.Time
		lastInput  atomic.Int64 // UnixNano of the visitor's last action
	)
	// The first page shows at the full rate.
	lastInput.Store(time.Now().UnixNano())
	chromedp.ListenTarget(taskCtx, func(ev any) {
		switch e := ev.(type) {
		case *page.EventScreencastFrame:
			data, err := base64.StdEncoding.DecodeString(e.Data)
			frameMu.Lock()
			same := err == nil && bytes.Equal(data, lastFrame)
			if err == nil {
				lastFrame = data
			}
			wait := time.Until(nextAck)
			fps := liveMaxFPS
			if time.Since(time.Unix(0, lastInput.Load())) > liveQuiet {
				fps = liveIdleFPS
			}
			nextAck = time.Now().Add(max(wait, 0) + time.Second/time.Duration(fps))
			frameMu.Unlock()
			if err == nil && !same && outbound.push(liveMessage{op: ws.OpBinary, data: data}) {
				frames.Add(1)
				frameBytes.Add(int64(len(data)))
				firstFrame.Do(func() { mark("first frame sent") })
			}
			go func() {
				if wait > 0 {
					time.Sleep(wait)
				}
				c := chromedp.FromContext(taskCtx)
				_ = page.ScreencastFrameAck(e.SessionID).Do(cdp.WithExecutor(taskCtx, c.Target))
			}()
		case *page.EventFrameNavigated:
			if e.Frame == nil || e.Frame.ParentID != "" {
				break
			}
			// A page that failed to load (a blocked site, a dead address)
			// shows Chromium's error page, which this Chromium draws blank:
			// say so instead, and keep the address bar on what was asked for.
			if strings.HasPrefix(e.Frame.URL, "chrome-error:") {
				sendJSON(liveStatus{T: "error", Message: "page could not be opened: " + e.Frame.UnreachableURL})
				break
			}
			sendJSON(liveStatus{T: "status", URL: e.Frame.URL, Remaining: int(time.Until(deadline).Seconds())})
		}
	})

	if err := chromedp.Run(taskCtx,
		page.StartScreencast().
			WithFormat(page.ScreencastFormatJpeg).
			WithQuality(liveJPEGQuality).
			WithMaxWidth(liveWidth).
			WithMaxHeight(liveHeight),
	); err != nil {
		return fmt.Errorf("start screencast: %w", err)
	}
	var currentURL string
	_ = chromedp.Run(taskCtx, chromedp.Location(&currentURL))
	sendJSON(liveStatus{T: "status", URL: currentURL, Width: liveWidth, Height: liveHeight, Remaining: int(time.Until(deadline).Seconds())})

	// Reader: messages from the viewer go into the inbound delay line.
	readErr := make(chan error, 1)
	go func() {
		for {
			_ = conn.SetReadDeadline(time.Now().Add(liveViewerSilence))
			data, op, err := conn.read()
			if err != nil {
				readErr <- err
				return
			}
			if op != ws.OpText {
				continue
			}
			var in liveInput
			if json.Unmarshal(data, &in) == nil {
				inbound.push(in)
			}
		}
	}()

	idle := time.NewTimer(liveIdle)
	defer idle.Stop()
	tick := time.NewTicker(5 * time.Second)
	defer tick.Stop()

	reason := ""
	for reason == "" {
		select {
		case in := <-inbound.out:
			// Pings show the viewer is still there, not that anyone is
			// using it, so they don't hold off the idle limit.
			switch in.T {
			case "ping":
				sendJSON(liveStatus{T: "pong", ID: in.ID})
				continue
			case "hold":
				// The visitor hid the live window to look at something else
				// on our page: the session stays for its time limit, at the
				// idle frame rate.
				idle.Reset(liveIdle)
				continue
			case "viewer-left":
				// The relay says the viewer went; they may come back (a
				// reload). If not, liveViewerSilence ends the session.
				log.Printf("live: viewer left the relay")
				continue
			case "viewer":
				// A viewer (re)joined through the relay: it has no picture
				// yet, and the screen may not change for a while.
				log.Printf("live: viewer joined the relay")
				frameMu.Lock()
				frame := lastFrame
				frameMu.Unlock()
				if frame != nil {
					outbound.push(liveMessage{op: ws.OpBinary, data: frame})
				}
				var now string
				_ = chromedp.Run(taskCtx, chromedp.Location(&now))
				sendJSON(liveStatus{T: "status", URL: now, Width: liveWidth, Height: liveHeight, Remaining: int(time.Until(deadline).Seconds())})
				idle.Reset(liveIdle)
				lastInput.Store(time.Now().UnixNano())
				continue
			}
			idle.Reset(liveIdle)
			lastInput.Store(time.Now().UnixNano())
			if err := replayInput(taskCtx, filter, in); err != nil {
				log.Printf("live: %s: %v", in.T, err)
				sendJSON(liveStatus{T: "error", Message: err.Error()})
			}
		case <-tick.C:
			sendJSON(liveStatus{T: "status", Remaining: int(time.Until(deadline).Seconds())})
		case <-idle.C:
			reason = "no input for " + liveIdle.String()
		case <-sessionCtx.Done():
			reason = "time limit reached"
		case err := <-readErr:
			reason = "viewer left (" + err.Error() + ")"
		case err := <-writeErr:
			reason = "viewer left (" + err.Error() + ")"
		}
	}

	elapsed := time.Since(deadline.Add(-liveMaxSession)).Seconds()
	log.Printf("live: ended: %s; %d frames, %.1f fps, %.1f MB, %.0f KB/s",
		reason, frames.Load(), float64(frames.Load())/elapsed,
		float64(frameBytes.Load())/1e6, float64(frameBytes.Load())/1e3/elapsed)

	// Tell the viewer why, straight away rather than through the delay line.
	data, _ := json.Marshal(liveStatus{T: "end", Message: reason})
	_ = conn.write(ws.OpText, data)
	return nil
}

// replayInput performs one viewer action in the browser.
func replayInput(ctx context.Context, filter *siteFilter, in liveInput) error {
	switch in.T {
	case "mouse":
		var t input.MouseType
		switch in.Type {
		case "down":
			t = input.MousePressed
		case "up":
			t = input.MouseReleased
		case "move":
			t = input.MouseMoved
		default:
			return fmt.Errorf("unknown mouse event %q", in.Type)
		}
		button := input.None
		switch in.Button {
		case "left":
			button = input.Left
		case "middle":
			button = input.Middle
		case "right":
			button = input.Right
		}
		p := input.DispatchMouseEvent(t, in.X, in.Y).
			WithButton(button).
			WithButtons(in.Buttons).
			WithModifiers(input.Modifier(in.Modifiers))
		if t != input.MouseMoved {
			clicks := in.Clicks
			if clicks < 1 {
				clicks = 1
			}
			p = p.WithClickCount(clicks)
		}
		return chromedp.Run(ctx, p)

	case "wheel":
		return chromedp.Run(ctx, input.DispatchMouseEvent(input.MouseWheel, in.X, in.Y).
			WithDeltaX(in.DX).WithDeltaY(in.DY))

	case "text":
		// Typed on a phone's keyboard, which reports text rather than keys.
		if in.Text == "" {
			return nil
		}
		return chromedp.Run(ctx, input.InsertText(in.Text))

	case "key":
		return chromedp.Run(ctx, keyEvent(in))

	case "nav":
		switch in.Action {
		case "back":
			return chromedp.Run(ctx, chromedp.NavigateBack())
		case "forward":
			return chromedp.Run(ctx, chromedp.NavigateForward())
		case "reload":
			return chromedp.Run(ctx, chromedp.Reload())
		case "go":
			if err := checkTargetURL(ctx, in.URL); err != nil {
				return err
			}
			if err := checkLiveURL(ctx, filter, in.URL); err != nil {
				return err
			}
			// Don't wait for the load: the visitor watches it happen.
			return chromedp.Run(ctx, chromedp.ActionFunc(func(ctx context.Context) error {
				_, _, errText, _, err := page.Navigate(in.URL).Do(ctx)
				if err == nil && errText != "" {
					err = errors.New(errText)
				}
				return err
			}))
		}
		return fmt.Errorf("unknown nav action %q", in.Action)
	}
	return fmt.Errorf("unknown input %q", in.T)
}

// keyEvent turns a viewer key event into Chromium's. A printable key goes
// as keyDown with its text, so it types; other keys (Enter aside, which
// types "\r") go as rawKeyDown, which Chromium handles as a command.
func keyEvent(in liveInput) *input.DispatchKeyEventParams {
	printable := len([]rune(in.Key)) == 1 && in.Modifiers&^int64(input.ModifierShift) == 0
	var p *input.DispatchKeyEventParams
	switch {
	case in.Type == "up":
		p = input.DispatchKeyEvent(input.KeyUp)
	case printable:
		p = input.DispatchKeyEvent(input.KeyDown).WithText(in.Key)
	case in.Key == "Enter":
		p = input.DispatchKeyEvent(input.KeyDown).WithText("\r")
	default:
		p = input.DispatchKeyEvent(input.KeyRawDown)
	}
	return p.WithKey(in.Key).
		WithCode(in.Code).
		WithWindowsVirtualKeyCode(in.KeyCode).
		WithNativeVirtualKeyCode(in.KeyCode).
		WithModifiers(input.Modifier(in.Modifiers))
}
