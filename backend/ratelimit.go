package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/netip"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

const turnstileVerifyURL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

// turnstileTimeout leaves room in the Lambda's 10s limit for the counters and
// RunTask that follow the check.
const turnstileTimeout = 3 * time.Second

// counterLifetime is how long a counter row outlives its day before
// DynamoDB's TTL removes it.
const counterLifetime = 48 * time.Hour

const (
	userLimitMessage   = "You've used today's free tests. Try again tomorrow."
	globalLimitMessage = "All of today's free tests have been used. Try again tomorrow."

	botCheckFailedMessage = "The bot check didn't pass. Refresh the page and try again."
)

// dailyCounter is one limit a test has to pass.
type dailyCounter struct {
	key     string
	limit   int
	message string
	// status is the HTTP status for a refusal: 429 unless set.
	status int
	// expires overrides when the counter's row is removed, for one that has
	// to outlive the day.
	expires time.Time
}

// proTrialLifetime is how long an address's free test from a Pro country
// stays used.
const proTrialLifetime = 365 * 24 * time.Hour

// allowTest decides whether a Fargate test may start, and writes the error
// response if it may not. A test costs money, so anything going wrong here
// refuses the test instead of letting it through. When it allows one, refund
// gives the test back, for a caller whose test then fails to start.
//
// A signed-in Pro user may test from any region, with video, up to their
// monthly allowance. Everyone else gets the free regions without video, under
// the daily per-address limits, plus one test ever from a Pro region per
// address, so search visitors can see the country they came for.
func allowTest(w http.ResponseWriter, r *http.Request, token, region string, video bool) (refund func(), ok bool) {
	ctx := r.Context()

	ip, err := clientIP(r.RemoteAddr)
	if err != nil {
		log.Printf("rate limit: %v", err)
		http.Error(w, "couldn't identify the client", http.StatusInternalServerError)
		return nil, false
	}

	pro := false
	var a account
	userID, err := signedInUser(r)
	switch {
	case errors.Is(err, errSignedOut):
	case err != nil:
		log.Printf("auth: %v", err)
		http.Error(w, signInExpiredMessage, http.StatusUnauthorized)
		return nil, false
	default:
		a, err = loadAccount(ctx, userID)
		if err != nil {
			log.Printf("rate limit: loading account: %v", err)
			http.Error(w, "rate limiting is unavailable", http.StatusServiceUnavailable)
			return nil, false
		}
		pro = a.isPro()
	}

	// Checked before the bot check so a refused test doesn't use up the pass.
	trial := false
	if !pro {
		trial = !freeRegions[region]
		if video {
			http.Error(w, proOnlyVideoMessage, http.StatusForbidden)
			return nil, false
		}
	}

	// Left empty, the bot check is off: there are no Turnstile keys yet, or
	// this is local dev. A raw token also passes, for one test, since that's
	// what a page loaded before bot passes existed still sends.
	if secret := os.Getenv("TURNSTILE_SECRET_KEY"); secret != "" && !validBotPass(secret, token, ip, time.Now()) {
		human, err := verifyTurnstile(ctx, turnstileVerifyURL, secret, token, ip)
		if err != nil {
			log.Printf("turnstile: %v", err)
			http.Error(w, "couldn't run the bot check", http.StatusBadGateway)
			return nil, false
		}
		if !human {
			http.Error(w, botCheckFailedMessage, http.StatusForbidden)
			return nil, false
		}
	}

	table := os.Getenv("RATE_LIMIT_TABLE")
	if table == "" {
		// Only local dev runs without the table; on Lambda it's a broken deploy.
		if os.Getenv("AWS_LAMBDA_RUNTIME_API") == "" {
			return func() {}, true
		}
		log.Print("rate limit: RATE_LIMIT_TABLE is not set")
		http.Error(w, "rate limiting is unavailable", http.StatusServiceUnavailable)
		return nil, false
	}

	now := time.Now().UTC()

	// Pro tests come out of the user's own monthly allowance, so free traffic
	// filling the global cap never blocks someone who pays.
	var counters []dailyCounter
	expires := now.Add(counterLifetime)
	if pro {
		var counter dailyCounter
		counter, err = proMonthlyCounter(a, now)
		counters = []dailyCounter{counter}
		expires = now.AddDate(0, 2, 0)
	} else {
		counters, err = loadDailyCounters(ip, now)
		if trial {
			counters = append([]dailyCounter{proTrialCounter(ip, region, now)}, counters...)
		}
	}
	if err != nil {
		log.Printf("rate limit: %v", err)
		http.Error(w, "rate limiting is unavailable", http.StatusServiceUnavailable)
		return nil, false
	}

	client, err := dynamoClient(ctx)
	if err != nil {
		log.Printf("rate limit: %v", err)
		http.Error(w, "rate limiting is unavailable", http.StatusServiceUnavailable)
		return nil, false
	}

	// A request turned away by one counter gives back what it took from the
	// ones before, so a refused test never uses up anyone's allowance.
	var taken []dailyCounter
	for _, counter := range counters {
		counterExpires := expires
		if !counter.expires.IsZero() {
			counterExpires = counter.expires
		}
		allowed, err := takeFromCounter(ctx, client, table, counter, counterExpires)
		if err != nil {
			log.Printf("rate limit: %s: %v", counter.key, err)
			refundCounters(client, table, taken)
			http.Error(w, "rate limiting is unavailable", http.StatusServiceUnavailable)
			return nil, false
		}
		if !allowed {
			refundCounters(client, table, taken)
			if counter.message == globalLimitMessage {
				log.Printf("rate limit: global daily cap of %d reached", counter.limit)
			}
			status := http.StatusTooManyRequests
			if counter.status != 0 {
				status = counter.status
			}
			if !pro && status == http.StatusTooManyRequests {
				w.Header().Set("Retry-After", strconv.Itoa(secondsUntilTomorrow(now)))
			}
			http.Error(w, counter.message, status)
			return nil, false
		}
		taken = append(taken, counter)
	}
	return func() { refundCounters(client, table, taken) }, true
}

