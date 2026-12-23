// Writes the country landing pages (test-website-from/<country>.html) and the
// countries.html hub from the data below. The output is committed, so edit
// this file and run `node scripts/country-pages.mjs`, not the HTML.
//
// Each page targets searches like "test website from Germany" or "view a
// website from the UK", and links into the app with that country picked.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://testglobally.com';
const UPDATED = '2026-12-14';

const COUNTRIES = [
  {
    slug: 'united-states',
    value: 'us',
    name: 'the United States',
    short: 'the US',
    title: 'the US',
    city: 'Northern Virginia',
    pro: false,
    intro:
      'See exactly what a visitor in the United States gets when they open your site: the page, the prices, the banners and how long it takes to load. TestGlobally opens your address in a real Chrome browser running in a data centre in Northern Virginia and shows you a screenshot and the load time.',
    checks: [
      ['Prices and currency', 'Make sure US visitors see prices in dollars, with the right shipping options, and are not sent to a store for another country.'],
      ['Privacy links and consent', 'Many US states have privacy laws. Check that your “Do not sell or share my personal information” link and any consent tools appear where you expect.'],
      ['Redirects to your US site', 'If you run separate sites or paths for different countries, confirm that US visitors land on the right one and do not loop between versions.'],
      ['Speed from the US', 'If your servers are in Europe or Asia, see how much slower the page is across the Atlantic or Pacific, and whether a CDN is doing its job.'],
    ],
  },
  {
    slug: 'united-kingdom',
    value: 'uk',
    name: 'the United Kingdom',
    short: 'the UK',
    title: 'the UK',
    city: 'London',
    pro: false,
    intro:
      'See exactly what a visitor in the United Kingdom gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in London and shows you a screenshot and the load time, so you can check your UK experience without a VPN.',
    checks: [
      ['Prices in pounds', 'Check that UK visitors see prices in pounds and that the prices shown include VAT where they should.'],
      ['Cookie consent', 'UK rules expect consent before non-essential cookies. Confirm your cookie banner appears for UK visitors and does not cover the page in a way that hides your content.'],
      ['The right country site', 'If you have UK and EU or US versions, make sure UK visitors reach the UK one, with the right delivery options and terms.'],
      ['Age checks and blocked content', 'Some sites now show age checks or block content for UK visitors. See what your UK visitors actually get.'],
    ],
  },
  {
    slug: 'germany',
    value: 'germany',
    name: 'Germany',
    short: 'Germany',
    title: 'Germany',
    city: 'Frankfurt',
    pro: true,
    intro:
      'See exactly what a visitor in Germany gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Frankfurt and shows you a screenshot and the load time from Germany.',
    checks: [
      ['Consent banners', 'German and EU rules on cookies are strict. Check that your consent banner appears, that it is not empty or broken, and that it does not block the page.'],
      ['German version and redirects', 'If you redirect by location, confirm German visitors reach your German site or the .de domain, and are not stuck on the US version.'],
      ['Prices in euros', 'Make sure prices show in euros with VAT included, and that German payment options appear at checkout.'],
      ['Imprint and legal pages', 'Many German visitors expect an imprint (Impressum) and clear legal links. Check they are there and easy to find.'],
    ],
  },
  {
    slug: 'india',
    value: 'india',
    name: 'India',
    short: 'India',
    title: 'India',
    city: 'Mumbai',
    pro: true,
    intro:
      'See exactly what a visitor in India gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Mumbai and shows you a screenshot and the load time from India.',
    checks: [
      ['Prices in rupees', 'Check that visitors in India see prices in rupees, and that local payment methods are offered where you support them.'],
      ['Speed from India', 'If your servers are in the US or Europe, pages can be much slower in India. See the real load time and whether your CDN serves India well.'],
      ['Blocked or restricted pages', 'Some services and content are restricted in India. Check that your site loads and is not blocked or redirected unexpectedly.'],
      ['The right regional site', 'If you run an India-specific site or store, confirm visitors in India are sent to it.'],
    ],
  },
  {
    slug: 'australia',
    value: 'australia',
    name: 'Australia',
    short: 'Australia',
    title: 'Australia',
    city: 'Sydney',
    pro: true,
    intro:
      'See exactly what a visitor in Australia gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Sydney and shows you a screenshot and the load time from Australia.',
    checks: [
      ['Prices in Australian dollars', 'Australian visitors expect prices in AUD with GST included. Check what your store actually shows them.'],
      ['Speed from the other side of the world', 'Australia is far from most US and European servers, so pages often load much more slowly there. See how slow, and whether your CDN helps.'],
      ['Shipping and availability', 'Confirm Australian visitors see the right delivery options and are not told a product is unavailable.'],
      ['Geo-blocked content', 'Video, streaming and some shops block or change content for Australia. See what your Australian visitors get.'],
    ],
  },
  {
    slug: 'ireland',
    value: 'ireland',
    name: 'Ireland',
    short: 'Ireland',
    title: 'Ireland',
    city: 'Dublin',
    pro: true,
    intro:
      'See exactly what a visitor in Ireland gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Dublin and shows you a screenshot and the load time from Ireland.',
    checks: [
      ['Not sent to the UK site', 'A common mistake is treating Irish visitors as UK visitors. Check that people in Ireland see your Irish or EU site, in euros, not the UK one in pounds.'],
      ['Prices in euros', 'Make sure prices are in euros with Irish VAT, and that delivery to Ireland is offered.'],
      ['EU cookie consent', 'Ireland follows EU rules on cookies. Confirm your consent banner appears and works for Irish visitors.'],
      ['Speed from Ireland', 'See how quickly your site loads from Dublin, a common hosting location for European sites.'],
    ],
  },
  {
    slug: 'brazil',
    value: 'brazil',
    name: 'Brazil',
    short: 'Brazil',
    title: 'Brazil',
    city: 'São Paulo',
    pro: true,
    intro:
      'See exactly what a visitor in Brazil gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in São Paulo and shows you a screenshot and the load time from Brazil.',
    checks: [
      ['Portuguese version', 'If you redirect by location, check that visitors in Brazil reach your Portuguese site and not the English or Spanish one.'],
      ['Prices in reais', 'Make sure prices show in Brazilian reais, and that local payment options appear where you support them.'],
      ['Consent under Brazilian privacy law', 'Brazil has its own data protection law. Check that your consent and privacy notices appear for Brazilian visitors.'],
      ['Speed from South America', 'Pages served from the US or Europe can be slow in Brazil. See the real load time from São Paulo.'],
    ],
  },
  {
    slug: 'canada',
    value: 'canada',
    name: 'Canada',
    short: 'Canada',
    title: 'Canada',
    city: 'Montreal',
    pro: true,
    intro:
      'See exactly what a visitor in Canada gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Montreal and shows you a screenshot and the load time from Canada.',
    checks: [
      ["Prices in Canadian dollars", "Check that visitors in Canada see prices in CAD, with delivery to Canada and not a US-only store."],
      ["French and English", "Quebec has French language rules. Check which language visitors get and that your language switch is easy to find."],
      ["Consent and privacy notices", "Canada and Quebec have their own privacy laws. Confirm your consent banner and privacy links appear where you expect."],
      ["Speed from Canada", "See the real load time from Montreal and whether your CDN serves Canadian visitors well."],
    ],
  },
  {
    slug: 'france',
    value: 'france',
    name: 'France',
    short: 'France',
    title: 'France',
    city: 'Paris',
    pro: true,
    intro:
      'See exactly what a visitor in France gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Paris and shows you a screenshot and the load time from France.',
    checks: [
      ["Consent banners", "French rules on cookies are strict. Check that your banner appears, offers a clear way to refuse and does not break the page."],
      ["French version", "If you redirect by location, confirm visitors in France reach your French site and not the US or UK one."],
      ["Prices in euros", "Make sure prices show in euros with VAT included, and that delivery to France is offered."],
      ["Legal notices", "French sites are expected to show legal notices (mentions légales). Check the link is there and easy to find."],
    ],
  },
  {
    slug: 'sweden',
    value: 'sweden',
    name: 'Sweden',
    short: 'Sweden',
    title: 'Sweden',
    city: 'Stockholm',
    pro: true,
    intro:
      'See exactly what a visitor in Sweden gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Stockholm and shows you a screenshot and the load time from Sweden.',
    checks: [
      ["Prices in kronor", "Check that visitors in Sweden see prices in Swedish kronor with VAT included, not only euros."],
      ["Swedish version", "If you redirect by location, confirm visitors reach your Swedish or Nordic site."],
      ["EU cookie consent", "Sweden follows EU rules on cookies. Confirm your consent banner appears and works."],
      ["Speed from the Nordics", "See how quickly your site loads from Stockholm and whether your CDN reaches northern Europe."],
    ],
  },
  {
    slug: 'japan',
    value: 'japan',
    name: 'Japan',
    short: 'Japan',
    title: 'Japan',
    city: 'Tokyo',
    pro: true,
    intro:
      'See exactly what a visitor in Japan gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Tokyo and shows you a screenshot and the load time from Japan.',
    checks: [
      ["Japanese version", "If you redirect by location, check that visitors in Japan reach your Japanese pages and that the text displays properly."],
      ["Prices in yen", "Make sure prices show in yen with tax included, and that local payment options appear."],
      ["Speed from Japan", "Pages served from Europe or the US can be slow in Japan. See the real load time from Tokyo."],
      ["Blocked or changed content", "Some services block or change content for Japan. See what your visitors there actually get."],
    ],
  },
  {
    slug: 'south-korea',
    value: 'southkorea',
    name: 'South Korea',
    short: 'South Korea',
    title: 'South Korea',
    city: 'Seoul',
    pro: true,
    intro:
      'See exactly what a visitor in South Korea gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Seoul and shows you a screenshot and the load time from South Korea.',
    checks: [
      ["Korean version", "Check that visitors in South Korea reach your Korean pages and that the text displays properly."],
      ["Prices in won", "Make sure prices show in Korean won, and that local payment options appear where you support them."],
      ["Consent and privacy notices", "South Korea has strict data protection law. Confirm your consent and privacy notices appear."],
      ["Speed from Korea", "See the real load time from Seoul and whether your CDN serves Korea well."],
    ],
  },
  {
    slug: 'singapore',
    value: 'singapore',
    name: 'Singapore',
    short: 'Singapore',
    title: 'Singapore',
    city: 'Singapore',
    pro: true,
    intro:
      'See exactly what a visitor in Singapore gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Singapore and shows you a screenshot and the load time from Singapore.',
    checks: [
      ["Prices in Singapore dollars", "Check that visitors in Singapore see prices in SGD with GST where it applies."],
      ["The right regional site", "Many sites serve Southeast Asia from one version. Confirm visitors in Singapore land on the right one."],
      ["Delivery and availability", "Make sure delivery to Singapore is offered and products are not shown as unavailable."],
      ["Speed from Southeast Asia", "See the real load time from Singapore, a common hub for the region."],
    ],
  },
  {
    slug: 'switzerland',
    value: 'switzerland',
    name: 'Switzerland',
    short: 'Switzerland',
    title: 'Switzerland',
    city: "Zurich",
    pro: true,
    intro:
      "See exactly what a visitor in Switzerland gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Zurich and shows you a screenshot and the load time from Switzerland.",
    checks: [
      ["Prices in Swiss francs", "Check that visitors in Switzerland see prices in CHF with Swiss VAT, not euros."],
      ["The right language", "Switzerland has German, French and Italian speakers. See which version your site picks for a visitor there."],
      ["Outside the EU", "Switzerland is not in the EU. Confirm delivery, customs and terms are right and that EU-only offers are hidden."],
      ["Speed from Switzerland", "See the real load time from Zurich and whether your CDN serves central Europe well."],
    ],
  },
  {
    slug: 'italy',
    value: 'italy',
    name: 'Italy',
    short: 'Italy',
    title: 'Italy',
    city: "Milan",
    pro: true,
    intro:
      "See exactly what a visitor in Italy gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Milan and shows you a screenshot and the load time from Italy.",
    checks: [
      ["Prices in euros", "Check that visitors in Italy see prices in euros with Italian VAT included."],
      ["Italian version", "If you redirect by location, confirm visitors in Italy reach your Italian pages."],
      ["EU cookie consent", "Italy follows EU rules on cookies. Confirm your consent banner appears and works."],
      ["Speed from southern Europe", "See how quickly your site loads from Milan and whether your CDN reaches southern Europe."],
    ],
  },
  {
    slug: 'spain',
    value: 'spain',
    name: 'Spain',
    short: 'Spain',
    title: 'Spain',
    city: "Aragón",
    pro: true,
    intro:
      "See exactly what a visitor in Spain gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Aragón and shows you a screenshot and the load time from Spain.",
    checks: [
      ["Prices in euros", "Check that visitors in Spain see prices in euros with Spanish VAT included."],
      ["Spanish for Spain", "If you have Spanish pages for Spain and for Latin America, confirm visitors in Spain get the Spain version."],
      ["EU cookie consent", "Spain follows EU rules on cookies. Confirm your consent banner appears and works."],
      ["Speed from Spain", "See the real load time from Spain and whether your CDN serves the Iberian Peninsula well."],
    ],
  },
  {
    slug: 'south-africa',
    value: 'southafrica',
    name: 'South Africa',
    short: 'South Africa',
    title: 'South Africa',
    city: "Cape Town",
    pro: true,
    intro:
      "See exactly what a visitor in South Africa gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Cape Town and shows you a screenshot and the load time from South Africa.",
    checks: [
      ["Prices in rand", "Check that visitors in South Africa see prices in rand with VAT where it applies."],
      ["Privacy notices", "South Africa's privacy law, POPIA, expects clear notices. Confirm yours appear."],
      ["Delivery and availability", "Make sure delivery to South Africa is offered and products are not shown as unavailable."],
      ["Speed from Africa", "Pages served from Europe or the US can be slow in Africa. See the real load time from Cape Town."],
    ],
  },
  {
    slug: 'hong-kong',
    value: 'hongkong',
    name: 'Hong Kong',
    short: 'Hong Kong',
    title: 'Hong Kong',
    city: "Hong Kong",
    pro: true,
    intro:
      "See exactly what a visitor in Hong Kong gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Hong Kong and shows you a screenshot and the load time from Hong Kong.",
    checks: [
      ["Prices in Hong Kong dollars", "Check that visitors in Hong Kong see prices in HKD, not US dollars or yuan."],
      ["The right regional site", "If you run separate sites for Hong Kong and mainland China, confirm visitors reach the Hong Kong one."],
      ["Traditional Chinese", "If you have Chinese pages, check that visitors in Hong Kong get Traditional characters and that they display properly."],
      ["Speed from Hong Kong", "See the real load time from Hong Kong and whether your CDN serves East Asia well."],
    ],
  },
  {
    slug: 'taiwan',
    value: 'taiwan',
    name: 'Taiwan',
    short: 'Taiwan',
    title: 'Taiwan',
    city: "Taipei",
    pro: true,
    intro:
      "See exactly what a visitor in Taiwan gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Taipei and shows you a screenshot and the load time from Taiwan.",
    checks: [
      ["Prices in New Taiwan dollars", "Check that visitors in Taiwan see prices in TWD where you support it."],
      ["Traditional Chinese", "If you have Chinese pages, check that visitors in Taiwan get Traditional characters and that they display properly."],
      ["The right regional site", "Confirm visitors in Taiwan reach the site meant for them, with the right delivery options."],
      ["Speed from Taiwan", "See the real load time from Taipei and whether your CDN serves East Asia well."],
    ],
  },
  {
    slug: 'indonesia',
    value: 'indonesia',
    name: 'Indonesia',
    short: 'Indonesia',
    title: 'Indonesia',
    city: "Jakarta",
    pro: true,
    intro:
      "See exactly what a visitor in Indonesia gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Jakarta and shows you a screenshot and the load time from Indonesia.",
    checks: [
      ["Prices in rupiah", "Check that visitors in Indonesia see prices in rupiah and that local payment options appear."],
      ["Indonesian version", "If you redirect by location, confirm visitors reach your Indonesian pages."],
      ["Blocked content", "Indonesia blocks some sites and services. See whether your site and the services it loads reach visitors there."],
      ["Speed from Indonesia", "See the real load time from Jakarta and whether your CDN serves Southeast Asia well."],
    ],
  },
  {
    slug: 'malaysia',
    value: 'malaysia',
    name: 'Malaysia',
    short: 'Malaysia',
    title: 'Malaysia',
    city: "Kuala Lumpur",
    pro: true,
    intro:
      "See exactly what a visitor in Malaysia gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Kuala Lumpur and shows you a screenshot and the load time from Malaysia.",
    checks: [
      ["Prices in ringgit", "Check that visitors in Malaysia see prices in ringgit with tax where it applies."],
      ["The right regional site", "Many sites serve Southeast Asia from one version. Confirm visitors in Malaysia land on the right one."],
      ["Delivery and availability", "Make sure delivery to Malaysia is offered and products are not shown as unavailable."],
      ["Speed from Malaysia", "See the real load time from Kuala Lumpur and whether your CDN serves Southeast Asia well."],
    ],
  },
  {
    slug: 'thailand',
    value: 'thailand',
    name: 'Thailand',
    short: 'Thailand',
    title: 'Thailand',
    city: "Bangkok",
    pro: true,
    intro:
      "See exactly what a visitor in Thailand gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Bangkok and shows you a screenshot and the load time from Thailand.",
    checks: [
      ["Prices in baht", "Check that visitors in Thailand see prices in baht and that local payment options appear."],
      ["Thai version", "If you have Thai pages, check that visitors reach them and that Thai text displays properly."],
      ["Consent and privacy notices", "Thailand's data protection law, PDPA, expects consent for some cookies. Confirm your notices appear."],
      ["Speed from Thailand", "See the real load time from Bangkok and whether your CDN serves Southeast Asia well."],
    ],
  },
  {
    slug: 'new-zealand',
    value: 'newzealand',
    name: 'New Zealand',
    short: 'New Zealand',
    title: 'New Zealand',
    city: "Auckland",
    pro: true,
    intro:
      "See exactly what a visitor in New Zealand gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Auckland and shows you a screenshot and the load time from New Zealand.",
    checks: [
      ["Prices in NZ dollars", "Check that visitors in New Zealand see prices in NZD with GST included."],
      ["Not the Australian store", "Many sites send New Zealand to their Australian site. Confirm visitors reach the version meant for them."],
      ["Delivery and availability", "Make sure delivery to New Zealand is offered and products are not shown as unavailable."],
      ["Speed from New Zealand", "New Zealand is far from most servers. See the real load time from Auckland."],
    ],
  },
  {
    slug: 'mexico',
    value: 'mexico',
    name: 'Mexico',
    short: 'Mexico',
    title: 'Mexico',
    city: "Querétaro",
    pro: true,
    intro:
      "See exactly what a visitor in Mexico gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Querétaro and shows you a screenshot and the load time from Mexico.",
    checks: [
      ["Prices in pesos", "Check that visitors in Mexico see prices in Mexican pesos with IVA, not US dollars."],
      ["Spanish for Mexico", "Confirm visitors in Mexico reach your Mexican or Latin American pages, not the US or Spain version."],
      ["Delivery and availability", "Make sure delivery to Mexico is offered and products are not shown as unavailable."],
      ["Speed from Mexico", "See the real load time from Querétaro and whether your CDN serves Mexico or only the US."],
    ],
  },
  {
    slug: 'chile',
    value: 'chile',
    name: 'Chile',
    short: 'Chile',
    title: 'Chile',
    city: "Santiago",
    pro: true,
    intro:
      "See exactly what a visitor in Chile gets when they open your site. TestGlobally opens your address in a real Chrome browser running in a data centre in Santiago and shows you a screenshot and the load time from Chile.",
    checks: [
      ["Prices in Chilean pesos", "Check that visitors in Chile see prices in CLP with IVA, not US dollars or another country's pesos."],
      ["Spanish for Chile", "Confirm visitors in Chile reach your Chilean or Latin American pages, not the Spain or Mexico version."],
      ["Delivery and availability", "Make sure delivery to Chile is offered and products are not shown as unavailable."],
      ["Speed from Chile", "See the real load time from Santiago and whether your CDN serves South America or only the US."],
    ],
  },
];

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function head({ title, description, path, jsonLd }) {
  const url = SITE + path;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    <link rel="canonical" href="${url}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <meta name="theme-color" content="#fe4e2b" />

    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="TestGlobally" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:image" content="${SITE}/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(title)}" />
    <meta name="twitter:description" content="${esc(description)}" />
    <meta name="twitter:image" content="${SITE}/og-image.png" />

    <script type="application/ld+json">
