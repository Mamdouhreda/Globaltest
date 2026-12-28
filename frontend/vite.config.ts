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

// A page opened in the middle of a deploy can ask for a script that isn't
// there yet, and would then stay without its buttons. Load it once more.
const reloadOnMissingFile: Plugin = {
  name: 'reload-on-missing-file',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'script',
      children: `addEventListener('error',function(e){var t=e.target,u=t&&(t.src||t.href);if(!u||u.indexOf(location.origin+'/static/')!==0)return;try{var k='reloadedAt';if(Date.now()-sessionStorage.getItem(k)<60000)return;sessionStorage.setItem(k,Date.now())}catch(x){return}setTimeout(function(){location.reload()},1500)},true)`,
      injectTo: 'head-prepend',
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
  plugins: [react(), tailwindcss(), webAnalytics, reloadOnMissingFile],
  build: {
    // Not the default "assets": some browsers kept year-long "not found"
    // answers for addresses under it (public/_headers).
    assetsDir: 'static',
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
