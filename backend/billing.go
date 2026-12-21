package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/stripe/stripe-go/v84"
	"github.com/stripe/stripe-go/v84/webhook"
)

// Pro is a Stripe subscription. Someone signs in with Clerk, pays through
// Stripe Checkout, and Stripe's webhook tells this backend, which records the
// subscription's status against their Clerk user ID in USERS_TABLE. Each test
// then reads that row to pick Pro or free limits. Cancelling and card changes
// happen in Stripe's Customer Portal, which sends the same webhooks.
//
// Settings: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_ID (the
// monthly Pro price), SITE_URL (where Stripe sends people back to), USERS_TABLE
// and RATE_LIMIT_PRO_MONTHLY.

// freeRegions are the countries anyone can test from without Pro. Keep in
// step with the Free plan on the pricing page.
var freeRegions = map[string]bool{"us": true, "uk": true}

var regionNames = map[string]string{
	"uk": "the UK", "us": "the US", "germany": "Germany", "australia": "Australia",
	"ireland": "Ireland", "india": "India", "brazil": "Brazil",
	"canada": "Canada", "france": "France", "sweden": "Sweden", "japan": "Japan",
	"southkorea": "South Korea", "singapore": "Singapore",
	"switzerland": "Switzerland", "italy": "Italy", "spain": "Spain",
	"southafrica": "South Africa", "hongkong": "Hong Kong",
	"taiwan": "Taiwan", "indonesia": "Indonesia", "malaysia": "Malaysia",
	"thailand": "Thailand", "newzealand": "New Zealand", "mexico": "Mexico",
}

const (
	proOnlyVideoMessage  = "Video is part of Pro. See testglobally.com/pricing."
	proLimitMessage      = "You've used this month's Pro tests. They reset when your plan renews."
	signInExpiredMessage = "Your sign-in has expired. Refresh the page and try again."
)

// accountNeededMessage refuses a signed-out visitor a test from another
// country: those need a free account, which gets proTrialsSignedIn a month.
// accountTrialsUsedMessage refuses a free account once the month's are used.
// The page keys on their wording: "free account" means signed out (offer the
// sign-up), and "this month's" with "free test" means the free tests are gone
// (offer Pro).
func accountNeededMessage(region string) string {
	name := regionNames[region]
	if name == "" {
		name = "other countries"
	}
	return fmt.Sprintf("Testing from %s needs a free account: %d free tests a month from any country, no card. Or get Pro for every country.",
		name, proTrialsSignedIn)
}

func accountTrialsUsedMessage(now time.Time) string {
	return fmt.Sprintf("You've used this month's %d free tests from other countries. They come back on %s, or get Pro for every country.",
		proTrialsSignedIn, trialsResetDate(now))
}

// trialsResetDate is when the month's free tests come back: "1 January".
func trialsResetDate(now time.Time) string {
	return time.Date(now.Year(), now.Month()+1, 1, 0, 0, 0, 0, time.UTC).Format("2 January")
}

var (
	dynamoOnce   sync.Once
	dynamoShared *dynamodb.Client
	dynamoErr    error
)

func dynamoClient(ctx context.Context) (*dynamodb.Client, error) {
	dynamoOnce.Do(func() {
		cfg, err := config.LoadDefaultConfig(ctx)
		if err != nil {
			dynamoErr = err
			return
		}
		dynamoShared = dynamodb.NewFromConfig(cfg)
	})
	return dynamoShared, dynamoErr
}

func stripeClient() (*stripe.Client, error) {
	key := os.Getenv("STRIPE_SECRET_KEY")
	if key == "" {
		return nil, errors.New("STRIPE_SECRET_KEY is not set")
	}
	return stripe.NewClient(key), nil
}

// account is one row of USERS_TABLE.
type account struct {
	UserID             string
	StripeCustomerID   string
	SubscriptionID     string
	SubscriptionStatus string
	// The billing month Stripe last told us about (Unix seconds). Pro tests
	// are counted per billing month, from the day they paid.
	PeriodStart int64
	PeriodEnd   int64
	// A day pass (pass.go): when the latest one started and when it runs out
	// (Unix seconds). Zero for someone who never bought one.
	PassStart int64
	PassUntil int64
}

// isPro counts a failed renewal (past_due) as still Pro while Stripe retries
// the card, so one declined payment doesn't cut someone off mid-month.
func (a account) isPro() bool {
	switch stripe.SubscriptionStatus(a.SubscriptionStatus) {
	case stripe.SubscriptionStatusActive, stripe.SubscriptionStatusTrialing, stripe.SubscriptionStatusPastDue:
		return true
	}
	return false
}