${JSON.stringify(jsonLd, null, 2).replace(/^/gm, '      ')}
    </script>

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  </head>`;
}

function footer() {
  return `      <footer class="site-footer">
        <div class="site-footer-grid">
          <div class="site-footer-brand">
            <strong>TestGlobally</strong>
            <p>See your website the way visitors in 25 countries see it.</p>
          </div>
          <nav aria-label="Product">
            <h2>Product</h2>
            <ul>
              <li><a href="/">Test a website</a></li>
              <li><a href="/#how-it-works">How it works</a></li>
              <li><a href="/pricing">Pricing</a></li>
              <li><a href="/live-browser">Live browser</a></li>
              <li><a href="/#faq">FAQ</a></li>
            </ul>
          </nav>
          <nav aria-label="Popular countries">
            <h2>Countries</h2>
            <ul>
              <li><a href="/test-website-from/united-states">United States</a></li>
              <li><a href="/test-website-from/united-kingdom">United Kingdom</a></li>
              <li><a href="/test-website-from/germany">Germany</a></li>
              <li><a href="/countries">All 25 countries</a></li>
            </ul>
          </nav>
          <nav aria-label="Company">
            <h2>Company</h2>
            <ul>
              <li><a href="/contact">Contact</a></li>
              <li><a href="/terms">Terms</a></li>
              <li><a href="/privacy">Privacy</a></li>
              <li><a href="/terms#refunds">Refunds</a></li>
            </ul>
          </nav>
        </div>
        <div class="site-footer-bottom">
          <p>© 2026 TestGlobally</p>
        </div>
      </footer>`;
}

// The language each country's browser asks for first. Keep in step with
// countryLocales in browser-tester/locale.go.
const BROWSER_LOCALES = {
  us: 'en-US', uk: 'en-GB', germany: 'de-DE', australia: 'en-AU', ireland: 'en-IE', india: 'en-IN',
  brazil: 'pt-BR', canada: 'en-CA', france: 'fr-FR', sweden: 'sv-SE', japan: 'ja-JP', southkorea: 'ko-KR',
  singapore: 'en-SG', switzerland: 'de-CH', italy: 'it-IT', spain: 'es-ES', southafrica: 'en-ZA',
  hongkong: 'zh-HK', taiwan: 'zh-TW', indonesia: 'id-ID', malaysia: 'ms-MY', thailand: 'th-TH',
  newzealand: 'en-NZ', mexico: 'es-MX', chile: 'es-CL',
};
const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

// Each country's browser clock and AWS region. Keep in step with
// countryLocales in browser-tester/locale.go and regions in
// terraform/variables.tf.
const TIME_ZONES = {
  us: 'America/New_York', uk: 'Europe/London', germany: 'Europe/Berlin', australia: 'Australia/Sydney',
  ireland: 'Europe/Dublin', india: 'Asia/Kolkata', brazil: 'America/Sao_Paulo', canada: 'America/Toronto',
  france: 'Europe/Paris', sweden: 'Europe/Stockholm', japan: 'Asia/Tokyo', southkorea: 'Asia/Seoul',
  singapore: 'Asia/Singapore', switzerland: 'Europe/Zurich', italy: 'Europe/Rome', spain: 'Europe/Madrid',
  southafrica: 'Africa/Johannesburg', hongkong: 'Asia/Hong_Kong', taiwan: 'Asia/Taipei', indonesia: 'Asia/Jakarta',
  malaysia: 'Asia/Kuala_Lumpur', thailand: 'Asia/Bangkok', newzealand: 'Pacific/Auckland', mexico: 'America/Mexico_City', chile: 'America/Santiago',
};
const AWS_REGIONS = {
  us: 'us-east-1', uk: 'eu-west-2', germany: 'eu-central-1', australia: 'ap-southeast-2', ireland: 'eu-west-1',
  india: 'ap-south-1', brazil: 'sa-east-1', canada: 'ca-central-1', france: 'eu-west-3', sweden: 'eu-north-1',
  japan: 'ap-northeast-1', southkorea: 'ap-northeast-2', singapore: 'ap-southeast-1', switzerland: 'eu-central-2',
  italy: 'eu-south-1', spain: 'eu-south-2', southafrica: 'af-south-1', hongkong: 'ap-east-1', taiwan: 'ap-east-2',
  indonesia: 'ap-southeast-3', malaysia: 'ap-southeast-5', thailand: 'ap-southeast-7', newzealand: 'ap-southeast-6',
  mexico: 'mx-central-1', chile: 'sa-west-1',
};
// Countries people usually compare each one with: its neighbours and its
// biggest markets. Each links into the app with all of them picked.
const COMPARE_WITH = {
  us: ['canada', 'uk', 'mexico'], uk: ['us', 'ireland', 'germany'], germany: ['france', 'switzerland', 'uk'],
  australia: ['newzealand', 'singapore', 'us'], ireland: ['uk', 'france', 'germany'], india: ['singapore', 'us', 'uk'],
  brazil: ['mexico', 'us', 'spain'], canada: ['us', 'uk', 'france'], france: ['germany', 'spain', 'italy'],
  sweden: ['germany', 'uk', 'ireland'], japan: ['southkorea', 'taiwan', 'us'], southkorea: ['japan', 'taiwan', 'hongkong'],
  singapore: ['malaysia', 'indonesia', 'australia'], switzerland: ['germany', 'france', 'italy'],
  italy: ['france', 'spain', 'switzerland'], spain: ['france', 'italy', 'mexico'], southafrica: ['uk', 'us', 'india'],
  hongkong: ['taiwan', 'singapore', 'japan'], taiwan: ['hongkong', 'japan', 'southkorea'],
  indonesia: ['singapore', 'malaysia', 'thailand'], malaysia: ['singapore', 'indonesia', 'thailand'],
  thailand: ['malaysia', 'singapore', 'indonesia'], newzealand: ['australia', 'singapore', 'us'],
  mexico: ['us', 'spain', 'brazil'], chile: ['brazil', 'mexico', 'spain'],
};
function utcOffset(timeZone) {
  const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
    .formatToParts(new Date('2026-01-15T12:00:00Z'))
    .find((p) => p.type === 'timeZoneName');
  return part.value.replace('GMT', 'UTC');
}
function browserLanguage(value) {
  const locale = BROWSER_LOCALES[value];
  if (!locale) throw new Error(`no browser locale for ${value}`);
  return languageNames.of(locale.split('-')[0]);
}

function countryPage(c) {
  const path = `/test-website-from/${c.slug}`;
  const appLink = `/?countries=${c.value}`;
  const plan = c.pro
    ? `Your first test from ${c.short} is free, with no sign-up. After that, testing from ${c.short} takes a <a href="/pricing?buy=pass">24-hour pass</a>: $1.99, paid once, no subscription. It opens every country for a day, up to 50 tests, with a scrolling video of the whole page. The US and the UK stay free.`
    : `Testing from ${c.short} is free: no sign-up and no card, up to 12 tests a day.`;
  const faqs = [
    [
      `Is it free to test my website from ${c.short}?`,
      c.pro
        ? `Your first test from ${c.short} is free, with no sign-up. After that it takes a 24-hour pass: $1.99, paid once with no subscription, for every country and up to 50 tests. The US and the UK stay free, up to 12 tests a day.`
        : `Yes. ${c.title} is one of the free countries. You can run up to 12 tests a day without an account.`,
    ],
    [
      `Where does the browser run?`,
      `In an Amazon Web Services data centre in ${c.city}. Websites see a visitor from ${c.name}, so geo-redirects, local prices and country-specific banners show up as they would for a real visitor there. Some sites treat data centre visitors differently from home broadband.`,
    ],
    [
      `Will I see the version of my site in the local language?`,
      `Yes. Like a typical visitor's browser there, the browser in ${c.city} asks for pages in ${browserLanguage(c.value)} first and keeps local time, so your site picks its version for ${c.name} whether it goes by the visitor's location or by the browser's language.`,
    ],
    [
      `Can I click around my site from ${c.short}?`,
      `Yes, with the $1.99 day pass. The live browser opens your site in ${c.city} and you click, scroll and type in it for 5 minutes, as a visitor in ${c.name} would. The pass includes 3 live sessions; Pro includes 12 a month.`,
    ],
    [
      `Is this a VPN?`,
      `No. You don't install anything or change your connection. The browser runs in ${c.city}, and you see its screenshot and timing in your own browser.`,
    ],
  ];
  faqs.splice(1, 0,
    [
      `How do I see my website as it looks in ${c.short}?`,
      `Enter your address, pick ${c.title} and run the test. A real Chrome browser in ${c.city} opens the page and you get a screenshot and the load time, the page a visitor in ${c.name} gets, without a VPN.`,
    ],
    [
      `Can I check if my website is blocked in ${c.short}?`,
      `Yes. Run a test from ${c.title}: if your site is blocked, redirected or does not respond from there, the screenshot shows the block page or the test says the page did not load.`,
    ],
  );
  const byValue = (value) => COUNTRIES.find((o) => o.value === value);
  const peers = COMPARE_WITH[c.value].map((value) => {
    const o = byValue(value);
    if (!o) throw new Error(`no country ${value} to compare with ${c.value}`);
    return o;
  });
  const compareLink = `/?countries=${[c.value, ...peers.map((o) => o.value)].join(',')}`;
  const peerNames = peers.map((o) => `<a href="/test-website-from/${o.slug}">${o.title}</a>`);
  const setup = [
    ['Location', `${c.city}, ${c.name} (AWS region ${AWS_REGIONS[c.value]})`],
    ['Browser', 'Google Chrome, a fresh one for every test'],
    ['Window', 'Desktop, 1280 × 720 pixels'],
    ['Language it asks for', `${browserLanguage(c.value)} (${BROWSER_LOCALES[c.value]})`],
    ['Time zone', `${TIME_ZONES[c.value].replace(/_/g, ' ')} (${utcOffset(TIME_ZONES[c.value])} in January)`],
    ['Price', c.pro ? 'First test free, then $1.99 for 24 hours, every country, paid once' : 'Free, up to 12 tests a day, no sign-up'],
  ];
  const others = COUNTRIES.filter((o) => o.slug !== c.slug)
    .map((o) => `<a href="/test-website-from/${o.slug}">${cap(o.title)}</a>`)
    .join('\n            ');

  // Google cuts titles at about 60 characters.
  const long = `Test Your Website From ${c.title} — Real Browser in ${c.city}`;
  const title = long.length <= 60 ? long : `Test Your Website From ${c.title} — TestGlobally`;
  const description = `See your website as visitors in ${c.name} do. A real Chrome browser in ${c.city} gives you a screenshot and load time in under a minute.${c.pro ? '' : ' Free.'}`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${SITE}${path}#webpage`,
        url: `${SITE}${path}`,
        name: title,
        description,
        inLanguage: 'en',
        dateModified: UPDATED,
        isPartOf: { '@id': `${SITE}/#website` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'TestGlobally', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Countries', item: `${SITE}/countries` },
          { '@type': 'ListItem', position: 3, name: `Test from ${c.title}`, item: `${SITE}${path}` },
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      },
    ],
  };

  return `${head({ title, description, path, jsonLd })}
  <body>
    <div id="root" style="min-height: 98px"></div>

    <main class="guide legal">
      <article>
        <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">TestGlobally</a> › <a href="/countries">Countries</a> › ${esc(cap(c.title))}</nav>
        <h1>Test your website from ${c.title}</h1>
        <p>${esc(c.intro)}</p>
        <p>${plan}</p>
        <p><a href="${appLink}" class="intro-cta">Test from ${c.title} now</a></p>

        <h2>What to check for visitors in ${c.name}</h2>
${c.checks.map(([h, p]) => `        <h3>${esc(h)}</h3>\n        <p>${esc(p)}</p>`).join('\n')}

        <h2>How it works</h2>
        <ol>
          <li>Enter the address of any public page and pick ${c.title}, plus any other countries you want to compare.</li>
          <li>A fresh Chrome browser starts in ${c.city}, opens your page and waits for it to finish loading.</li>
          <li>You get a full screenshot and the load time${c.pro ? ', and a video of the page scrolling' : ''}, usually in under a minute. Put several countries side by side to spot the differences.</li>
        </ol>
        <p>
          With <a href="/pricing">Pro</a> you can also <a href="/live-browser">browse your site live from ${c.title}</a>:
          click, scroll and type in the browser in ${c.city} for 5 minutes, to try checkout, cookie banners or the
          language switcher the way a visitor in ${c.name} would.
        </p>

        <h2>The browser in ${c.title}</h2>
        <ul>
${setup.map(([k, v]) => `          <li><strong>${esc(k)}:</strong> ${esc(v)}</li>`).join('\n')}
        </ul>

        <h2>Compare ${c.title} with other countries</h2>
        <p>
          Visitors in ${peerNames.slice(0, -1).join(', ')} and ${peerNames.at(-1)} may see a different version of the
          same page. Test them side by side to spot a wrong currency, language or banner.
        </p>
        <p><a href="${compareLink}" class="intro-cta">Compare ${c.title} with ${peers.slice(0, -1).map((o) => o.title).join(', ')} and ${peers.at(-1).title}</a></p>

        <h2>Questions about testing from ${c.title}</h2>
${faqs.map(([q, a]) => `        <h3>${esc(q)}</h3>\n        <p>${esc(a)}</p>`).join('\n')}

        <h2>Test from another country</h2>
        <p class="country-links">
            ${others}
        </p>
        <p><a href="${appLink}" class="intro-cta">Test your website from ${c.title}</a></p>
      </article>

${footer()}
    </main>
    <script type="module" src="/src/legal.tsx"></script>
  </body>
</html>
`;
}

