package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/chromedp/cdproto/cdp"
	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/cdproto/page"
	"github.com/chromedp/cdproto/runtime"
	"github.com/chromedp/chromedp"
)

type result struct {
	Status         string `json:"status"`
	URL            string `json:"url"`
	ResponseTimeMs int64  `json:"responseTimeMs"`
	Error          string `json:"error,omitempty"`
	HasVideo       bool   `json:"hasVideo,omitempty"`
	// Blocked means the page loaded but was a firewall or bot-check page,
	// not the site: see looksBlocked and responseBlocked.
	Blocked bool `json:"blocked,omitempty"`
	// BlockReason is why, when the page gives it away: see blockReason.
	BlockReason string `json:"blockReason,omitempty"`
	// Title and HTTPStatus are what the page was, for working out later why
	// a screenshot looks the way it does. The frontend explains a 451.
	Title      string `json:"title,omitempty"`
	HTTPStatus int64  `json:"httpStatus,omitempty"`
	// CookieBanner means the page first showed a cookie banner, which the
	// browser accepted: the screenshot is the page behind it, and
	// <id>-banner.png is the page as it first appeared.
	CookieBanner bool `json:"cookieBanner,omitempty"`
	// StillLoading means the page hadn't finished loading after loadWait:
	// the screenshot is the page as it was then, and ResponseTimeMs is how
	// long it was given.
	StillLoading bool `json:"stillLoading,omitempty"`
}

// blankPageError is reported when the screenshot shows nothing at all. The
// frontend matches on "came up blank".
const blankPageError = "the page came up blank"

// notLoadedError is reported when the page showed nothing within loadWait.
// The frontend matches on "didn't load within".
const notLoadedError = "the page didn't load within 25s"

// main reads TARGET_URL from the environment (set via an ECS RunTask
// container override in production, or by hand for local testing), runs one
// browser test, and writes the result either to S3 (if RESULTS_BUCKET is
// set) or to a local directory — so this same binary can be exercised with
// `docker run` before any AWS involvement.
func main() {
	targetURL := os.Getenv("TARGET_URL")
	if targetURL == "" {
		log.Fatal("TARGET_URL environment variable is required")
	}

	// Live mode keeps the browser open for a visitor to drive: see live.go.
	if os.Getenv("MODE") == "live" {
		if err := runLive(targetURL); err != nil {
			log.Fatalf("live session: %v", err)
		}
		return
	}

	testID := os.Getenv("TEST_ID")
	if testID == "" {
		testID = fmt.Sprintf("local-%d", time.Now().UnixNano())
	}

	outputDir := os.Getenv("OUTPUT_DIR")
	if outputDir == "" {
		outputDir = "."
	}

	// Room for the page load, the scroll recording (at most ~14s) and the
	// MP4 encode. Saving the result has its own budget after this one, so a
	// slow site can't use up the time needed to report it: otherwise nothing
	// is written and the visitor waits on a test that never finishes.
	ctx, cancel := context.WithTimeout(context.Background(), captureBudget)
	defer cancel()

	// Recording a scroll video is opt-in (RECORD_VIDEO=true), since it adds
	// time and cost to every test.
	recordVideo := os.Getenv("RECORD_VIDEO") == "true"

	capture, captureErr := captureWithRetry(ctx, func(ctx context.Context, answerWait time.Duration) (captureResult, error) {
		return captureSite(ctx, targetURL, recordVideo, answerWait)
	})
	cancel()

	res := result{URL: targetURL}
	if captureErr != nil {
		res.Status = "error"
		res.Error = captureErr.Error()
	} else {
		res.Status = "ok"
		res.ResponseTimeMs = capture.responseTime.Milliseconds()
		res.HasVideo = len(capture.mp4) > 0
		res.Blocked = capture.blocked
		res.BlockReason = capture.blockReason
		res.Title = capture.title
		res.HTTPStatus = capture.httpStatus
		res.CookieBanner = len(capture.bannerPNG) > 0
		res.StillLoading = capture.stillLoading
		if capture.stillLoading {
			res.ResponseTimeMs = loadWait.Milliseconds()
		}
		// A blank screenshot shows the visitor nothing, so it isn't a
		// result: say so, which also gives back a free Pro-country try. A
		// bot check that hasn't drawn yet is reported as blocked instead.
		if !capture.blocked && looksBlank(capture.png) {
			res.Status = "error"
			res.Error = blankPageError
			if capture.stillLoading {
				res.Error = notLoadedError
			}
		}
	}

	if err := saveResults(testID, outputDir, res, capture.png, capture.bannerPNG, capture.mp4); err != nil {
		log.Fatalf("failed to write results: %v", err)
	}

	resJSON, _ := json.Marshal(res)
	fmt.Println(string(resJSON))

	if captureErr != nil {
		os.Exit(1)
	}
}