// clientIP parses the address API Gateway saw the connection come from. On
// Lambda, RemoteAddr is a bare IP from the request context; a local server
// adds a port. X-Forwarded-For isn't used because a client can write to it.
func clientIP(remoteAddr string) (netip.Addr, error) {
	if addrPort, err := netip.ParseAddrPort(remoteAddr); err == nil {
		return addrPort.Addr().Unmap(), nil
	}
	addr, err := netip.ParseAddr(remoteAddr)
	if err != nil {
		return netip.Addr{}, fmt.Errorf("invalid client address %q: %w", remoteAddr, err)
	}
	return addr.Unmap(), nil
}

func loadDailyCounters(ip netip.Addr, now time.Time) ([]dailyCounter, error) {
	perIP, err := limitFromEnv("RATE_LIMIT_PER_IP")
	if err != nil {
		return nil, err
	}
	perRange, err := limitFromEnv("RATE_LIMIT_PER_RANGE")
	if err != nil {
		return nil, err
	}
	global, err := limitFromEnv("RATE_LIMIT_GLOBAL")
	if err != nil {
		return nil, err
	}
	return dailyCounters(ip, now, perIP, perRange, global), nil
}

func limitFromEnv(name string) (int, error) {
	limit, err := strconv.Atoi(os.Getenv(name))
	if err != nil {
		return 0, fmt.Errorf("%s: %w", name, err)
	}
	return limit, nil
}

// dailyCounters lists the counters a test takes from, in the order they're
// checked. The shared global counter comes last so a request blocked by its
// own limit doesn't use up the pool everyone else depends on.
//
// One IPv6 customer usually holds a whole /64, so that's what counts as one
// address, and a /48 is the matching "range" to an IPv4 /24.
func dailyCounters(ip netip.Addr, now time.Time, perIP, perRange, global int) []dailyCounter {
	day := now.Format("2006-01-02")

	address, network := netip.PrefixFrom(ip, 32), netip.PrefixFrom(ip, 24)
	if ip.Is6() {
		address, network = netip.PrefixFrom(ip, 64), netip.PrefixFrom(ip, 48)
	}

	return []dailyCounter{
		{key: "ip#" + address.Masked().String() + "#" + day, limit: perIP, message: userLimitMessage},
		{key: "net#" + network.Masked().String() + "#" + day, limit: perRange, message: userLimitMessage},
		{key: "global#" + day, limit: global, message: globalLimitMessage},
	}
}

