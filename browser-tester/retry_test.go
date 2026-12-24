package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"testing"
	"time"
)

func testPNG(t *testing.T, blank bool) []byte {
	t.Helper()
	img := image.NewRGBA(image.Rect(0, 0, 200, 200))
	for y := range 200 {
		for x := range 200 {
			c := color.RGBA{255, 255, 255, 255}
			if !blank && (x/10+y/10)%2 == 0 {
				c = color.RGBA{0, 0, 0, 255}
			}
			img.Set(x, y, c)
		}
	}
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

func TestCaptureWithRetry(t *testing.T) {
	good := captureResult{png: testPNG(t, false), title: "good"}
	blank := captureResult{png: testPNG(t, true), title: "blank"}
	blocked := captureResult{png: testPNG(t, true), blocked: true}
	stuck := fmt.Errorf("%w: %w", errNotLoaded, context.DeadlineExceeded)
	noName := errors.New("page load error net::ERR_NAME_NOT_RESOLVED")

	type try struct {
		res captureResult
		err error
	}
	tests := []struct {
		name      string
		budget    time.Duration
		tries     []try
		wantTries int
		wantTitle string
		wantErr   error
	}{
		{"good page is not retried", captureBudget, []try{{good, nil}}, 1, "good", nil},
		{"stuck page is retried", captureBudget, []try{{err: stuck}, {good, nil}}, 2, "good", nil},
		{"blank page is retried", captureBudget, []try{{blank, nil}, {good, nil}}, 2, "good", nil},
		{"only one retry", captureBudget, []try{{err: stuck}, {err: stuck}}, 2, "", errNotLoaded},
		{"blocked page is not retried", captureBudget, []try{{blocked, nil}}, 1, "", nil},
		{"network error is not retried", captureBudget, []try{{err: noName}}, 1, "", noName},
		{"no time left", retryNeeds - time.Second, []try{{err: stuck}}, 1, "", errNotLoaded},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ctx, cancel := context.WithTimeout(context.Background(), tt.budget)
			defer cancel()
			var waits []time.Duration
			res, err := captureWithRetry(ctx, func(_ context.Context, answerWait time.Duration) (captureResult, error) {
				if len(waits) >= len(tt.tries) {
					t.Fatal("too many tries")
				}
				next := tt.tries[len(waits)]
				waits = append(waits, answerWait)
				return next.res, next.err
			})
			if len(waits) != tt.wantTries || res.title != tt.wantTitle || !errors.Is(err, tt.wantErr) {
				t.Fatalf("got %d tries, title %q, err %v", len(waits), res.title, err)
			}
			if waits[0] != firstAnswerWait || (len(waits) > 1 && waits[1] != 0) {
				t.Fatalf("answer waits = %v", waits)
			}
		})
	}
}
