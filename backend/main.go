package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	s3types "github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/awslabs/aws-lambda-go-api-proxy/httpadapter"
	"github.com/chromedp/chromedp"
)

type urlRequest struct {
	URL string `json:"url"`
	// Region selects which AWS region runs the test: one of testingRegions
	// (e.g. "uk"). Left empty (or "local") to run Chromium
	// locally instead — the original dev-time behavior, kept as a fallback
	// for testing without any AWS infrastructure deployed.
	Region string `json:"region,omitempty"`
	// Video asks for a scroll video as well as the screenshot. It is opt-in
	// since it adds time and cost to every test.
	Video bool `json:"video,omitempty"`
	// Turnstile is the bot pass from POST /verify (see botpass.go).
	Turnstile string `json:"turnstile,omitempty"`
	// Fresh runs the test even if the site just blocked the same one twice
	// (see repeatblock.go): the visitor pressed "Test anyway".
	Fresh bool `json:"fresh,omitempty"`
}

type urlResponse struct {
	Status         string `json:"status"`
	URL            string `json:"url"`
	ResponseTimeMs int64  `json:"responseTimeMs,omitempty"`
	Screenshot     string `json:"screenshot,omitempty"`
	Video          string `json:"video,omitempty"`
	// TaskArn is set instead of Screenshot when the test ran as a Fargate
	// task — there's no result-polling yet (that needs the S3 bucket and
	// task definition from later steps), so a region-based request only
	// confirms the task started, it doesn't return a screenshot yet.
	TaskArn string `json:"taskArn,omitempty"`
	// TestID identifies the run; poll GET /result?id=<TestID> for the outcome.
	TestID string `json:"testId,omitempty"`
	// Repeat means no test was started: the site blocked this same one twice
	// in the last hour, and TestID is the last of those (repeatblock.go).
	Repeat bool `json:"repeat,omitempty"`
}

// main registers the backend routes, then either starts a Lambda runtime
// loop (when running inside Lambda) or a plain HTTP server (local dev).
// AWS_LAMBDA_RUNTIME_API is set by the Lambda service and nothing else, so
// its presence is what decides which mode to run in.
func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /verify", receiveVerify)
	mux.HandleFunc("POST /url", receiveURL)
	mux.HandleFunc("GET /result", receiveResult)
	mux.HandleFunc("GET /me", receiveMe)
	mux.HandleFunc("GET /account", receiveAccount)
	mux.HandleFunc("POST /account/cancel", receiveCancel)
	mux.HandleFunc("POST /account/resume", receiveResume)
	mux.HandleFunc("POST /billing/checkout", receiveCheckout)
	mux.HandleFunc("POST /billing/pass", receivePassCheckout)
	mux.HandleFunc("POST /billing/portal", receivePortal)
	mux.HandleFunc("POST /stripe/webhook", receiveStripeWebhook)
	mux.HandleFunc("POST /event", receiveEvent)
	mux.HandleFunc("POST /live/start", receiveLiveStart)
	mux.HandleFunc("POST /live/stop", receiveLiveStop)
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintln(w, "Backend is running")
	})
	handler := withCORS(mux)

	if os.Getenv("AWS_LAMBDA_RUNTIME_API") != "" {
		lambda.Start(httpadapter.NewV2(handler).ProxyWithContext)
		return
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	addr := ":" + port
	log.Printf("backend running on http://localhost%s", addr)
	if err := http.ListenAndServe(addr, handler); err != nil {
		log.Fatal(err)
	}
}

