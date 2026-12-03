import React from 'react';
import { createRoot } from 'react-dom/client';
import { AccountButton, AccountProvider } from './account';
import { SiteHeader } from './site-header';
import './styles.css';

// The header on the Terms, Privacy and country pages. Their text is plain HTML
// (terms.html, privacy.html, countries.html, test-website-from/*.html), so it
// reads, and is indexed, without JavaScript.

function Header() {
  return (
    <header className="relative px-4 pb-10 pt-4 text-slate-800">
      <SiteHeader account={<AccountButton />} />
    </header>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AccountProvider>
      <Header />
    </AccountProvider>
  </React.StrictMode>,
);