type captureResult struct {
	responseTime time.Duration
	png          []byte
	// bannerPNG is the page as it first appeared, cookie banner and all,
	// when the browser accepted one; png is then the page behind it. Nil
	// when there was no banner.
	bannerPNG []byte
	// mp4 is a video of the page scrolling top to bottom. It is nil if the
	// recording failed, which doesn't fail the test.
	mp4 []byte
	// blocked is set when the page was a firewall or bot-check page.
	blocked bool
	// blockReason is why it was blocked, if the page says: see blockReason.
	blockReason string
	// stillLoading is set when the page hadn't finished loading after
	// loadWait, and was captured as it was then.
	stillLoading bool
	// title and httpStatus describe the page the screenshot is of.
	title      string
	httpStatus int64
}

// captureSite navigates Chrome to the URL, captures a screenshot, then (if
// recordVideo is set) records a video of the page scrolling.
// Adapted from backend/main.go's captureSite for running inside a container:
// adds an explicit no-sandbox allocator (Chromium refuses to launch as root
// without it) and relies on the caller-supplied context deadline instead of
// running unbounded, since a hung page on Fargate would otherwise bill
// indefinitely. All of Chromium's traffic goes through the proxy in proxy.go,
// so it can only reach public addresses. If answerWait isn't zero, it gives up
// with errNotLoaded when the site has sent nothing by then: see retry.go.
func captureSite(ctx context.Context, siteURL string, recordVideo bool, answerWait time.Duration) (captureResult, error) {
	if err := checkTargetURL(ctx, siteURL); err != nil {
		return captureResult{}, err
	}

	proxyAddr, stopProxy, err := startPublicProxy(publicDialer.DialContext)
	if err != nil {
		return captureResult{}, fmt.Errorf("start proxy: %w", err)
	}
	defer stopProxy()

	allocCtx, allocCancel := chromedp.NewExecAllocator(ctx, append(
		chromedp.DefaultExecAllocatorOptions[:],
		chromedp.NoSandbox,
		chromedp.Flag("disable-gpu", true),
		chromedp.Flag("mute-audio", true),
		chromedp.ProxyServer("http://"+proxyAddr),
		// Chromium skips the proxy for localhost unless told otherwise.
		chromedp.Flag("proxy-bypass-list", "<-loopback>"),
		// WebRTC's UDP doesn't go through an http proxy at all.
		chromedp.Flag("force-webrtc-ip-handling-policy", "disable_non_proxied_udp"),
		// The scroll video records the window, not the emulated viewport,
		// so the window must match it, at the same 2x scale.
		chromedp.WindowSize(1280, 720),
		chromedp.Flag("force-device-scale-factor", "2"),
	)...)
	defer allocCancel()

	taskCtx, taskCancel := chromedp.NewContext(allocCtx)
	defer taskCancel()

	// The first Run launches Chromium. Do it before the timer starts, so the
	// load time doesn't include the browser starting up.
	if err := chromedp.Run(taskCtx,
		chromedp.EmulateViewport(1280, 720, chromedp.EmulateScale(2)),
		emulateCountry(os.Getenv("COUNTRY")),
	); err != nil {
		return captureResult{}, fmt.Errorf("failed to start Chrome: %w", err)
	}

	var (
		screenshot   []byte
		responseTime time.Duration
		loadEventEnd float64
	)

	// Remember each frame's latest document response, to find out later
	// what the server sent for the page itself once redirects are done.
	var (
		responsesMu sync.Mutex
		responses   = map[cdp.FrameID]pageResponse{}
	)
	chromedp.ListenTarget(taskCtx, func(ev any) {
		r, ok := ev.(*network.EventResponseReceived)
		if !ok || r.Type != network.ResourceTypeDocument || r.Response == nil {
			return
		}
		mitigated, _ := r.Response.Headers["cf-mitigated"].(string)
		responsesMu.Lock()
		responses[r.FrameID] = pageResponse{Status: r.Response.Status, CFMitigated: mitigated}
		responsesMu.Unlock()
	})

	fetching := watchDownloads(taskCtx)
	start := time.Now()

	// Navigate waits for the page's load event, which some sites never get
	// to from some countries: a script or tracker that hangs is enough. Wait
	// loadWait for it, then take the page as it is, so the visitor sees what
	// people there see instead of a bare timeout (obereg.app from Brazil and
	// Spain on 11 Dec). Any other navigation error still fails the test.
	loadCtx, loadCancel := context.WithTimeout(taskCtx, loadWait)
	noAnswer := func() bool {
		responsesMu.Lock()
		defer responsesMu.Unlock()
		return len(responses) == 0
	}
	var gaveUp atomic.Bool
	if answerWait > 0 {
		timer := time.AfterFunc(answerWait, func() {
			if noAnswer() {
				gaveUp.Store(true)
				loadCancel()
			}
		})
		defer timer.Stop()
	}
	navErr := chromedp.Run(loadCtx, chromedp.Navigate(siteURL))
	if navErr != nil && gaveUp.Load() && ctx.Err() == nil {
		loadCancel()
		log.Printf("no answer from the site after %s", answerWait)
		return captureResult{}, errNotLoaded
	}
	stillLoading := navErr != nil && loadCtx.Err() == context.DeadlineExceeded && ctx.Err() == nil
	loadCancel()
	if navErr != nil && !stillLoading {
		return captureResult{}, fmt.Errorf("failed to capture URL in Chrome: %w", navErr)
	}
	if stillLoading {
		log.Printf("page still loading after %s, capturing it as it is", loadWait)
		// Stop the load so the screenshot isn't waiting behind it.
		_ = chromedp.Run(taskCtx, page.StopLoading())
	}

	// A page with no body yet won't get one by waiting longer.
	bodyCtx, bodyCancel := context.WithTimeout(taskCtx, 5*time.Second)
	bodyErr := chromedp.Run(bodyCtx, chromedp.WaitReady("body", chromedp.ByQuery))
	bodyCancel()
	if bodyErr != nil && ctx.Err() == nil {
		if stillLoading {
			log.Printf("still no page body, site had answered: %v", !noAnswer())
			return captureResult{}, fmt.Errorf("%w: %w", errNotLoaded, bodyErr)
		}
		return captureResult{}, fmt.Errorf("failed to capture URL in Chrome: %w", bodyErr)
	}

	// readPage reads the page's title and text and what the server sent for
	// it. Reading only decides how the result is described, so a failure
	// leaves them empty rather than failing the test.
	readPage := func() (pageText, pageResponse) {
		var text pageText
		if err := chromedp.Run(taskCtx, chromedp.Evaluate(pageTextScript, &text)); err != nil {
			log.Printf("page text skipped: %v", err)
		}
		var response pageResponse
		var tree *page.FrameTree
		if err := chromedp.Run(taskCtx, chromedp.ActionFunc(func(ctx context.Context) error {
			var err error
			tree, err = page.GetFrameTree().Do(ctx)
			return err
		})); err != nil {
			log.Printf("frame tree skipped: %v", err)
		} else {
			responsesMu.Lock()
			response = responses[tree.Frame.ID]
			responsesMu.Unlock()
		}
		return text, response
	}

	// Some bot checks, like Cloudflare's "Just a moment...", let a real
	// browser through after a few seconds. Wait for that instead of taking
	// a screenshot of the check. A hard block won't change, so it isn't
	// waited on.
	passedChallenge := false
	if text, response := readPage(); looksLikeChallenge(text, response) {
		log.Printf("bot check on the page, waiting up to %s for it to clear", challengeWait)
		waitCtx, waitCancel := context.WithTimeout(taskCtx, challengeWait)
		for looksLikeChallenge(text, response) && chromedp.Run(waitCtx, chromedp.Sleep(time.Second)) == nil {
			text, response = readPage()
		}
		waitCancel()
		passedChallenge = !looksLikeChallenge(text, response)
		log.Printf("bot check cleared: %v", passedChallenge)
		if passedChallenge {
			// The site comes in as a new page: let it get a body first.
			bodyCtx, bodyCancel := context.WithTimeout(taskCtx, 5*time.Second)
			_ = chromedp.Run(bodyCtx, chromedp.WaitReady("body", chromedp.ByQuery))
			bodyCancel()
		}
	}

	if err := chromedp.Run(taskCtx,
		chromedp.ActionFunc(func(context.Context) error {
			responseTime = time.Since(start)
			return nil
		}),
		chromedp.Evaluate(loadTimeScript, &loadEventEnd),
		chromedp.ActionFunc(func(context.Context) error {
			// After a bot check the page's own timing starts at the
			// check's reload, so the time since the start is the truer one.
			if loadEventEnd > 0 && !passedChallenge {
				responseTime = time.Duration(loadEventEnd * float64(time.Millisecond))
			}
			return nil
		}),
		// Pages fill in images and news after they report ready, so give them
		// a moment before the screenshot.
		chromedp.Sleep(screenshotSettle),
		chromedp.ActionFunc(func(ctx context.Context) error {
			reserve := saveNeeds
			if recordVideo {
				reserve = videoNeeds
			}
			waitForLoader(ctx, fetching, reserve)
			return nil
		}),
		chromedp.CaptureScreenshot(&screenshot),
	); err != nil {
		return captureResult{}, fmt.Errorf("failed to capture URL in Chrome: %w", err)
	}

	text, response := readPage()
	blocked := looksBlocked(text) || responseBlocked(response)
	reason := ""
	if blocked {
		reason = blockReason(text, response)
	}

	// Accept a cookie banner and screenshot the page behind it, keeping the
	// first screenshot to show the banner. A bot-check page has no banner
	// worth accepting. If the second screenshot fails or comes up blank
	// (say the button reloaded the page), the first one stands alone.
	var bannerShot []byte
	if !blocked && acceptCookieBanner(taskCtx) {
		var clean []byte
		if err := chromedp.Run(taskCtx, chromedp.CaptureScreenshot(&clean)); err != nil {
			log.Printf("screenshot after cookie banner skipped: %v", err)
		} else if !looksBlank(clean) {
			bannerShot, screenshot = screenshot, clean
		}
	}

	if !recordVideo {
		return captureResult{
			responseTime: responseTime,
			png:          screenshot,
			bannerPNG:    bannerShot,
			blocked:      blocked,
			blockReason:  reason,
			stillLoading: stillLoading,
			title:        text.Title,
			httpStatus:   response.Status,
		}, nil
	}

	// Stop recording well before the deadline, so a slow page still leaves
	// time to upload the screenshot and result.
	recordCtx := taskCtx
	if deadline, ok := ctx.Deadline(); ok {
		var recordCancel context.CancelFunc
		recordCtx, recordCancel = context.WithDeadline(taskCtx, deadline.Add(-10*time.Second))
		defer recordCancel()
	}

	mp4, err := recordScroll(recordCtx)
	if err != nil {
		log.Printf("scroll video skipped: %v", err)
	}

	return captureResult{
		responseTime: responseTime,
		png:          screenshot,
		bannerPNG:    bannerShot,
		mp4:          mp4,
		blocked:      blocked,
		blockReason:  reason,
		stillLoading: stillLoading,
		title:        text.Title,
		httpStatus:   response.Status,
	}, nil
}