// receiveURL reads a submitted URL and region. With no region (or "local"),
// it opens the URL in Chrome locally and returns a screenshot, same as
// before. With a region, it launches a Fargate task there instead — see
// runBrowserTestTask in fargate.go.
func receiveURL(w http.ResponseWriter, r *http.Request) {
	var request urlRequest
	if err := json.NewDecoder(r.Body).Decode(&request); err != nil {
		http.Error(w, "invalid JSON", http.StatusBadRequest)
		return
	}

	if request.URL == "" {
		http.Error(w, "url is required", http.StatusBadRequest)
		return
	}

	target, err := parseWebURL(request.URL)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Local tests may open localhost, for testing against a local site.
	// Lambda has no Chrome, and a local test skips the bot check and rate
	// limit, so the live backend only runs tests in a region.
	if request.Region == "" || request.Region == "local" {
		if os.Getenv("AWS_LAMBDA_RUNTIME_API") != "" {
			http.Error(w, "choose a country to test from", http.StatusBadRequest)
			return
		}
		receiveURLLocal(w, request.URL, request.Video)
		return
	}

	if err := checkPublicHost(r.Context(), target.Hostname()); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Before anything is counted, so a refusal never uses up a free test.
	if adultSite(r.Context(), target.Hostname()) {
		countEvent(r.Context(), statTestAdultSite)
		http.Error(w, adultSiteMessage, http.StatusForbidden)
		return
	}

	receiveURLFargate(w, r, request.URL, request.Region, request.Video, request.Fresh, request.Turnstile)
}

func receiveURLLocal(w http.ResponseWriter, url string, video bool) {
	fmt.Printf("received URL (local): %s\n", url)

	result, err := captureSite(url, video)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}

	fmt.Printf("response time: %dms\n", result.responseTime.Milliseconds())

	response := urlResponse{
		Status:         "ok",
		URL:            url,
		ResponseTimeMs: result.responseTime.Milliseconds(),
		Screenshot:     "data:image/png;base64," + base64.StdEncoding.EncodeToString(result.screenshot),
	}
	if len(result.mp4) > 0 {
		response.Video = "data:video/mp4;base64," + base64.StdEncoding.EncodeToString(result.mp4)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(response)
}

func receiveURLFargate(w http.ResponseWriter, r *http.Request, url, region string, video, fresh bool, turnstile string) {
	cfg, ok := loadRegionConfigs()[region]
	if !ok {
		http.Error(w, fmt.Sprintf("unknown region %q (expected one of: %s)", region, strings.Join(testingRegions, ", ")), http.StatusBadRequest)
		return
	}

	fmt.Printf("received URL (region=%s): %s\n", region, url)

	// A paid video test always runs.
	blockKey := repeatBlockKey(r.RemoteAddr, url, region)
	if !fresh && !video {
		if earlier := repeatedBlock(r.Context(), blockKey); earlier != "" {
			log.Printf("repeat block: showing test %s again", earlier)
			countEvent(r.Context(), statBlockRepeat)
			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(urlResponse{Status: "started", URL: url, TestID: earlier, Repeat: true})
			return
		}
	}

	testID, err := newTestID()
	if err != nil {
		log.Printf("new test id: %v", err)
		http.Error(w, testStartFailedMessage, http.StatusInternalServerError)
		return
	}

	grant, ok := allowTest(w, r, turnstile, region, video)
	if !ok {
		return
	}

	taskArn, err := runBrowserTestTask(r.Context(), cfg, url, testID, video)
	if err != nil {
		// The test never ran, so it doesn't count against anyone's allowance.
		grant.refund()
		log.Printf("starting test in %s: %v", region, err)
		http.Error(w, testStartFailedMessage, http.StatusBadGateway)
		return
	}

	if len(grant.refundKeys) > 0 {
		rememberFreeTest(r.Context(), testID, grant.refundKeys, blockKey)
	}
	if grant.freeTry {
		countEvent(r.Context(), statFreeTryUsed)
	}
	countEvent(r.Context(), statTestStarted)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(urlResponse{
		Status:  "started",
		URL:     url,
		TaskArn: taskArn,
		TestID:  testID,
	})
}

func newTestID() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

var testIDPattern = regexp.MustCompile(`^[0-9a-f]{32}$`)

// Shown instead of AWS's own error text, which is logged instead.
const (
	testStartFailedMessage = "Couldn't start the test. Try again in a moment."
	resultFailedMessage    = "Couldn't load the result. Try again in a moment."
)