// proTrialCounter allows one test from a Pro region per address, ever (well,
// for a year). It comes first, so a used trial is refused before it touches
// the daily counters, and it's checked atomically like the rest, so picking
// several Pro countries at once still starts only one.
func proTrialCounter(ip netip.Addr, region string, now time.Time) dailyCounter {
	address := netip.PrefixFrom(ip, 32)
	if ip.Is6() {
		address = netip.PrefixFrom(ip, 64)
	}
	return dailyCounter{
		key:     "trial#" + address.Masked().String(),
		limit:   1,
		message: proTrialUsedMessage(region),
		status:  http.StatusForbidden,
		expires: now.Add(proTrialLifetime),
	}
}

// takeFromCounter counts one test against the counter, unless it's already at
// its limit. Doing both in one conditional update keeps parallel requests from
// slipping past the limit.
func takeFromCounter(ctx context.Context, client *dynamodb.Client, table string, counter dailyCounter, expires time.Time) (bool, error) {
	_, err := client.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName: aws.String(table),
		Key: map[string]types.AttributeValue{
			"id": &types.AttributeValueMemberS{Value: counter.key},
		},
		UpdateExpression:    aws.String("ADD tests :one SET expiresAt = :expires"),
		ConditionExpression: aws.String("attribute_not_exists(tests) OR tests < :limit"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":one":     &types.AttributeValueMemberN{Value: "1"},
			":limit":   &types.AttributeValueMemberN{Value: strconv.Itoa(counter.limit)},
			":expires": &types.AttributeValueMemberN{Value: strconv.FormatInt(expires.Unix(), 10)},
		},
	})
	if err != nil {
		var limitReached *types.ConditionalCheckFailedException
		if errors.As(err, &limitReached) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// refundCounters gives back one test to each counter: for a test that was
// counted but then refused by a later counter, or that never started. It runs
// on its own short deadline so a cancelled request still gets its refund, and
// a failure is only logged, since the counters reset on their own.
func refundCounters(client *dynamodb.Client, table string, counters []dailyCounter) {
	if len(counters) == 0 {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	for _, counter := range counters {
		_, err := client.UpdateItem(ctx, &dynamodb.UpdateItemInput{
			TableName: aws.String(table),
			Key: map[string]types.AttributeValue{
				"id": &types.AttributeValueMemberS{Value: counter.key},
			},
			UpdateExpression:    aws.String("ADD tests :minusOne"),
			ConditionExpression: aws.String("tests > :zero"),
			ExpressionAttributeValues: map[string]types.AttributeValue{
				":minusOne": &types.AttributeValueMemberN{Value: "-1"},
				":zero":     &types.AttributeValueMemberN{Value: "0"},
			},
		})
		if err != nil {
			log.Printf("rate limit: refunding %s: %v", counter.key, err)
		}
	}
}

// secondsUntilTomorrow is when the daily counters reset, at midnight UTC.
func secondsUntilTomorrow(now time.Time) int {
	tomorrow := time.Date(now.Year(), now.Month(), now.Day()+1, 0, 0, 0, 0, time.UTC)
	return int(tomorrow.Sub(now).Seconds())
}

// verifyTurnstile asks Cloudflare whether a token from the frontend's widget
// is genuine. Each token only passes once.
func verifyTurnstile(ctx context.Context, verifyURL, secret, token string, ip netip.Addr) (bool, error) {
	if token == "" {
		return false, nil
	}

	ctx, cancel := context.WithTimeout(ctx, turnstileTimeout)
	defer cancel()

	form := url.Values{"secret": {secret}, "response": {token}, "remoteip": {ip.String()}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, verifyURL, strings.NewReader(form.Encode()))
	if err != nil {
		return false, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return false, err
	}
	defer resp.Body.Close()

	var result struct {
		Success bool `json:"success"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return false, err
	}
	return result.Success, nil
}