// loadAccount returns the user's row, or an empty free account if they've
// never paid.
func loadAccount(ctx context.Context, userID string) (account, error) {
	table := os.Getenv("USERS_TABLE")
	if table == "" {
		return account{UserID: userID}, nil
	}
	client, err := dynamoClient(ctx)
	if err != nil {
		return account{}, err
	}
	out, err := client.GetItem(ctx, &dynamodb.GetItemInput{
		TableName:      aws.String(table),
		Key:            map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: userID}},
		ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		return account{}, err
	}
	a := account{UserID: userID}
	if v, ok := out.Item["stripeCustomerId"].(*types.AttributeValueMemberS); ok {
		a.StripeCustomerID = v.Value
	}
	if v, ok := out.Item["subscriptionId"].(*types.AttributeValueMemberS); ok {
		a.SubscriptionID = v.Value
	}
	if v, ok := out.Item["subscriptionStatus"].(*types.AttributeValueMemberS); ok {
		a.SubscriptionStatus = v.Value
	}
	if v, ok := out.Item["periodStart"].(*types.AttributeValueMemberN); ok {
		a.PeriodStart, _ = strconv.ParseInt(v.Value, 10, 64)
	}
	if v, ok := out.Item["periodEnd"].(*types.AttributeValueMemberN); ok {
		a.PeriodEnd, _ = strconv.ParseInt(v.Value, 10, 64)
	}
	if v, ok := out.Item["passStart"].(*types.AttributeValueMemberN); ok {
		a.PassStart, _ = strconv.ParseInt(v.Value, 10, 64)
	}
	if v, ok := out.Item["passUntil"].(*types.AttributeValueMemberN); ok {
		a.PassUntil, _ = strconv.ParseInt(v.Value, 10, 64)
	}
	return a, nil
}

// saveSubscription records the user's Stripe customer, the subscription's
// current status and its current billing month.
func saveSubscription(ctx context.Context, userID, customerID, subscriptionID, status string, periodStart, periodEnd int64) error {
	table := os.Getenv("USERS_TABLE")
	if table == "" {
		return errors.New("USERS_TABLE is not set")
	}
	client, err := dynamoClient(ctx)
	if err != nil {
		return err
	}
	_, err = client.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName:        aws.String(table),
		Key:              map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: userID}},
		UpdateExpression: aws.String("SET stripeCustomerId = :customer, subscriptionId = :subscription, subscriptionStatus = :status, periodStart = :start, periodEnd = :end, updatedAt = :now"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":customer":     &types.AttributeValueMemberS{Value: customerID},
			":subscription": &types.AttributeValueMemberS{Value: subscriptionID},
			":status":       &types.AttributeValueMemberS{Value: status},
			":start":        &types.AttributeValueMemberN{Value: strconv.FormatInt(periodStart, 10)},
			":end":          &types.AttributeValueMemberN{Value: strconv.FormatInt(periodEnd, 10)},
			":now":          &types.AttributeValueMemberS{Value: time.Now().UTC().Format(time.RFC3339)},
		},
	})
	return err
}

// proMonthlyCounter is the Pro allowance, counted per billing month: from the
// day someone paid to the same day next month, starting again at each
// renewal.
func proMonthlyCounter(a account, now time.Time) (dailyCounter, error) {
	limit, err := limitFromEnv("RATE_LIMIT_PRO_MONTHLY")
	if err != nil {
		return dailyCounter{}, err
	}
	return dailyCounter{
		key:     "user#" + a.UserID + "#" + billingPeriodKey(a, now),
		limit:   limit,
		message: proLimitMessage,
	}, nil
}

// billingPeriodKey names the billing month that now falls in.
func billingPeriodKey(a account, now time.Time) string {
	start, end := a.PeriodStart, a.PeriodEnd
	if start == 0 {
		// Saved before billing months were recorded; the next webhook fills
		// them in. Until then, count by calendar month.
		return now.UTC().Format("2006-01")
	}
	// The renewal webhook can arrive a little after the month rolls over.
	// Each month starts where the last one ended, so step forward rather than
	// keep counting against the month that's over.
	for end > start && now.Unix() >= end {
		next := time.Unix(end, 0).UTC().AddDate(0, 1, 0).Unix()
		start, end = end, next
	}
	return "period#" + strconv.FormatInt(start, 10)
}

// siteURL is where Stripe sends the visitor back to: the site they came from,
// if it's one of CLERK_AUTHORIZED_PARTIES, so the same backend serves the
// site on any of its addresses. Otherwise SITE_URL.
func siteURL(r *http.Request) string {
	if origin := r.Header.Get("Origin"); origin != "" && slices.Contains(authorizedParties(), origin) {
		return origin
	}
	return os.Getenv("SITE_URL")
}

