package main

// Live browsing: a Pro visitor drives a real browser in another country for
// a few minutes. POST /live/start checks they may, starts browser-tester with
// MODE=live in the region, and answers with the address their page connects
// to. The browser and the page meet at the relay on testglobally.com
// (frontend/worker/live.js), each with a token signed with LIVE_SECRET.
// POST /live/stop ends a session early, which stops the task and frees the
// visitor to start another.
//
// Settings: LIVE_SECRET (the same value as the Worker's secret),
// LIVE_RELAY_URL (wss://testglobally.com/api/live/connect) and
// LIVE_SESSIONS_PRO_MONTHLY.

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

const (
	// liveSessionLifetime is how long a session's tokens last, and so its
	// hard end at the relay: browser-tester waits up to 2 minutes for the
	// visitor and then runs at most 5 (liveWaitForViewer and liveMaxSession
	// in browser-tester/live.go), with a minute to spare.
	liveSessionLifetime = 8 * time.Minute

	// Counted as events, like the test ones in stats.go.
	statLiveStarted  = "live_started"
	statLiveProOnly  = "live_pro_only"
	statLiveLimitHit = "live_limit_hit"
	// Refused: an adult or malware site (familyBlocked).
	statLiveBlockedSite = "live_blocked_site"
)

const (
	liveProOnlyMessage     = "Live browsing comes with the 48-hour pass ($1.99), with every country and scroll videos. See testglobally.com/pricing."
	liveLimitMessage       = "You've used this month's live sessions. They reset when your plan renews."
	liveBusyMessage        = "You already have a live session open. Close it before starting another."
	liveStartFailed        = "Couldn't start the live browser. Try again in a moment."
	liveUnavailable        = "Live browsing isn't available right now."
	liveNotFoundMessage    = "That live session has already ended."
	liveBlockedSiteMessage = "This site can't be opened in live browsing."
)

// liveSessionID matches the IDs receiveLiveStart makes (newTestID).
var liveSessionID = regexp.MustCompile(`^[0-9a-f]{32}$`)

type liveStartRequest struct {
	URL    string `json:"url"`
	Region string `json:"region"`
}

type liveStartResponse struct {
	SessionID string `json:"sessionId"`
	// ViewerURL is the websocket the visitor's page opens, token included.
	ViewerURL string `json:"viewerUrl"`
	// ExpiresAt (Unix seconds) is when the relay ends the session whatever
	// happens.
	ExpiresAt int64 `json:"expiresAt"`
}

func receiveLiveStart(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	ip, err := clientIP(r.RemoteAddr)
	if err != nil {
		log.Printf("live: %v", err)
		http.Error(w, "couldn't identify the client", http.StatusInternalServerError)
		return
	}
	if isBlocked(ip) {
		log.Printf("live: refused blocked address %s", ip)
		http.Error(w, blockedMessage, http.StatusForbidden)
		return
	}

	userID := requirePassHolder(w, r)
	if userID == "" {
		return
	}

	var request liveStartRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&request); err != nil {
		http.Error(w, "invalid JSON", http.StatusBadRequest)
		return
	}
	target, err := parseWebURL(request.URL)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	cfg, ok := loadRegionConfigs()[request.Region]
	if !ok {
		http.Error(w, fmt.Sprintf("unknown region %q", request.Region), http.StatusBadRequest)
		return
	}

	a, err := loadAccount(ctx, userID)
	if err != nil {
		log.Printf("live: loading account: %v", err)
		http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		return
	}
	if !a.isPro() && !a.hasPass(time.Now()) {
		countEvent(ctx, statLiveProOnly)
		http.Error(w, liveProOnlyMessage, http.StatusForbidden)
		return
	}

	if err := checkPublicHost(ctx, target.Hostname()); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if familyBlocked(ctx, target.Hostname()) {
		countEvent(ctx, statLiveBlockedSite)
		http.Error(w, liveBlockedSiteMessage, http.StatusForbidden)
		return
	}

	secret, relay := os.Getenv("LIVE_SECRET"), os.Getenv("LIVE_RELAY_URL")
	if secret == "" || relay == "" {
		log.Print("live: LIVE_SECRET or LIVE_RELAY_URL is not set")
		http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		return
	}

	sessionID, err := newTestID()
	if err != nil {
		log.Printf("live: new session id: %v", err)
		http.Error(w, liveStartFailed, http.StatusInternalServerError)
		return
	}
	now := time.Now().UTC()
	expires := now.Add(liveSessionLifetime)

	grant, ok := allowLive(w, r, a, sessionID, request.Region, now, expires)
	if !ok {
		return
	}

	taskArn, err := runTask(ctx, cfg, target.String(), map[string]string{
		"MODE":           "live",
		"LIVE_RELAY_URL": relay,
		"LIVE_TOKEN":     mintLiveToken(secret, sessionID, "browser", expires),
	})
	if err != nil {
		grant.refund()
		log.Printf("live: starting in %s: %v", request.Region, err)
		http.Error(w, liveStartFailed, http.StatusBadGateway)
		return
	}
	grant.started(taskArn)
	countEvent(ctx, statLiveStarted)

	viewerURL, err := url.Parse(relay)
	if err != nil {
		log.Printf("live: LIVE_RELAY_URL: %v", err)
		http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		return
	}
	q := viewerURL.Query()
	q.Set("token", mintLiveToken(secret, sessionID, "viewer", expires))
	viewerURL.RawQuery = q.Encode()

	writeJSON(w, liveStartResponse{
		SessionID: sessionID,
		ViewerURL: viewerURL.String(),
		ExpiresAt: expires.Unix(),
	})
}

