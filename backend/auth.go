package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/MicahParks/keyfunc/v3"
	"github.com/golang-jwt/jwt/v5"
)

// Sign-in is handled by Clerk. The frontend sends the signed-in visitor's
// Clerk session token as "Authorization: Bearer <token>", and this checks it
// against Clerk's public signing keys, so the backend never needs Clerk's
// secret key.
//
// CLERK_ISSUER is the Clerk Frontend API URL (the token's "iss"), and
// CLERK_AUTHORIZED_PARTIES the comma-separated site origins allowed to send
// tokens (the token's "azp"). Left empty, sign-in is off and everyone is
// treated as a free visitor.

var errSignedOut = errors.New("signed out")

var (
	clerkKeysOnce sync.Once
	clerkKeys     keyfunc.Keyfunc
	clerkKeysErr  error
)

// clerkKeyfunc fetches Clerk's JWKS once per Lambda instance and refreshes it
// in the background, so a key rotation doesn't need a redeploy.
func clerkKeyfunc(issuer string) (keyfunc.Keyfunc, error) {
	clerkKeysOnce.Do(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		clerkKeys, clerkKeysErr = keyfunc.NewDefaultCtx(ctx, []string{strings.TrimSuffix(issuer, "/") + "/.well-known/jwks.json"})
	})
	return clerkKeys, clerkKeysErr
}

// signedInUser returns the Clerk user ID of the visitor who sent r, or
// errSignedOut when there's no token. A token that's present but invalid is
// an error too, so a broken sign-in never quietly becomes a free visitor
// without the frontend hearing about it.
func signedInUser(r *http.Request) (string, error) {
	header := r.Header.Get("Authorization")
	if header == "" {
		return "", errSignedOut
	}
	token, ok := strings.CutPrefix(header, "Bearer ")
	if !ok || token == "" {
		return "", errors.New("malformed Authorization header")
	}

	issuer := os.Getenv("CLERK_ISSUER")
	if issuer == "" {
		return "", errSignedOut
	}
	keys, err := clerkKeyfunc(issuer)
	if err != nil {
		return "", fmt.Errorf("loading Clerk keys: %w", err)
	}
	return verifyClerkToken(token, keys.Keyfunc, issuer, authorizedParties(), time.Now())
}

func authorizedParties() []string {
	var parties []string
	for _, party := range strings.Split(os.Getenv("CLERK_AUTHORIZED_PARTIES"), ",") {
		if party = strings.TrimSpace(party); party != "" {
			parties = append(parties, party)
		}
	}
	return parties
}

type clerkClaims struct {
	jwt.RegisteredClaims
	AuthorizedParty string `json:"azp"`
}

// verifyClerkToken checks the token's signature, expiry, issuer and the site
// it was issued for, and returns the user ID in its subject.
func verifyClerkToken(token string, keyfunc jwt.Keyfunc, issuer string, parties []string, now time.Time) (string, error) {
	var claims clerkClaims
	_, err := jwt.ParseWithClaims(token, &claims, keyfunc,
		jwt.WithValidMethods([]string{"RS256"}),
		jwt.WithIssuer(strings.TrimSuffix(issuer, "/")),
		jwt.WithExpirationRequired(),
		jwt.WithTimeFunc(func() time.Time { return now }),
		// Clerk session tokens live for a minute; a little leeway covers
		// clock drift between Clerk and Lambda.
		jwt.WithLeeway(5*time.Second),
	)
	if err != nil {
		return "", err
	}
	if claims.AuthorizedParty != "" && len(parties) > 0 && !slices.Contains(parties, claims.AuthorizedParty) {
		return "", fmt.Errorf("token issued for %q, not this site", claims.AuthorizedParty)
	}
	if claims.Subject == "" {
		return "", errors.New("token has no subject")
	}
	return claims.Subject, nil
}
