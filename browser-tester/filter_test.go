package main

import (
	"context"
	"errors"
	"net/netip"
	"testing"
)

func TestSiteFilter(t *testing.T) {
	lookups := 0
	f := &siteFilter{
		known: map[string]bool{},
		lookup: func(_ context.Context, host string) ([]netip.Addr, error) {
			lookups++
			switch host {
			case "adult.example":
				return []netip.Addr{netip.MustParseAddr("0.0.0.0")}, nil
			case "adult6.example":
				return []netip.Addr{netip.MustParseAddr("::")}, nil
			case "down.example":
				return nil, errors.New("i/o timeout")
			}
			return []netip.Addr{netip.MustParseAddr("93.184.215.14")}, nil
		},
	}
	ctx := context.Background()

	for host, blocked := range map[string]bool{
		"adult.example":  true,
		"adult6.example": true,
		"shop.example":   false,
		// The resolver didn't answer: let the normal lookup decide.
		"down.example": false,
		// No name to look up.
		"203.0.113.9": false,
	} {
		err := f.check(ctx, host)
		if got := errors.Is(err, errBlockedSite); got != blocked {
			t.Errorf("%s: blocked %v, want %v (%v)", host, got, blocked, err)
		}
	}

	before := lookups
	f.check(ctx, "adult.example")
	f.check(ctx, "shop.example")
	if lookups != before {
		t.Errorf("looked up a known host again")
	}
}