// liveGrant is what an allowed session took: refund gives it back if the
// task then fails to start, and started records the task, so /live/stop can
// stop it.
type liveGrant struct {
	refund  func()
	started func(taskArn string)
}

// allowLive takes one session from the visitor's monthly allowance and holds
// their one-at-a-time lock until the session's hard end, or writes the
// refusal. The lock is taken first, so a second tab can't use up a session
// it won't get.
func allowLive(w http.ResponseWriter, r *http.Request, a account, sessionID, region string, now, expires time.Time) (liveGrant, bool) {
	ctx := r.Context()
	table := os.Getenv("RATE_LIMIT_TABLE")
	if table == "" {
		// Only local dev runs without the table; on Lambda it's a broken deploy.
		if os.Getenv("AWS_LAMBDA_RUNTIME_API") == "" {
			return liveGrant{refund: func() {}, started: func(string) {}}, true
		}
		log.Print("live: RATE_LIMIT_TABLE is not set")
		http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		return liveGrant{}, false
	}
	client, err := dynamoClient(ctx)
	if err != nil {
		log.Printf("live: %v", err)
		http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		return liveGrant{}, false
	}

	counter, err := liveMonthlyCounter(a, now)
	if err != nil {
		log.Printf("live: %v", err)
		http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		return liveGrant{}, false
	}

	lockKey := liveLockKey(a.UserID)
	locked, err := takeLiveLock(ctx, client, table, lockKey, sessionID, region, now, expires)
	if err != nil {
		log.Printf("live: lock: %v", err)
		http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		return liveGrant{}, false
	}
	if !locked {
		http.Error(w, liveBusyMessage, http.StatusConflict)
		return liveGrant{}, false
	}

	allowed, err := takeFromCounter(ctx, client, table, counter, now.AddDate(0, 2, 0))
	if err != nil || !allowed {
		releaseLiveLock(client, table, lockKey, sessionID)
		if err != nil {
			log.Printf("live: %s: %v", counter.key, err)
			http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		} else {
			countEvent(ctx, statLiveLimitHit)
			http.Error(w, counter.message, http.StatusTooManyRequests)
		}
		return liveGrant{}, false
	}

	return liveGrant{
		refund: func() {
			refundCounters(client, table, []dailyCounter{counter})
			releaseLiveLock(client, table, lockKey, sessionID)
		},
		started: func(taskArn string) {
			recordLiveTask(client, table, lockKey, sessionID, taskArn)
		},
	}, true
}

// liveMonthlyCounter counts a Pro user's live sessions per billing month,
// like their tests (proMonthlyCounter).
func liveMonthlyCounter(a account, now time.Time) (dailyCounter, error) {
	if !a.isPro() && a.hasPass(now) {
		return passLiveCounter(a), nil
	}
	limit, err := limitFromEnv("LIVE_SESSIONS_PRO_MONTHLY")
	if err != nil {
		return dailyCounter{}, err
	}
	return dailyCounter{
		key:     "live#user#" + a.UserID + "#" + billingPeriodKey(a, now),
		limit:   limit,
		message: liveLimitMessage,
	}, nil
}

func liveLockKey(userID string) string { return "live#active#" + userID }

// takeLiveLock claims the visitor's one live session, unless another one
// hasn't reached its hard end yet. The row expires with the session, and
// the condition checks expiresAt itself, since DynamoDB's TTL can take a
// while to remove a row.
func takeLiveLock(ctx context.Context, client *dynamodb.Client, table, key, sessionID, region string, now, expires time.Time) (bool, error) {
	_, err := client.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(table),
		Item: map[string]types.AttributeValue{
			"id":        &types.AttributeValueMemberS{Value: key},
			"sessionId": &types.AttributeValueMemberS{Value: sessionID},
			"region":    &types.AttributeValueMemberS{Value: region},
			"expiresAt": &types.AttributeValueMemberN{Value: strconv.FormatInt(expires.Unix(), 10)},
		},
		ConditionExpression: aws.String("attribute_not_exists(id) OR expiresAt < :now"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":now": &types.AttributeValueMemberN{Value: strconv.FormatInt(now.Unix(), 10)},
		},
	})
	if err != nil {
		var held *types.ConditionalCheckFailedException
		if errors.As(err, &held) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

// recordLiveTask adds the started task to the lock, for /live/stop.
func recordLiveTask(client *dynamodb.Client, table, key, sessionID, taskArn string) {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_, err := client.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName:           aws.String(table),
		Key:                 map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: key}},
		UpdateExpression:    aws.String("SET taskArn = :task"),
		ConditionExpression: aws.String("sessionId = :session"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":task":    &types.AttributeValueMemberS{Value: taskArn},
			":session": &types.AttributeValueMemberS{Value: sessionID},
		},
	})
	if err != nil {
		log.Printf("live: recording task for %s: %v", sessionID, err)
	}
}

