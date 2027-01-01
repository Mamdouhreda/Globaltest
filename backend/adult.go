package main

// Turns away adult sites. Cloudflare's public resolvers keep the list:
//
//	1.1.1.3 (family)   answers 0.0.0.0 for adult and malware sites
//	1.1.1.2 (security) answers 0.0.0.0 for malware sites only
//
// Only the hostname is looked up, and only the address that was submitted: a
// site not on Cloudflare's list, or one reached through a redirect, still gets
// a screenshot. Live browsing checks every site it connects to as well
// (browser-tester/filter.go).

import (
	"context"
	"net"
	"net/netip"
	"time"
)

const (
	// Refused a test of an adult site.
	statTestAdultSite = "test_adult_site"

	adultSiteMessage = "Adult sites can't be tested here."
)

// hostLookup is net.Resolver's LookupNetIP, replaced in tests.
type hostLookup func(ctx context.Context, network, host string) ([]netip.Addr, error)

var (
	familyLookup   hostLookup = resolverAt("1.1.1.3:53").LookupNetIP
	securityLookup hostLookup = resolverAt("1.1.1.2:53").LookupNetIP
)

func resolverAt(addr string) *net.Resolver {
	return &net.Resolver{
		PreferGo: true,
		Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
			var d net.Dialer
			return d.DialContext(ctx, network, addr)
		},
	}
}

// filteredBy reports whether the resolver blocks host. A lookup that fails
// counts as not blocked, so an outage there never stops every test.
func filteredBy(ctx context.Context, lookup hostLookup, host string) bool {
	if _, err := netip.ParseAddr(host); err == nil {
		return false // an address has no name to look up
	}
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	addrs, err := lookup(ctx, "ip", host)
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

// familyBlocked reports whether host is an adult or malware site, neither of
// which live browsing opens. Refusing it here saves starting a browser for it.
func familyBlocked(ctx context.Context, host string) bool {
	return filteredBy(ctx, familyLookup, host)
}

// adultSite reports whether host is a known adult site. Malware sites are left
// out: a site owner whose site was hacked or wrongly listed may well want to
// see it from elsewhere, and shouldn't be told it's an adult site.
func adultSite(ctx context.Context, host string) bool {
	return filteredBy(ctx, familyLookup, host) && !filteredBy(ctx, securityLookup, host)
}
