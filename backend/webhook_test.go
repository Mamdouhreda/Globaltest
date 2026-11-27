package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/aws/aws-lambda-go/events"
	"github.com/awslabs/aws-lambda-go-api-proxy/httpadapter"
)

// Stripe's signature header contains a comma, which the Lambda adapter splits
// into separate values. A correctly signed event must still be accepted.
func TestStripeWebhookSignatureSurvivesLambdaAdapter(t *testing.T) {
	secret := "whsec_test_secret"
	t.Setenv("STRIPE_WEBHOOK_SECRET", secret)

	body := `{"id":"evt_test","object":"event","type":"test.unhandled","data":{"object":{}}}`
	timestamp := fmt.Sprint(time.Now().Unix())
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(timestamp + "." + body))
	signature := "t=" + timestamp + ",v1=" + hex.EncodeToString(mac.Sum(nil))

	mux := http.NewServeMux()
	mux.HandleFunc("POST /stripe/webhook", receiveStripeWebhook)
	request := events.APIGatewayV2HTTPRequest{
		Version:  "2.0",
		RawPath:  "/stripe/webhook",
		Headers:  map[string]string{"content-type": "application/json", "stripe-signature": signature},
		Body:     body,
		RouteKey: "$default",
		RequestContext: events.APIGatewayV2HTTPRequestContext{
			HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{Method: http.MethodPost, Path: "/stripe/webhook"},
		},
	}

	response, err := httpadapter.NewV2(mux).ProxyWithContext(context.Background(), request)
	if err != nil {
		t.Fatal(err)
	}
	if response.StatusCode != http.StatusOK {
		t.Fatalf("got status %d (%q), want 200", response.StatusCode, response.Body)
	}
}