function hubPage() {
  const path = '/countries';
  const title = 'Test Your Website From Different Countries — TestGlobally';
  const description =
    'Check how your website looks and loads in the US, UK, Germany, India, Japan, France, Canada and more, using real Chrome browsers in 25 countries.';
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${SITE}${path}#webpage`,
        url: `${SITE}${path}`,
        name: title,
        description,
        inLanguage: 'en',
        dateModified: UPDATED,
        isPartOf: { '@id': `${SITE}/#website` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'TestGlobally', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Countries', item: `${SITE}${path}` },
        ],
      },
    ],
  };
  const items = COUNTRIES.map(
    (c) =>
      `          <li><a href="/test-website-from/${c.slug}"><strong>${cap(c.name)}</strong></a>: a real browser in ${c.city}. ${c.pro ? '$1.99 day pass.' : 'Free.'}</li>`,
  ).join('\n');
  return `${head({ title, description, path, jsonLd })}
  <body>
    <div id="root" style="min-height: 98px"></div>

    <main class="guide legal">
      <article>
        <h1>Test your website from different countries</h1>
        <p>
          Websites often look different depending on where you open them: other prices and currencies, a
          different language or store, cookie banners, blocked pages and very different load times. TestGlobally
          opens your page in real Chrome browsers in each country you pick and shows the results side by side.
        </p>
        <p><a href="/" class="intro-cta">Start testing free</a></p>

        <h2>Countries you can test from</h2>
        <ul>
${items}
        </ul>
        <p>
          The US and the UK are free, up to 12 tests a day with no sign-up, and so is your first test from any
          other country. After that, the others take a <a href="/pricing?buy=pass">24-hour pass</a>: $1.99, paid
          once, for every country, a scrolling video of the page and up to 50 tests.
        </p>

        <h2>Why test from more than one country</h2>
        <p>
          Geo-redirects, local pricing, consent banners and content delivery networks all depend on where a
          visitor is. Testing from the countries your customers live in is the quickest way to catch a store
          that shows the wrong currency, a banner that covers the page or a site that is simply slow far from
          its servers.
        </p>
      </article>

${footer()}
    </main>
    <script type="module" src="/src/legal.tsx"></script>
  </body>
</html>
`;
}

mkdirSync(resolve(ROOT, 'test-website-from'), { recursive: true });
for (const c of COUNTRIES) {
  writeFileSync(resolve(ROOT, 'test-website-from', `${c.slug}.html`), countryPage(c));
}
writeFileSync(resolve(ROOT, 'countries.html'), hubPage());

export { COUNTRIES };
console.log(`Wrote ${COUNTRIES.length} country pages and countries.html`);
