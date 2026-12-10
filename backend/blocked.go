package main

import "net/netip"

// blockedNetworks may not start tests. Cloudflare blocks the same addresses
// for the site (IP Access Rules), but the API is reached at its own AWS
// address, so the backend refuses them too. Give each entry a reason.
var blockedNetworks = []netip.Prefix{
	// Gigahost VPN (Norway): tested an adult site, 2026-12-09.
	netip.MustParsePrefix("193.200.229.92/32"),
}

const blockedMessage = "Testing isn't available from your connection."

func isBlocked(ip netip.Addr) bool {
	for _, network := range blockedNetworks {
		if network.Contains(ip) {
			return true
		}
	}
	return false
}
