import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The country landing pages, written by scripts/country-pages.mjs.
const countryPages = Object.fromEntries(
  readdirSync(resolve(__dirname, 'test-website-from'))
    .filter((file) => file.endsWith('.html'))
    .map((file) => [`country-${file.replace('.html', '')}`, resolve(__dirname, 'test-website-from', file)]),
);

// Every page needs listing here, or vite build leaves it out of dist/ and it
// 404s in production even though it works in npm run dev.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        pricing: resolve(__dirname, 'pricing.html'),
        terms: resolve(__dirname, 'terms.html'),
        privacy: resolve(__dirname, 'privacy.html'),
        account: resolve(__dirname, 'account.html'),
        countries: resolve(__dirname, 'countries.html'),
        ...countryPages,
      },
    },
  },
});
