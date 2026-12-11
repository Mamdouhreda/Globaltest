import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Cloudflare Web Analytics: cookieless page-view counts, shown in the
// Cloudflare dashboard. The token is public by design. Cloudflare's automatic
// injection doesn't reach this Workers-hosted site, so every built page gets
// the snippet here; npm run dev leaves it out so local visits aren't counted.
const webAnalytics: Plugin = {
  name: 'cloudflare-web-analytics',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'script',
      attrs: {
        defer: true,
        src: 'https://static.cloudflareinsights.com/beacon.min.js',
        'data-cf-beacon': '{"token": "3ff6882d7b0f47c88c064acc38ff2e59"}',
      },
      injectTo: 'body',
    },
  ],
};

// The country landing pages, written by scripts/country-pages.mjs.
const countryPages = Object.fromEntries(
  readdirSync(resolve(__dirname, 'test-website-from'))
    .filter((file) => file.endsWith('.html'))
    .map((file) => [`country-${file.replace('.html', '')}`, resolve(__dirname, 'test-website-from', file)]),
);

// Every page needs listing here, or vite build leaves it out of dist/ and it
// 404s in production even though it works in npm run dev.
export default defineConfig({
  plugins: [react(), tailwindcss(), webAnalytics],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        pricing: resolve(__dirname, 'pricing.html'),
        terms: resolve(__dirname, 'terms.html'),
        privacy: resolve(__dirname, 'privacy.html'),
        contact: resolve(__dirname, 'contact.html'),
        account: resolve(__dirname, 'account.html'),
        countries: resolve(__dirname, 'countries.html'),
        liveBrowser: resolve(__dirname, 'live-browser.html'),
        ...countryPages,
      },
    },
  },
});
