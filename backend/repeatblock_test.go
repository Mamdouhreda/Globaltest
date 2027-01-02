package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestRepeatBlockKey(t *testing.T) {
	base := repeatBlockKey("203.0.113.5:1234", "https://example.com/", "us")
	if base == "" || strings.Contains(base, "example") || strings.Contains(base, "203.") {
		t.Fatalf("key %q should be a hash", base)
	}
	if got := repeatBlockKey("203.0.113.5", "https://example.com/", "us"); got != base {
		t.Errorf("the port changed the key")
	}
	for name, other := range map[string]string{
		"visitor": repeatBlockKey("203.0.113.6", "https://example.com/", "us"),
		"page":    repeatBlockKey("203.0.113.5", "https://example.com/admin", "us"),
		"country": repeatBlockKey("203.0.113.5", "https://example.com/", "singapore"),
	} {
		if other == base {
			t.Errorf("another %s has the same key", name)
		}
	}
	if got := repeatBlockKey("nonsense", "https://example.com/", "us"); got != "" {
		t.Errorf("unknown visitor: key %q, want none", got)
	}
}

// freshDynamoClient makes the next call build its client from this test's
// settings, and the next test's from its own: the client is otherwise shared
// for the life of the process.
func freshDynamoClient(t *testing.T) {
	t.Helper()
	reset := func() {
		dynamoOnce = sync.Once{}
		dynamoShared, dynamoErr = nil, nil
	}
	reset()
	t.Cleanup(reset)
}

// fakeDynamo keeps the one row the block counter writes.
func fakeDynamo(t *testing.T) *map[string]map[string]any {
	t.Helper()
	freshDynamoClient(t)
	rows := map[string]map[string]any{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Key  map[string]map[string]any
			Item map[string]map[string]any
		}
		raw, _ := io.ReadAll(r.Body)
		if err := json.Unmarshal(raw, &body); err != nil {
			t.Errorf("request: %v", err)
		}
		w.Header().Set("Content-Type", "application/x-amz-json-1.0")
		switch target := r.Header.Get("X-Amz-Target"); {
		case strings.HasSuffix(target, ".PutItem"):
			row := map[string]any{}
			for name, value := range body.Item {
				row[name] = value
			}
			rows[body.Item["id"]["S"].(string)] = row
			io.WriteString(w, `{}`)
		case strings.HasSuffix(target, ".GetItem"):
			row, ok := rows[body.Key["id"]["S"].(string)]
			if !ok {
				io.WriteString(w, `{}`)
				return
			}
			json.NewEncoder(w).Encode(map[string]any{"Item": row})
		default:
			t.Errorf("unexpected call %s", target)
		}
	}))
	t.Cleanup(server.Close)
	t.Setenv("RATE_LIMIT_TABLE", "test")
	t.Setenv("AWS_REGION", "us-east-1")
	t.Setenv("AWS_ACCESS_KEY_ID", "test")
	t.Setenv("AWS_SECRET_ACCESS_KEY", "test")
	t.Setenv("AWS_ENDPOINT_URL_DYNAMODB", server.URL)
	return &rows
}

func TestRepeatedBlockAfterTwo(t *testing.T) {
	rows := fakeDynamo(t)
	ctx := context.Background()
	key := repeatBlockKey("203.0.113.5", "https://san.smg.sg/", "us")

	if got := repeatedBlock(ctx, key); got != "" {
		t.Fatalf("never blocked: got %q, want a new test", got)
	}
	rememberBlock(ctx, key, "first")
	if got := repeatedBlock(ctx, key); got != "" {
		t.Fatalf("blocked once: got %q, want a new test", got)
	}
	rememberBlock(ctx, key, "second")
	if got := repeatedBlock(ctx, key); got != "second" {
		t.Fatalf("blocked twice: got %q, want the last test", got)
	}

	// An hour on, the row may still be there, but counts for nothing.
	(*rows)[key]["expiresAt"] = map[string]any{"N": "1"}
	if got := repeatedBlock(ctx, key); got != "" {
		t.Fatalf("expired: got %q, want a new test", got)
	}
	rememberBlock(ctx, key, "third")
	if got := repeatedBlock(ctx, key); got != "" {
		t.Fatalf("first block after expiry: got %q, want a new test", got)
	}
}

// A DynamoDB that never answers must let the test run, soon.
func TestRepeatedBlockGivesUpQuickly(t *testing.T) {
	fakeDynamo(t)
	hang := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { <-hang }))
	t.Cleanup(server.Close)
	t.Cleanup(func() { close(hang) })
	t.Setenv("AWS_ENDPOINT_URL_DYNAMODB", server.URL)
	freshDynamoClient(t)
	start := time.Now()
	if got := repeatedBlock(context.Background(), "blocked#x"); got != "" {
		t.Errorf("got %q, want a new test", got)
	}
	if took := time.Since(start); took < repeatBlockTimeout/2 || took > repeatBlockTimeout+time.Second {
		t.Errorf("took %s, want about %s", took, repeatBlockTimeout)
	}
}
