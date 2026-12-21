package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"strconv"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/stripe/stripe-go/v84"
)

// The account page (frontend/account.html) shows the signed-in user's plan,
// when it renews or ends, and how many Pro tests they've used this billing month.
//
// Cancelling here never ends Pro straight away: it tells Stripe to stop
// renewing (cancel_at_period_end), so the subscription stays active, and
// isPro stays true, until the month already paid for runs out. Stripe then
// sends customer.subscription.deleted, the webhook saves "canceled", and the
// next test gets free limits. Resuming before then undoes the cancellation.

// accountDetails is the JSON the account page reads.
type accountDetails struct {
	Plan   string `json:"plan"`
	Status string `json:"status,omitempty"`
	// PeriodEnd is when the paid-for month ends (Unix seconds): the next
	// renewal, or the day Pro stops if EndsAt is set.
	PeriodEnd int64 `json:"periodEnd,omitempty"`
	// EndsAt is when a cancelled subscription stops (Unix seconds); 0 while it
	// renews as normal.
	EndsAt     int64 `json:"endsAt,omitempty"`
	TestsUsed  int   `json:"testsUsed"`
	TestsLimit int   `json:"testsLimit,omitempty"`
	// HasBilling is whether there's a Stripe customer to open the portal for.
	HasBilling bool `json:"hasBilling"`
	// PassUntil is when a running day pass ends (Unix seconds); plan is then
	// "pass".
	PassUntil int64 `json:"passUntil,omitempty"`
}

func receiveAccount(w http.ResponseWriter, r *http.Request) {
	userID := requireUser(w, r)
	if userID == "" {
		return
	}
	details, err := buildAccountDetails(r.Context(), userID, nil)
	if err != nil {
		log.Printf("account: %v", err)
		http.Error(w, "Couldn't load your account. Try again in a moment.", http.StatusServiceUnavailable)
		return
	}
	writeJSON(w, details)
}

// receiveCancel stops the subscription renewing. Pro carries on until the end
// of the current period.
func receiveCancel(w http.ResponseWriter, r *http.Request) {
	changeRenewal(w, r, true)
}

// receiveResume undoes a cancellation that hasn't taken effect yet.
func receiveResume(w http.ResponseWriter, r *http.Request) {
	changeRenewal(w, r, false)
}

func changeRenewal(w http.ResponseWriter, r *http.Request, cancel bool) {
	userID := requireUser(w, r)
	if userID == "" {
		return
	}
	ctx := r.Context()
	a, err := loadAccount(ctx, userID)
	if err != nil {
		log.Printf("account: %v", err)
		http.Error(w, "Couldn't load your account. Try again in a moment.", http.StatusServiceUnavailable)
		return
	}
	if !a.isPro() || a.SubscriptionID == "" {
		http.Error(w, "You don't have an active Pro subscription.", http.StatusConflict)
		return
	}
	sc, err := stripeClient()
	if err != nil {
		log.Printf("account: %v", err)
		http.Error(w, "Couldn't reach billing. Try again in a moment.", http.StatusServiceUnavailable)
		return
	}

	params := &stripe.SubscriptionUpdateParams{CancelAtPeriodEnd: stripe.Bool(cancel)}
	if !cancel {
		// A cancellation made in the Customer Portal can be stored as a
		// cancel_at date instead of cancel_at_period_end; clear that too.
		params.AddExtra("cancel_at", "")
	}
	subscription, err := sc.V1Subscriptions.Update(ctx, a.SubscriptionID, params)
	if err != nil {
		log.Printf("account: updating %s: %v", a.SubscriptionID, err)
		http.Error(w, "Couldn't update your subscription. Try again in a moment.", http.StatusBadGateway)
		return
	}
	log.Printf("stripe: user %s set subscription %s to cancel=%t", userID, subscription.ID, cancel)

	details, err := buildAccountDetails(ctx, userID, subscription)
	if err != nil {
		log.Printf("account: %v", err)
		http.Error(w, "Your subscription was updated, but the page couldn't refresh. Reload it.", http.StatusServiceUnavailable)
		return
	}
	writeJSON(w, details)
}

// buildAccountDetails reads the plan from USERS_TABLE and, for Pro, the
// renewal dates from Stripe and the month's usage from RATE_LIMIT_TABLE.
// subscription can be passed in when the caller has just fetched it.
func buildAccountDetails(ctx context.Context, userID string, subscription *stripe.Subscription) (accountDetails, error) {
	a, err := loadAccount(ctx, userID)
	if err != nil {
		return accountDetails{}, err
	}
	details := accountDetails{Plan: "free", Status: a.SubscriptionStatus, HasBilling: a.StripeCustomerID != ""}
	if !a.isPro() {
		if !a.hasPass(time.Now()) {
			return details, nil
		}
		details.Plan, details.PassUntil, details.TestsLimit = "pass", a.PassUntil, passTests
		details.TestsUsed, err = readCounter(ctx, passCounter(a).key)
		return details, err
	}
	details.Plan = "pro"

	if subscription == nil && a.SubscriptionID != "" {
		sc, err := stripeClient()
		if err != nil {
			return accountDetails{}, err
		}
		subscription, err = sc.V1Subscriptions.Retrieve(ctx, a.SubscriptionID, nil)
		if err != nil {
			return accountDetails{}, err
		}
	}
	if subscription != nil {
		details.Status = string(subscription.Status)
		details.PeriodEnd, details.EndsAt = renewalDates(subscription)
		// Count against the billing month Stripe reports now, even if the
		// webhook saving it hasn't arrived yet.
		if start, end := billingPeriod(subscription); start > 0 {
			a.PeriodStart, a.PeriodEnd = start, end
		}
	}

	now := time.Now().UTC()
	counter, err := proMonthlyCounter(a, now)
	if err != nil {
		return accountDetails{}, err
	}
	details.TestsLimit = counter.limit
	details.TestsUsed, err = readCounter(ctx, counter.key)
	if err != nil {
		return accountDetails{}, err
	}
	return details, nil
}

// renewalDates returns when the current period ends and, if the subscription
// is set to stop, when it stops.
func renewalDates(s *stripe.Subscription) (periodEnd, endsAt int64) {
	_, periodEnd = billingPeriod(s)
	switch {
	case s.CancelAt > 0:
		endsAt = s.CancelAt
	case s.CancelAtPeriodEnd:
		endsAt = periodEnd
	}
	return periodEnd, endsAt
}

// readCounter returns how many tests a rate-limit counter has counted.
func readCounter(ctx context.Context, key string) (int, error) {
	table := os.Getenv("RATE_LIMIT_TABLE")
	if table == "" {
		return 0, nil
	}
	client, err := dynamoClient(ctx)
	if err != nil {
		return 0, err
	}
	out, err := client.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(table),
		Key:       map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: key}},
	})
	if err != nil {
		return 0, err
	}
	v, ok := out.Item["tests"].(*types.AttributeValueMemberN)
	if !ok {
		return 0, nil
	}
	return strconv.Atoi(v.Value)
}
