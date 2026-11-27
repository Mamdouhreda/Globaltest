package main

import (
	"strconv"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v84"
)

func TestRenewalDates(t *testing.T) {
	items := &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{{CurrentPeriodEnd: 2000}}}
	cases := []struct {
		name                string
		sub                 stripe.Subscription
		wantPeriod, wantEnd int64
	}{
		{"renews", stripe.Subscription{Items: items}, 2000, 0},
		{"cancelled at period end", stripe.Subscription{Items: items, CancelAtPeriodEnd: true}, 2000, 2000},
		{"cancelled on a date", stripe.Subscription{Items: items, CancelAt: 1500}, 2000, 1500},
		{"no items", stripe.Subscription{}, 0, 0},
	}
	for _, c := range cases {
		period, end := renewalDates(&c.sub)
		if period != c.wantPeriod || end != c.wantEnd {
			t.Errorf("%s: got (%d, %d), want (%d, %d)", c.name, period, end, c.wantPeriod, c.wantEnd)
		}
	}
}

func TestBillingPeriodKey(t *testing.T) {
	// Paid on 15 March; the billing month runs to 15 April.
	start := time.Date(2026, 3, 15, 10, 0, 0, 0, time.UTC)
	end := start.AddDate(0, 1, 0)
	a := account{UserID: "u", PeriodStart: start.Unix(), PeriodEnd: end.Unix()}
	key := func(s int64) string { return "period#" + strconv.FormatInt(s, 10) }

	cases := []struct {
		name string
		a    account
		now  time.Time
		want string
	}{
		{"same day they paid", a, start.Add(time.Hour), key(start.Unix())},
		{"over the 1st of the month", a, time.Date(2026, 4, 2, 0, 0, 0, 0, time.UTC), key(start.Unix())},
		{"renewed, webhook not saved yet", a, end.Add(time.Hour), key(end.Unix())},
		{"two renewals missed", a, end.AddDate(0, 1, 1), key(end.AddDate(0, 1, 0).Unix())},
		{"no period saved yet", account{UserID: "u"}, start, "2026-03"},
	}
	for _, c := range cases {
		if got := billingPeriodKey(c.a, c.now); got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, got, c.want)
		}
	}
}
