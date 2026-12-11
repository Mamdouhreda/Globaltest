package main

// Live browsing hands a visitor a browser in another country, so it mustn't
// become a free way to reach adult or malware sites from it. Every site the
// live browser connects to, whether typed or reached through a link, is first
// looked up on Cloudflare's family resolver (1.1.1.3), which answers 0.0.0.0
// for those. The connection itself still uses the normal resolver, so sites
// are reached the way a local visitor reaches them.

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"sync"
	"time"
)

var errBlockedSite = errors.New("this site can't be opened in live browsing")

const (
	familyResolverAddr = "1.1.1.3:53"
	// familyTimeout bounds the check. A check that can't finish lets the
	// site through: an outage at the resolver shouldn't stop every session.
	familyTimeout = 2 * time.Second
)

var familyResolver = &net.Resolver{
	PreferGo: true,
	Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
		var d net.Dialer
		return d.DialContext(ctx, network, familyResolverAddr)
	},
}

// siteFilter remembers each host's answer for the session.
type siteFilter struct {
	lookup func(ctx context.Context, host string) ([]netip.Addr, error)
	mu     sync.Mutex
	known  map[string]bool // host -> blocked
}

func newSiteFilter() *siteFilter {
	return &siteFilter{
		lookup: func(ctx context.Context, host string) ([]netip.Addr, error) {
			return familyResolver.LookupNetIP(ctx, "ip", host)
		},
		known: map[string]bool{},
	}
}

// check returns errBlockedSite if the family resolver blocks host.
func (f *siteFilter) check(ctx context.Context, host string) error {
	if _, err := netip.ParseAddr(host); err == nil {
		// An address typed directly has no name to look up. The proxy still
		// only reaches public addresses.
		return nil
	}
	f.mu.Lock()
	blocked, seen := f.known[host]
	f.mu.Unlock()
	if !seen {
		ctx, cancel := context.WithTimeout(ctx, familyTimeout)
		addrs, err := f.lookup(ctx, host)
		cancel()
		if err != nil {
			// Not found or unreachable: the normal lookup decides.
			return nil
		}
		blocked = isFilteredAnswer(addrs)
		f.mu.Lock()
		f.known[host] = blocked
		f.mu.Unlock()
	}
	if blocked {
		return fmt.Errorf("%s: %w", host, errBlockedSite)
	}
	return nil
}

// isFilteredAnswer: the family resolver answers a blocked name with 0.0.0.0
// (and :: for IPv6).
func isFilteredAnswer(addrs []netip.Addr) bool {
	for _, addr := range addrs {
		if addr.Unmap().IsUnspecified() {
			return true
		}
	}
	return false
}

// dial checks the host, then connects as publicDialer does.
func (f *siteFilter) dial(ctx context.Context, network, address string) (net.Conn, error) {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return nil, err
	}
	if err := f.check(ctx, host); err != nil {
		return nil, err
	}
	return publicDialer.DialContext(ctx, network, address)
}