type screencastFrame struct {
	jpeg []byte
	at   time.Time
}

// scrollScript pauses at the top, scrolls to the bottom (or until the page
// stops moving, say when a popup locks scrolling, or for at most 12s, for
// pages that load more as you scroll), then pauses at the bottom.
const scrollScript = `new Promise(resolve => {
	const pause = ms => new Promise(r => setTimeout(r, ms));
	pause(1000).then(() => {
		const started = Date.now();
		let lastY = -1;
		let still = 0;
		const timer = setInterval(() => {
			window.scrollBy(0, 40);
			still = window.scrollY === lastY ? still + 1 : 0;
			lastY = window.scrollY;
			const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
			if (atBottom || still > 30 || Date.now() - started > 12000) {
				clearInterval(timer);
				pause(1000).then(() => resolve(true));
			}
		}, 16);
	});
})`

// recordScroll records Chrome's screen with the DevTools screencast while
// scrollScript runs, and encodes the frames as an MP4.
func recordScroll(ctx context.Context) ([]byte, error) {
	var (
		mu     sync.Mutex
		frames []screencastFrame
	)

	chromedp.ListenTarget(ctx, func(ev any) {
		frame, ok := ev.(*page.EventScreencastFrame)
		if !ok {
			return
		}
		at := time.Now()
		if frame.Metadata != nil && frame.Metadata.Timestamp != nil {
			at = frame.Metadata.Timestamp.Time()
		}
		if data, err := base64.StdEncoding.DecodeString(frame.Data); err == nil {
			mu.Lock()
			frames = append(frames, screencastFrame{jpeg: data, at: at})
			mu.Unlock()
		}
		// Chrome stops sending frames until each one is acked. Listeners
		// must not block, so ack from a goroutine.
		go func() {
			c := chromedp.FromContext(ctx)
			_ = page.ScreencastFrameAck(frame.SessionID).Do(cdp.WithExecutor(ctx, c.Target))
		}()
	})

	var done bool
	if err := chromedp.Run(ctx,
		page.StartScreencast().
			WithFormat(page.ScreencastFormatJpeg).
			WithQuality(90).
			WithMaxWidth(1600).
			WithMaxHeight(900),
		chromedp.Evaluate(scrollScript, &done, func(p *runtime.EvaluateParams) *runtime.EvaluateParams {
			return p.WithAwaitPromise(true)
		}),
		page.StopScreencast(),
	); err != nil {
		return nil, fmt.Errorf("record scroll: %w", err)
	}
	ended := time.Now()

	mu.Lock()
	defer mu.Unlock()
	return encodeMP4(ctx, frames, ended)
}

