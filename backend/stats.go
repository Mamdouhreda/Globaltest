package main

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

// Daily counts of each step on the way from a visit to paying, for seeing
// where people stop. They are bare totals per day: nothing about who did what
// is stored. Each is a row "stats#<date>#<event>" in the rate-limit table
// with a "count", kept for statsLifetime.
//
// Counting must never get in a visitor's way: countEvent waits at most
// statsTimeout and only logs a failure.
const (
	// A test started from a country.
	statTestStarted = "test_started"
	// A test used the one free test from a paid country.
	statFreeTryUsed = "free_try_used"
	// Refused a country that needs the day pass or Pro: the free try was used.
	statPassNeeded = "pass_needed"
	// Refused: today's free tests (the visitor's own, or everyone's) were used up.
	statDailyLimitHit = "daily_limit_hit"
	// Refused a scroll video, which is Pro only.
	statVideoProOnly = "video_pro_only"
	// A test's outcome, when the visitor's page first sees it.
	statTestOK      = "test_ok"
	statTestBlocked = "test_blocked"
	statTestError   = "test_error"
	// A test not run because the site had just blocked the same one twice: the
	// visitor was shown that answer again (repeatblock.go).
	statBlockRepeat = "block_repeat"
	// A Stripe checkout was opened, and one was paid.
	statCheckoutStarted = "checkout_started"
	statPaid            = "paid"
	// The $1.99 day pass (pass.go). Opening the payment form counts once per
	// visitor (firstPassCheckout), so this is people, not presses.
	statPassCheckoutStarted = "pass_checkout_started"
	statPassPaid            = "pass_paid"
)

// browserStats are the events the browser may count through POST /event,
// for what the backend can't see.
var browserStats = map[string]bool{
	// A link to the pricing page was clicked.
	"pricing_click": true,
	// The pricing page's "Get Pro" button was pressed.
	"get_pro_click": true,
	// A "Browse it live" link under a result was clicked.
	"live_click": true,
	// The $1.99 offer after a paid country's result came into view. Sent once
	// per page visit, so it counts people more than tests.
	"offer_seen": true,
	// The "See it from <country>" button under a blocked result was pressed.
	"home_country_click": true,
}

const (
	// Long enough for a cold Lambda's first DynamoDB connection, which took
	// over 300ms in production and lost the count; a warm one takes a few ms.
	statsTimeout  = 1500 * time.Millisecond
	statsLifetime = 400 * 24 * time.Hour
	// How long a visitor who opened the pass's payment form isn't counted again.
	passCheckoutMemory = 30 * 24 * time.Hour
)

// countEvent adds one to today's count of event. It is detached from the
// request, so a visitor who leaves doesn't cancel it, and bounded by
// statsTimeout, so a slow DynamoDB never holds a response up for long.
func countEvent(ctx context.Context, event string) {
	table := os.Getenv("RATE_LIMIT_TABLE")
	if table == "" {
		return
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), statsTimeout)
	defer cancel()

	client, err := dynamoClient(ctx)
	if err != nil {
		log.Printf("stats: %s: %v", event, err)
		return
	}
	now := time.Now().UTC()
	_, err = client.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName: aws.String(table),
		Key: map[string]types.AttributeValue{
			"id": &types.AttributeValueMemberS{Value: "stats#" + now.Format(time.DateOnly) + "#" + event},
		},
		UpdateExpression: aws.String("ADD #count :one SET expiresAt = :expires"),
		ExpressionAttributeNames: map[string]string{
			"#count": "count",
		},
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":one":     &types.AttributeValueMemberN{Value: "1"},
			":expires": &types.AttributeValueMemberN{Value: strconv.FormatInt(now.Add(statsLifetime).Unix(), 10)},
		},
	})
	if err != nil {
		log.Printf("stats: %s: %v", event, err)
	}
}

// countingOff reports whether the browser asked not to be counted. The owner's
// own devices do (countOff in frontend/src/account.tsx), so the totals show
// visitors.
func countingOff(r *http.Request) bool {
	return r.URL.Query().Get("count") == "off"
}

// countCheckout counts a checkout being opened, unless countingOff. A payment
// is always counted.
func countCheckout(r *http.Request, event string) {
	if !countingOff(r) {
		countEvent(r.Context(), event)
	}
}

// firstPassCheckout reports whether userID, an account or a pass key, hasn't
// opened the pass's payment form in the last passCheckoutMemory. Someone who
// presses three locked countries is still one visitor deciding. If DynamoDB
// can't say, the visitor counts.
func firstPassCheckout(ctx context.Context, userID string) bool {
	table := os.Getenv("RATE_LIMIT_TABLE")
	if table == "" {
		return true
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), statsTimeout)
	defer cancel()
	client, err := dynamoClient(ctx)
	if err != nil {
		log.Printf("stats: %v", err)
		return true
	}
	first, err := takeFromCounter(ctx, client, table, dailyCounter{key: "checkout#" + userID, limit: 1}, time.Now().Add(passCheckoutMemory))
	if err != nil {
		log.Printf("stats: %v", err)
		return true
	}
	return first
}

// receiveEvent counts a click the browser reports, from browserStats. The
// browser sends it with sendBeacon and never reads the answer, so this always
// answers 204 and quietly ignores anything it doesn't know.
func receiveEvent(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 512)).Decode(&body); err == nil && browserStats[body.Name] {
		countEvent(r.Context(), body.Name)
	}
	w.WriteHeader(http.StatusNoContent)
}

// resultStat names the count for a finished test's outcome.
func resultStat(res resultResponse) string {
	switch {
	case res.Status == "error":
		return statTestError
	case res.Blocked:
		return statTestBlocked
	default:
		return statTestOK
	}
}
