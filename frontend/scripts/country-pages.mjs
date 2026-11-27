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
const UPDATED = '2026-11-27';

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
    pro: false,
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
    pro: false,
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
  return `      <footer>
        <nav aria-label="Footer">
          <a href="/">Test a website</a>
          <a href="/countries">Countries</a>
          <a href="/pricing">Pricing</a>
          <a href="/terms">Terms</a>
          <a href="/privacy">Privacy</a>
          <a href="mailto:support@testglobally.com">Contact</a>
        </nav>
      </footer>`;
}

function countryPage(c) {
  const path = `/test-website-from/${c.slug}`;
  const appLink = `/?countries=${c.value}`;
  const plan = c.pro
    ? `Testing from ${c.short} is part of <a href="/pricing">Pro</a> ($9 a month), along with every other country we run and a scrolling video of the whole page.`
    : `Testing from ${c.short} is free: no sign-up and no card, up to 12 tests a day.`;
  const faqs = [
    [
      `Is it free to test my website from ${c.short}?`,
      c.pro
        ? `${c.title} is included in Pro, which is $9 a month. The free plan covers the US, the UK, Germany and India.`
        : `Yes. ${c.title} is one of the free countries. You can run up to 12 tests a day without an account.`,
    ],
    [
      `Where does the browser run?`,
      `In an Amazon Web Services data centre in ${c.city}. Websites see a visitor from ${c.name}, so geo-redirects, local prices and country-specific banners show up as they would for a real visitor there. Some sites treat data centre visitors differently from home broadband.`,
    ],
    [
      `Will I see the version of my site in the local language?`,
      `If your site chooses its language or store by the visitor's location, yes. The browser itself asks for English pages, so a site that follows the browser's language setting instead will show English.`,
    ],
    [
      `Is this a VPN?`,
      `No. You don't install anything or change your connection. The browser runs in ${c.city}, and you see its screenshot and timing in your own browser.`,
    ],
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
    <div id="root"></div>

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
    'Check how your website looks and loads in the US, UK, Germany, India, Australia, Ireland and Brazil, using real Chrome browsers in each country.';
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
      `          <li><a href="/test-website-from/${c.slug}"><strong>${cap(c.name)}</strong></a>: a real browser in ${c.city}. ${c.pro ? 'Pro.' : 'Free.'}</li>`,
  ).join('\n');
  return `${head({ title, description, path, jsonLd })}
  <body>
    <div id="root"></div>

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
          The US, the UK, Germany and India are free, up to 12 tests a day with no sign-up.
          <a href="/pricing">Pro</a> adds every country, including each new one we add, a scrolling video of the
          page and 1,000 tests a month for $9.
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