// releaseLiveLock frees the visitor to start another session, if the lock
// is still this session's.
func releaseLiveLock(client *dynamodb.Client, table, key, sessionID string) {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_, err := client.DeleteItem(ctx, &dynamodb.DeleteItemInput{
		TableName:           aws.String(table),
		Key:                 map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: key}},
		ConditionExpression: aws.String("sessionId = :session"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":session": &types.AttributeValueMemberS{Value: sessionID},
		},
	})
	var other *types.ConditionalCheckFailedException
	if err != nil && !errors.As(err, &other) {
		log.Printf("live: releasing %s: %v", sessionID, err)
	}
}

// receiveLiveStop ends the visitor's live session: it stops the task, which
// ends the session at the relay too, and frees them to start another. The
// page calls it when the visitor closes the session or it ends on its own;
// stopping one that has already ended is fine.
func receiveLiveStop(w http.ResponseWriter, r *http.Request) {
	userID := requirePassHolder(w, r)
	if userID == "" {
		return
	}
	var body struct {
		SessionID string `json:"sessionId"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&body); err != nil || !liveSessionID.MatchString(body.SessionID) {
		http.Error(w, "invalid session", http.StatusBadRequest)
		return
	}

	table := os.Getenv("RATE_LIMIT_TABLE")
	if table == "" {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	ctx := r.Context()
	client, err := dynamoClient(ctx)
	if err != nil {
		log.Printf("live: stop: %v", err)
		http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		return
	}

	key := liveLockKey(userID)
	out, err := client.GetItem(ctx, &dynamodb.GetItemInput{
		TableName:      aws.String(table),
		Key:            map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: key}},
		ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		log.Printf("live: stop: %v", err)
		http.Error(w, liveUnavailable, http.StatusServiceUnavailable)
		return
	}
	// Only the visitor's own current session: the lock is keyed by their
	// user ID, and has to name this session.
	if attr(out.Item, "sessionId") != body.SessionID {
		http.Error(w, liveNotFoundMessage, http.StatusNotFound)
		return
	}

	if taskArn := attr(out.Item, "taskArn"); taskArn != "" {
		if cfg, ok := loadRegionConfigs()[attr(out.Item, "region")]; ok {
			if err := stopTask(ctx, cfg, taskArn, "visitor ended the live session"); err != nil {
				// The session still ends at its hard end; the lock is freed
				// anyway, so the visitor isn't stuck.
				log.Printf("live: stopping %s: %v", body.SessionID, err)
			}
		}
	}
	releaseLiveLock(client, table, key, body.SessionID)
	w.WriteHeader(http.StatusNoContent)
}

func attr(item map[string]types.AttributeValue, name string) string {
	if v, ok := item[name].(*types.AttributeValueMemberS); ok {
		return v.Value
	}
	return ""
}

// mintLiveToken signs one end's pass to the relay: base64url(JSON claims)
// "." base64url(HMAC-SHA256 of that). frontend/worker/live.js checks it.
func mintLiveToken(secret, sessionID, role string, expires time.Time) string {
	claims, _ := json.Marshal(struct {
		SID  string `json:"sid"`
		Role string `json:"role"`
		Exp  int64  `json:"exp"`
	}{sessionID, role, expires.Unix()})
	body := base64.RawURLEncoding.EncodeToString(claims)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(body))
	return body + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// familyBlocked asks Cloudflare's family resolver (1.1.1.3), which answers
// 0.0.0.0 for adult and malware sites. browser-tester checks every site the
// live browser opens the same way (browser-tester/filter.go); this refuses
// one up front, before a browser is started for it. A lookup that fails lets
// the site through to that check.
func familyBlocked(ctx context.Context, host string) bool {
	if _, err := netip.ParseAddr(host); err == nil {
		return false
	}
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	addrs, err := familyResolver.LookupNetIP(ctx, "ip", host)
	if err != nil {
		return false
	}
	for _, addr := range addrs {
		if addr.Unmap().IsUnspecified() {
			return true
		}
	}
	return false
}

var familyResolver = &net.Resolver{
	PreferGo: true,
	Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
		var d net.Dialer
		return d.DialContext(ctx, network, "1.1.1.3:53")
	},
}