// screenshotSettle is how long a page gets to finish drawing before its
// screenshot, after its load time has been measured.
const screenshotSettle = 3 * time.Second

// challengeWait is how long a bot check that a real browser passes on its
// own gets to clear. Cloudflare's usually takes about 5s.
const challengeWait = 15 * time.Second

// loadTimeScript reads the page's own Navigation Timing: milliseconds from
// the start of navigation to the end of the load event, or -1 if the page
// hasn't finished it. That leaves out time spent in our own code and in
// talking to Chromium, which a wall clock around Navigate would include.
const loadTimeScript = `(() => {
	const nav = performance.getEntriesByType('navigation')[0];
	return nav && nav.loadEventEnd > 0 ? nav.loadEventEnd : -1;
})()`

// videoFPS is the frame rate of the scroll video.
const videoFPS = 24

// encodeMP4 turns screencast frames into an H.264 MP4 with ffmpeg. Chrome
// only sends a frame when the page changes, so the frames are resampled to a
// steady rate first: each video frame is the latest one Chrome had sent by
// then, and the last is held until the recording ended. (ffmpeg's concat
// demuxer can do this from per-frame durations, but it dropped the ~17ms
// frames of a scroll, so the video never moved.)
func encodeMP4(ctx context.Context, frames []screencastFrame, ended time.Time) ([]byte, error) {
	if len(frames) < 2 {
		return nil, fmt.Errorf("only %d screencast frames captured", len(frames))
	}
	sort.Slice(frames, func(i, j int) bool { return frames[i].at.Before(frames[j].at) })

	dir, err := os.MkdirTemp("", "scroll-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)

	start := frames[0].at
	length := ended.Sub(start)
	if last := frames[len(frames)-1].at.Sub(start); length < last {
		length = last
	}
	count := int(length.Seconds()*videoFPS) + 1

	source, written := 0, -1
	var previous string
	for i := 0; i < count; i++ {
		at := start.Add(time.Duration(float64(i) * float64(time.Second) / videoFPS))
		for source+1 < len(frames) && !frames[source+1].at.After(at) {
			source++
		}
		name := filepath.Join(dir, fmt.Sprintf("frame-%05d.jpg", i))
		// A frame shown again is a hard link to its first copy, not another
		// write of the JPEG.
		if source == written {
			err = os.Link(previous, name)
		} else {
			err = os.WriteFile(name, frames[source].jpeg, 0o644)
		}
		if err != nil {
			return nil, err
		}
		written, previous = source, name
	}

	out := filepath.Join(dir, "scroll.mp4")
	cmd := exec.CommandContext(ctx, "ffmpeg", "-hide_banner", "-loglevel", "error",
		"-framerate", strconv.Itoa(videoFPS), "-i", filepath.Join(dir, "frame-%05d.jpg"),
		"-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
		"-c:v", "libx264", "-preset", "veryfast", "-crf", "24",
		"-pix_fmt", "yuv420p", "-movflags", "+faststart",
		out,
	)
	if output, err := cmd.CombinedOutput(); err != nil {
		return nil, fmt.Errorf("ffmpeg: %w: %s", err, output)
	}

	return os.ReadFile(out)
}

const (
	// loadWait is how long a page gets to finish loading before it is
	// captured as it is. notLoadedError names it.
	loadWait = 25 * time.Second
	// captureBudget is how long loading, screenshotting and recording a site
	// may take.
	captureBudget = 75 * time.Second
	// saveBudget is how long saving the result may take, on top of
	// captureBudget. A 1.5MB screenshot from a far region to the results
	// bucket usually takes a few seconds.
	saveBudget = 15 * time.Second
	// fallbackBudget is for saving just a small error result when the full
	// save fails, so the visitor's page still hears back.
	fallbackBudget = 8 * time.Second
)

// saveResults writes the result with its screenshot and video. If that
// fails, it writes an error result on its own, so the visitor is told the
// test failed (and keeps their free try) rather than left waiting.
func saveResults(testID, outputDir string, res result, png, bannerPNG, mp4 []byte) error {
	ctx, cancel := context.WithTimeout(context.Background(), saveBudget)
	err := writeResults(ctx, testID, outputDir, res, png, bannerPNG, mp4)
	cancel()
	if err == nil {
		return nil
	}
	log.Printf("saving full result failed, saving error result instead: %v", err)

	fallback := result{
		Status: "error",
		URL:    res.URL,
		Error:  "saving result: context deadline exceeded",
	}
	if res.Status == "error" {
		fallback.Error = res.Error
	}
	ctx, cancel = context.WithTimeout(context.Background(), fallbackBudget)
	defer cancel()
	if fallbackErr := writeResults(ctx, testID, outputDir, fallback, nil, nil, nil); fallbackErr != nil {
		return fmt.Errorf("%w; error result too: %v", err, fallbackErr)
	}
	return nil
}

func writeResults(ctx context.Context, testID, outputDir string, res result, png, bannerPNG, mp4 []byte) error {
	if bucket := os.Getenv("RESULTS_BUCKET"); bucket != "" {
		return uploadToS3(ctx, bucket, testID, res, png, bannerPNG, mp4)
	}
	return writeLocal(outputDir, testID, res, png, bannerPNG, mp4)
}

func writeLocal(outputDir, testID string, res result, png, bannerPNG, mp4 []byte) error {
	if err := os.MkdirAll(outputDir, 0o755); err != nil {
		return err
	}

	if len(png) > 0 {
		if err := os.WriteFile(filepath.Join(outputDir, testID+".png"), png, 0o644); err != nil {
			return err
		}
	}

	if len(bannerPNG) > 0 {
		if err := os.WriteFile(filepath.Join(outputDir, testID+"-banner.png"), bannerPNG, 0o644); err != nil {
			return err
		}
	}

	if len(mp4) > 0 {
		if err := os.WriteFile(filepath.Join(outputDir, testID+".mp4"), mp4, 0o644); err != nil {
			return err
		}
	}

	resJSON, err := json.Marshal(res)
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(outputDir, testID+".json"), resJSON, 0o644)
}

