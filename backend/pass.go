package main

import (
	"context"
	"errors"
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

// The day pass is a one-off $1.99 payment for someone with one site to check
// once, for whom $9 a month is too much. For 48 hours it unlocks what Pro
// does (every country, video, live browsing), with its own smaller caps. It
// is a Stripe Checkout in payment mode, not a subscription: nothing renews.
// The webhook records passStart and passUntil on the user's row.

const (
	passPriceCents   = 199
	passLength       = 48 * time.Hour
	passTests        = 50
	passLiveSessions = 3
	passKind         = "day_pass"
)

const (
	passLimitMessage     = "You've used this pass's 50 tests. Get another $1.99 pass, or Pro for 1,000 a month."
	passLiveLimitMessage = "You've used this pass's 3 live sessions. Get another $1.99 pass for 3 more, or Pro on the pricing page for 12 live sessions a month."
)

// hasPass reports whether a day pass is running.
func (a account) hasPass(now time.Time) bool {
	return a.PassUntil > now.Unix()
}

// passCounter counts a pass's tests. Each pass has its own key, so a new one
// starts with all its tests.
func passCounter(a account) dailyCounter {
	return dailyCounter{
		key:     "user#" + a.UserID + "#pass#" + strconv.FormatInt(a.PassStart, 10),
		limit:   passTests,
		message: passLimitMessage,
		expires: time.Unix(a.PassUntil, 0).Add(48 * time.Hour),
	}
}

func passLiveCounter(a account) dailyCounter {
	return dailyCounter{
		key:     "live#user#" + a.UserID + "#pass#" + strconv.FormatInt(a.PassStart, 10),
		limit:   passLiveSessions,
		message: passLiveLimitMessage,
		expires: time.Unix(a.PassUntil, 0).Add(48 * time.Hour),
	}
}

// passWindow is when a pass bought now runs: from now, for passLength, plus
// whatever is left of a pass still running, so buying early loses nothing.
func passWindow(a account, now time.Time) (start, until int64) {
	from := now
	if a.hasPass(now) {
		from = time.Unix(a.PassUntil, 0)
	}
	return now.Unix(), from.Add(passLength).Unix()
}

// receivePassCheckout starts a Stripe Checkout for one day pass. Someone
// signed out needs no account: they get a new pass key, which the page keeps
// and the pass is recorded under (passHolder). A pass key already held buys
// another 48 hours on the same key.
//
// With ?ui=embedded the answer is a client secret for the payment pop-up on
// the site (frontend/src/pay-dialog.tsx); otherwise it's Stripe's page.
func receivePassCheckout(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	userID, err := passHolder(r)
	passKey := ""
	switch {
	case errors.Is(err, errSignedOut):
		passKey, err = newPassKey()
		if err != nil {
			log.Printf("pass checkout: %v", err)
			http.Error(w, "couldn't start checkout", http.StatusServiceUnavailable)
			return
		}
		userID, _ = guestUserID(passKey)
	case err != nil:
		log.Printf("auth: %v", err)
		http.Error(w, signInExpiredMessage, http.StatusUnauthorized)
		return
	}
	a, err := loadAccount(ctx, userID)
	if err != nil {
		log.Printf("pass checkout: %v", err)
		http.Error(w, "couldn't start checkout", http.StatusServiceUnavailable)
		return
	}
	if a.isPro() {
		http.Error(w, "You're on Pro already, which covers everything a pass does.", http.StatusConflict)
		return
	}
	sc, err := stripeClient()
	if err != nil {
		log.Printf("pass checkout: %v", err)
		http.Error(w, "couldn't start checkout", http.StatusServiceUnavailable)
		return
	}
	site := siteURL(r)
	params := &stripe.CheckoutSessionCreateParams{
		Mode: stripe.String(string(stripe.CheckoutSessionModePayment)),
		LineItems: []*stripe.CheckoutSessionCreateLineItemParams{{
			PriceData: &stripe.CheckoutSessionCreateLineItemPriceDataParams{
				Currency:   stripe.String(string(stripe.CurrencyUSD)),
				UnitAmount: stripe.Int64(passPriceCents),
				ProductData: &stripe.CheckoutSessionCreateLineItemPriceDataProductDataParams{
					Name:        stripe.String("TestGlobally 48-hour pass"),
					Description: stripe.String("Every country, video and live browsing for 48 hours. Up to 50 tests. One payment, nothing renews."),
				},
			},
			Quantity: stripe.Int64(1),
		}},
		// Cards (with Apple Pay and Google Pay) pay at once, so the pass can
		// start as soon as Checkout completes.
		PaymentMethodTypes: []*string{stripe.String("card")},
		ClientReferenceID:  stripe.String(userID),
		Metadata:           map[string]string{"kind": passKind, "userId": userID},
	}
	setPassCheckoutUI(params, site, r.URL.Query().Get("ui") == "embedded")
	if a.StripeCustomerID != "" {
		params.Customer = stripe.String(a.StripeCustomerID)
	}
	session, err := sc.V1CheckoutSessions.Create(ctx, params)
	if err != nil {
		// Looks must never cost a sale: try once more in Stripe's own.
		log.Printf("pass checkout: trying without branding: %v", err)
		params.BrandingSettings = nil
		session, err = sc.V1CheckoutSessions.Create(ctx, params)
	}
	if err != nil {
		log.Printf("pass checkout: %v", err)
		http.Error(w, "couldn't start checkout", http.StatusBadGateway)
		return
	}
	if !countingOff(r) && firstPassCheckout(ctx, userID) {
		countEvent(ctx, statPassCheckoutStarted)
	}
	response := map[string]string{"url": session.URL}
	if session.ClientSecret != "" {
		response = map[string]string{"clientSecret": session.ClientSecret}
	}
	if passKey != "" {
		response["passKey"] = passKey
	}
	writeJSON(w, response)
}

// checkoutBranding makes Stripe's payment form look like the site: its button
// colour, and on Stripe's own page its name and icon too. Stripe refuses those
// two on an embedded checkout, where the site is around the form anyway. The
// icon is always the live site's, since Stripe has to be able to fetch it.
func checkoutBranding(embedded bool) *stripe.CheckoutSessionCreateBrandingSettingsParams {
	branding := &stripe.CheckoutSessionCreateBrandingSettingsParams{ButtonColor: stripe.String("#d03011")}
	if !embedded {
		branding.DisplayName = stripe.String("TestGlobally")
		branding.Icon = &stripe.CheckoutSessionCreateBrandingSettingsIconParams{
			Type: stripe.String("url"),
			URL:  stripe.String("https://testglobally.com/apple-touch-icon.png"),
		}
	}
	return branding
}

// setPassCheckoutUI says where the payment happens and where it leads. Stripe
// refuses success and cancel URLs on an embedded checkout, and a return URL on
// its own page.
func setPassCheckoutUI(params *stripe.CheckoutSessionCreateParams, site string, embedded bool) {
	params.BrandingSettings = checkoutBranding(embedded)
	if embedded {
		params.UIMode = stripe.String(string(stripe.CheckoutSessionUIModeEmbedded))
		params.ReturnURL = stripe.String(site + "/?pass=welcome")
		return
	}
	params.SuccessURL = stripe.String(site + "/?pass=welcome")
	// Back to the test they were setting up, which offers the free countries
	// or the pass again.
	params.CancelURL = stripe.String(site + "/?pass=cancelled")
}

// passPaid handles a completed day-pass Checkout from the webhook.
func passPaid(ctx context.Context, session stripe.CheckoutSession) error {
	if session.PaymentStatus != stripe.CheckoutSessionPaymentStatusPaid {
		log.Printf("stripe: pass session %s is %s, not starting it", session.ID, session.PaymentStatus)
		return nil
	}
	userID := session.ClientReferenceID
	if userID == "" {
		userID = session.Metadata["userId"]
	}
	if userID == "" {
		log.Printf("stripe: pass session %s has no user", session.ID)
		return nil
	}
	// Kept for a guest, who has no account, so support can find their pass.
	email := ""
	if session.CustomerDetails != nil {
		email = session.CustomerDetails.Email
	}
	granted, err := grantPass(ctx, userID, session.ID, email, time.Now().UTC())
	if err != nil {
		return err
	}
	if granted {
		log.Printf("stripe: user %s bought a day pass (%s)", userID, session.ID)
		countEvent(ctx, statPassPaid)
	}
	return nil
}

// grantPass starts (or extends) the user's pass for one Checkout session.
// Stripe can send the same webhook more than once, so a session already
// counted is skipped: it reports false then.
func grantPass(ctx context.Context, userID, sessionID, email string, now time.Time) (bool, error) {
	table := os.Getenv("USERS_TABLE")
	if table == "" {
		return false, errors.New("USERS_TABLE is not set")
	}
	a, err := loadAccount(ctx, userID)
	if err != nil {
		return false, err
	}
	start, until := passWindow(a, now)
	client, err := dynamoClient(ctx)
	if err != nil {
		return false, err
	}
	update := "SET passStart = :start, passUntil = :until, passSession = :session, updatedAt = :now"
	values := map[string]types.AttributeValue{
		":start":   &types.AttributeValueMemberN{Value: strconv.FormatInt(start, 10)},
		":until":   &types.AttributeValueMemberN{Value: strconv.FormatInt(until, 10)},
		":session": &types.AttributeValueMemberS{Value: sessionID},
		":now":     &types.AttributeValueMemberS{Value: now.Format(time.RFC3339)},
	}
	if email != "" {
		update += ", passEmail = :email"
		values[":email"] = &types.AttributeValueMemberS{Value: email}
	}
	_, err = client.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName:                 aws.String(table),
		Key:                       map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: userID}},
		UpdateExpression:          aws.String(update),
		ConditionExpression:       aws.String("attribute_not_exists(passSession) OR passSession <> :session"),
		ExpressionAttributeValues: values,
	})
	var done *types.ConditionalCheckFailedException
	if errors.As(err, &done) {
		return false, nil
	}
	return err == nil, err
}