// requireUser writes a 401 and returns "" unless the request is signed in.
func requireUser(w http.ResponseWriter, r *http.Request) string {
	userID, err := signedInUser(r)
	if err != nil {
		if !errors.Is(err, errSignedOut) {
			log.Printf("auth: %v", err)
		}
		http.Error(w, "Sign in first.", http.StatusUnauthorized)
		return ""
	}
	return userID
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

// receiveMe tells the frontend whether the visitor is Pro, so it can show the
// right button and unlock the Pro countries.
func receiveMe(w http.ResponseWriter, r *http.Request) {
	userID := requireUser(w, r)
	if userID == "" {
		return
	}
	a, err := loadAccount(r.Context(), userID)
	if err != nil {
		log.Printf("me: %v", err)
		http.Error(w, "couldn't load your plan", http.StatusServiceUnavailable)
		return
	}
	if a.isPro() {
		writeJSON(w, map[string]any{"plan": "pro"})
		return
	}
	if now := time.Now().UTC(); a.hasPass(now) {
		used, err := readCounter(r.Context(), passCounter(a).key)
		if err != nil {
			log.Printf("me: pass: %v", err)
		}
		writeJSON(w, map[string]any{"plan": "pass", "passUntil": a.PassUntil, "passTestsLeft": max(0, passTests-used)})
		return
	}
	left, err := proTrialsLeft(r.Context(), userID, time.Now().UTC())
	if err != nil {
		// The page can still work out the rest; the test itself is what counts.
		log.Printf("me: trials: %v", err)
		left = 0
	}
	writeJSON(w, map[string]any{"plan": "free", "proTrialsLeft": left})
}

// receiveCheckout starts a Stripe Checkout for Pro and returns its URL. Someone
// who's already Pro gets the Customer Portal instead, so they can't end up with
// two subscriptions.
func receiveCheckout(w http.ResponseWriter, r *http.Request) {
	userID := requireUser(w, r)
	if userID == "" {
		return
	}
	ctx := r.Context()
	a, err := loadAccount(ctx, userID)
	if err != nil {
		log.Printf("checkout: %v", err)
		http.Error(w, "couldn't start checkout", http.StatusServiceUnavailable)
		return
	}
	if a.isPro() && a.StripeCustomerID != "" {
		receivePortalFor(w, r, a)
		return
	}

	sc, err := stripeClient()
	if err != nil {
		log.Printf("checkout: %v", err)
		http.Error(w, "couldn't start checkout", http.StatusServiceUnavailable)
		return
	}
	site := siteURL(r)
	params := &stripe.CheckoutSessionCreateParams{
		Mode:              stripe.String(string(stripe.CheckoutSessionModeSubscription)),
		LineItems:         []*stripe.CheckoutSessionCreateLineItemParams{{Price: stripe.String(os.Getenv("STRIPE_PRICE_ID")), Quantity: stripe.Int64(1)}},
		ClientReferenceID: stripe.String(userID),
		// On the subscription too, so its later webhooks name the user.
		SubscriptionData:    &stripe.CheckoutSessionCreateSubscriptionDataParams{Metadata: map[string]string{"userId": userID}},
		AllowPromotionCodes: stripe.Bool(true),
		SuccessURL:          stripe.String(site + "/?pro=welcome"),
		CancelURL:           stripe.String(site + "/pricing"),
	}
	// Someone who had Pro before keeps their Stripe customer, card and invoices.
	if a.StripeCustomerID != "" {
		params.Customer = stripe.String(a.StripeCustomerID)
	}
	session, err := sc.V1CheckoutSessions.Create(ctx, params)
	if err != nil {
		log.Printf("checkout: %v", err)
		http.Error(w, "couldn't start checkout", http.StatusBadGateway)
		return
	}
	countEvent(ctx, statCheckoutStarted)
	writeJSON(w, map[string]string{"url": session.URL})
}

// receivePortal returns a Stripe Customer Portal link, where a Pro user
// cancels, changes card or downloads invoices.
func receivePortal(w http.ResponseWriter, r *http.Request) {
	userID := requireUser(w, r)
	if userID == "" {
		return
	}
	a, err := loadAccount(r.Context(), userID)
	if err != nil {
		log.Printf("portal: %v", err)
		http.Error(w, "couldn't open billing", http.StatusServiceUnavailable)
		return
	}
	if a.StripeCustomerID == "" {
		http.Error(w, "You don't have a subscription yet.", http.StatusNotFound)
		return
	}
	receivePortalFor(w, r, a)
}

func receivePortalFor(w http.ResponseWriter, r *http.Request, a account) {
	sc, err := stripeClient()
	if err != nil {
		log.Printf("portal: %v", err)
		http.Error(w, "couldn't open billing", http.StatusServiceUnavailable)
		return
	}
	session, err := sc.V1BillingPortalSessions.Create(r.Context(), &stripe.BillingPortalSessionCreateParams{
		Customer:  stripe.String(a.StripeCustomerID),
		ReturnURL: stripe.String(siteURL(r) + "/pricing"),
	})
	if err != nil {
		log.Printf("portal: %v", err)
		http.Error(w, "couldn't open billing", http.StatusBadGateway)
		return
	}
	writeJSON(w, map[string]string{"url": session.URL})
}

// receiveStripeWebhook keeps USERS_TABLE in step with Stripe. Webhooks can
// arrive late or out of order, so instead of trusting the status inside the
// event it fetches the subscription's current state and saves that.
func receiveStripeWebhook(w http.ResponseWriter, r *http.Request) {
	payload, err := io.ReadAll(io.LimitReader(r.Body, 1<<16))
	if err != nil {
		http.Error(w, "couldn't read body", http.StatusBadRequest)
		return
	}
	// Only fields that are the same in every Stripe API version are read, so
	// the webhook's version doesn't have to match this library's.
	// The signature looks like "t=...,v1=...". On Lambda the API Gateway
	// adapter splits header values at commas, so join the parts back up.
	signature := strings.Join(r.Header.Values("Stripe-Signature"), ",")
	event, err := webhook.ConstructEventWithOptions(payload, signature, os.Getenv("STRIPE_WEBHOOK_SECRET"),
		webhook.ConstructEventOptions{IgnoreAPIVersionMismatch: true})
	if err != nil {
		log.Printf("stripe webhook: %v", err)
		http.Error(w, "bad signature", http.StatusBadRequest)
		return
	}

	var userID, subscriptionID string
	switch event.Type {
	case "checkout.session.completed":
		var session stripe.CheckoutSession
		if err := json.Unmarshal(event.Data.Raw, &session); err != nil {
			http.Error(w, "bad event", http.StatusBadRequest)
			return
		}
		if session.Mode == stripe.CheckoutSessionModePayment && session.Metadata["kind"] == passKind {
			if err := passPaid(r.Context(), session); err != nil {
				// A non-2xx makes Stripe retry the webhook later.
				log.Printf("stripe webhook: pass: %v", err)
				http.Error(w, "couldn't record pass", http.StatusInternalServerError)
				return
			}
			w.WriteHeader(http.StatusOK)
			return
		}
		if session.Mode != stripe.CheckoutSessionModeSubscription || session.Subscription == nil {
			w.WriteHeader(http.StatusOK)
			return
		}
		userID, subscriptionID = session.ClientReferenceID, session.Subscription.ID
	case "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted",
		"customer.subscription.paused", "customer.subscription.resumed":
		var subscription stripe.Subscription
		if err := json.Unmarshal(event.Data.Raw, &subscription); err != nil {
			http.Error(w, "bad event", http.StatusBadRequest)
			return
		}
		userID, subscriptionID = subscription.Metadata["userId"], subscription.ID
	default:
		w.WriteHeader(http.StatusOK)
		return
	}
	if userID == "" {
		log.Printf("stripe webhook: %s %s has no user", event.Type, subscriptionID)
		w.WriteHeader(http.StatusOK)
		return
	}

	if err := syncSubscription(r.Context(), userID, subscriptionID); err != nil {
		// A non-2xx makes Stripe retry the webhook later.
		log.Printf("stripe webhook: %s: %v", event.Type, err)
		http.Error(w, "couldn't record subscription", http.StatusInternalServerError)
		return
	}
	if event.Type == "checkout.session.completed" {
		countEvent(r.Context(), statPaid)
	}
	w.WriteHeader(http.StatusOK)
}

func syncSubscription(ctx context.Context, userID, subscriptionID string) error {
	sc, err := stripeClient()
	if err != nil {
		return err
	}
	subscription, err := sc.V1Subscriptions.Retrieve(ctx, subscriptionID, nil)
	if err != nil {
		return err
	}
	if subscription.Customer == nil {
		return fmt.Errorf("subscription %s has no customer", subscriptionID)
	}
	log.Printf("stripe: user %s subscription %s is %s", userID, subscriptionID, subscription.Status)
	periodStart, periodEnd := billingPeriod(subscription)
	return saveSubscription(ctx, userID, subscription.Customer.ID, subscription.ID, string(subscription.Status), periodStart, periodEnd)
}

// billingPeriod returns the subscription's current billing month. Since
// Stripe's 2025-03-31 API, it lives on each item.
func billingPeriod(s *stripe.Subscription) (start, end int64) {
	if s.Items == nil {
		return 0, 0
	}
	for _, item := range s.Items.Data {
		start = max(start, item.CurrentPeriodStart)
		end = max(end, item.CurrentPeriodEnd)
	}
	return start, end
}