func uploadToS3(ctx context.Context, bucket, testID string, res result, png, bannerPNG, mp4 []byte) error {
	var opts []func(*config.LoadOptions) error
	if region := os.Getenv("RESULTS_BUCKET_REGION"); region != "" {
		opts = append(opts, config.WithRegion(region))
	}
	cfg, err := config.LoadDefaultConfig(ctx, opts...)
	if err != nil {
		return fmt.Errorf("load AWS config: %w", err)
	}
	client := s3.NewFromConfig(cfg)

	if len(png) > 0 {
		if _, err := client.PutObject(ctx, &s3.PutObjectInput{
			Bucket:      aws.String(bucket),
			Key:         aws.String("results/" + testID + ".png"),
			Body:        bytes.NewReader(png),
			ContentType: aws.String("image/png"),
		}); err != nil {
			return fmt.Errorf("upload screenshot: %w", err)
		}
	}

	if len(bannerPNG) > 0 {
		if _, err := client.PutObject(ctx, &s3.PutObjectInput{
			Bucket:      aws.String(bucket),
			Key:         aws.String("results/" + testID + "-banner.png"),
			Body:        bytes.NewReader(bannerPNG),
			ContentType: aws.String("image/png"),
		}); err != nil {
			return fmt.Errorf("upload cookie banner screenshot: %w", err)
		}
	}

	if len(mp4) > 0 {
		if _, err := client.PutObject(ctx, &s3.PutObjectInput{
			Bucket:      aws.String(bucket),
			Key:         aws.String("results/" + testID + ".mp4"),
			Body:        bytes.NewReader(mp4),
			ContentType: aws.String("video/mp4"),
		}); err != nil {
			return fmt.Errorf("upload video: %w", err)
		}
	}

	resJSON, err := json.Marshal(res)
	if err != nil {
		return err
	}

	if _, err := client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(bucket),
		Key:         aws.String("results/" + testID + ".json"),
		Body:        bytes.NewReader(resJSON),
		ContentType: aws.String("application/json"),
	}); err != nil {
		return fmt.Errorf("upload result json: %w", err)
	}

	return nil
}