type resultResponse struct {
	Status         string `json:"status"` // pending, ok, or error
	URL            string `json:"url,omitempty"`
	ResponseTimeMs int64  `json:"responseTimeMs,omitempty"`
	Error          string `json:"error,omitempty"`
	HasVideo       bool   `json:"hasVideo,omitempty"`
	// Blocked means the site's firewall showed our browser a block page
	// instead of the site.
	Blocked bool `json:"blocked,omitempty"`
	// BlockReason is "country" or "bot" when the block page says why.
	BlockReason string `json:"blockReason,omitempty"`
	// HTTPStatus is what the server answered for the page. The frontend
	// explains a 451, which hosts send to countries they refuse.
	HTTPStatus int64 `json:"httpStatus,omitempty"`
	// CookieBanner means the page first showed a cookie banner, which the
	// test browser accepted: Screenshot is the page behind it, and
	// BannerScreenshot the page as it first appeared.
	CookieBanner bool `json:"cookieBanner,omitempty"`
	// StillLoading means the page hadn't finished loading after the
	// tester's wait (25s), and the screenshot is the page as it was then.
	StillLoading bool `json:"stillLoading,omitempty"`
	// Screenshot, BannerScreenshot and Video are presigned S3 links. They
	// are links rather than inline base64 because Lambda responses are
	// capped at 6MB.
	Screenshot       string `json:"screenshot,omitempty"`
	BannerScreenshot string `json:"bannerScreenshot,omitempty"`
	Video            string `json:"video,omitempty"`
}

// receiveResult reports the outcome of a Fargate test by reading the result
// JSON (and links to the screenshot and scroll video) the browser-tester task
// wrote to S3. A missing object just means the task hasn't finished yet.
func receiveResult(w http.ResponseWriter, r *http.Request) {
	id := r.URL.Query().Get("id")
	if !testIDPattern.MatchString(id) {
		http.Error(w, "invalid id", http.StatusBadRequest)
		return
	}

	ctx := r.Context()
	bucket := os.Getenv("RESULTS_BUCKET")
	awsCfg, err := config.LoadDefaultConfig(ctx, config.WithRegion(os.Getenv("RESULTS_BUCKET_REGION")))
	if err != nil {
		log.Printf("result %s: %v", id, err)
		http.Error(w, resultFailedMessage, http.StatusInternalServerError)
		return
	}
	client := s3.NewFromConfig(awsCfg)
	w.Header().Set("Content-Type", "application/json")

	obj, err := client.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String("results/" + id + ".json"),
	})
	if err != nil {
		var noKey *s3types.NoSuchKey
		if errors.As(err, &noKey) {
			json.NewEncoder(w).Encode(resultResponse{Status: "pending"})
			return
		}
		log.Printf("result %s: %v", id, err)
		http.Error(w, resultFailedMessage, http.StatusBadGateway)
		return
	}
	defer obj.Body.Close()

	var res resultResponse
	if err := json.NewDecoder(obj.Body).Decode(&res); err != nil {
		log.Printf("result %s: %v", id, err)
		http.Error(w, resultFailedMessage, http.StatusBadGateway)
		return
	}
	// The page stops asking once it has the outcome, so this counts each
	// test about once. One shown again (repeatblock.go) was counted already.
	if r.URL.Query().Get("repeat") == "" {
		countEvent(ctx, resultStat(res))
	}

	// A failed test doesn't use up a free one, and nor does one the site's
	// firewall blocked, since it didn't show the visitor their site.
	if res.Status == "error" || res.Blocked {
		refundFreeTest(ctx, id, res.Blocked)
	}

	presign := s3.NewPresignClient(client)
	if res.Status == "ok" {
		screenshot, err := presign.PresignGetObject(ctx, &s3.GetObjectInput{
			Bucket: aws.String(bucket),
			Key:    aws.String("results/" + id + ".png"),
		}, s3.WithPresignExpires(time.Hour))
		if err != nil {
			log.Printf("result %s: %v", id, err)
			http.Error(w, resultFailedMessage, http.StatusBadGateway)
			return
		}
		res.Screenshot = screenshot.URL

		if res.CookieBanner {
			banner, err := presign.PresignGetObject(ctx, &s3.GetObjectInput{
				Bucket: aws.String(bucket),
				Key:    aws.String("results/" + id + "-banner.png"),
			}, s3.WithPresignExpires(time.Hour))
			if err != nil {
				log.Printf("result %s: %v", id, err)
				http.Error(w, resultFailedMessage, http.StatusBadGateway)
				return
			}
			res.BannerScreenshot = banner.URL
		}
	}

	if res.HasVideo {
		video, err := presign.PresignGetObject(ctx, &s3.GetObjectInput{
			Bucket: aws.String(bucket),
			Key:    aws.String("results/" + id + ".mp4"),
		}, s3.WithPresignExpires(time.Hour))
		if err != nil {
			log.Printf("result %s: %v", id, err)
			http.Error(w, resultFailedMessage, http.StatusBadGateway)
			return
		}
		res.Video = video.URL
	}

	json.NewEncoder(w).Encode(res)
}

