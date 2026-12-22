package main

import (
	"strings"
	"testing"
	"time"
)

// Every testing region needs a locale, and each must be one Chrome accepts.
func TestCountryLocales(t *testing.T) {
	regions := []string{"uk", "us", "germany", "australia", "ireland", "india", "brazil",
		"canada", "france", "sweden", "japan", "southkorea", "singapore",
		"switzerland", "italy", "spain", "southafrica", "hongkong", "taiwan",
		"indonesia", "malaysia", "thailand", "newzealand", "mexico", "chile"}
	if len(countryLocales) != len(regions) {
		t.Errorf("%d locales for %d regions", len(countryLocales), len(regions))
	}
	for _, region := range regions {
		l, ok := countryLocales[region]
		if !ok {
			t.Errorf("%s: no locale", region)
			continue
		}
		if _, err := time.LoadLocation(l.timezone); err != nil {
			t.Errorf("%s: %v", region, err)
		}
		if !strings.HasPrefix(l.languages, l.locale+",") || strings.Contains(l.languages, "q=") {
			t.Errorf("%s: languages %q should start with %s and carry no q= weights", region, l.languages, l.locale)
		}
	}
}
