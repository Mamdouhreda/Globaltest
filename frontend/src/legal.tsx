import React from 'react';
import { createRoot } from 'react-dom/client';
import { BR, DE, IN, US } from 'country-flag-icons/react/3x2';
import { Logo } from './logo';
import './styles.css';

// The header on the Terms, Privacy and country pages. Their text is plain HTML
// (terms.html, privacy.html, countries.html, test-website-from/*.html), so it
// reads, and is indexed, without JavaScript.

function Header() {
  return (
    <header className="relative px-4 pb-10 pt-4 text-slate-800">
      <div className="relative mx-auto flex max-w-6xl items-center gap-2.5">
        <a href="/" className="flex items-center gap-2.5">
          <Logo flags={[<US />, <DE />, <IN />, <BR />]} />
          <span className="text-lg font-bold tracking-tight text-[#3a1408]">TestGlobally</span>
        </a>
        <nav className="ml-auto flex items-center gap-1">
          <a href="/countries" className="text-button rounded-full px-3 py-1.5 text-sm font-semibold">
            Countries
          </a>
          <a href="/pricing" className="text-button rounded-full px-3 py-1.5 text-sm font-semibold">
            Pricing
          </a>
          <a href="/" className="text-button rounded-full px-3 py-1.5 text-sm font-semibold">
            Run a test
          </a>
        </nav>
      </div>
    </header>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Header />
  </React.StrictMode>,
);