// screenshotSettle is how long a page gets to finish drawing before its
// screenshot, after its load time has been measured.
const screenshotSettle = 3 * time.Second

// loadTimeScript reads the page's own Navigation Timing: milliseconds from
// the start of navigation to the end of the load event, or -1 if the page
// hasn't finished it. That leaves out time spent in our own code and in
// talking to Chromium, which a wall clock around Navigate would include.
const loadTimeScript = `(() => {
	const nav = performance.getEntriesByType('navigation')[0];
	return nav && nav.loadEventEnd > 0 ? nav.loadEventEnd : -1;
})()`

type captureResult struct {
	responseTime time.Duration
	screenshot   []byte
	mp4          []byte
}

// captureSite navigates Chrome to the URL and captures a screenshot, then (if
// recordVideo is set) records a video of the page scrolling. Recording needs
// ffmpeg on PATH; without it the test still returns the screenshot.
func captureSite(siteURL string, recordVideo bool) (captureResult, error) {
	// The scroll video records the window, not the emulated viewport, so the
	// window must match it.
	allocCtx, allocCancel := chromedp.NewExecAllocator(context.Background(), append(
		chromedp.DefaultExecAllocatorOptions[:],
		chromedp.WindowSize(1280, 720),
		chromedp.Flag("force-device-scale-factor", "2"),
	)...)
	defer allocCancel()

	ctx, cancel := chromedp.NewContext(allocCtx)
	defer cancel()

	// The first Run launches Chromium. Do it before the timer starts, so the
	// load time doesn't include the browser starting up.
	if err := chromedp.Run(ctx,
		chromedp.EmulateViewport(1280, 720, chromedp.EmulateScale(2)),
	); err != nil {
		return captureResult{}, fmt.Errorf("failed to start Chrome: %w", err)
	}

	var (
		screenshot   []byte
		responseTime time.Duration
		loadEventEnd float64
	)
	start := time.Now()

	if err := chromedp.Run(ctx,
		chromedp.Navigate(siteURL),
		chromedp.WaitReady("body", chromedp.ByQuery),
		chromedp.ActionFunc(func(context.Context) error {
			responseTime = time.Since(start)
			return nil
		}),
		chromedp.Evaluate(loadTimeScript, &loadEventEnd),
		chromedp.ActionFunc(func(context.Context) error {
			if loadEventEnd > 0 {
				responseTime = time.Duration(loadEventEnd * float64(time.Millisecond))
			}
			return nil
		}),
		// Pages fill in images and news after they report ready, so give them
		// a moment before the screenshot.
		chromedp.Sleep(screenshotSettle),
		chromedp.CaptureScreenshot(&screenshot),
	); err != nil {
		return captureResult{}, fmt.Errorf("failed to capture URL in Chrome: %w", err)
	}

	result := captureResult{
		responseTime: responseTime,
		screenshot:   screenshot,
	}

	if recordVideo {
		mp4, err := recordScroll(ctx)
		if err != nil {
			log.Printf("scroll video skipped: %v", err)
		}
		result.mp4 = mp4
	}

	return result, nil
}

// withCORS allows the React frontend to send requests to this backend.
func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		log.Printf("%s %s ", r.Method, r.URL.Path)

		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}
