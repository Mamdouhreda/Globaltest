import React, { useEffect, useRef, useState } from 'react';
import { BR, DE, IN, US } from 'country-flag-icons/react/3x2';
import { Logo } from './logo';

// The bar at the top of every page, in three zones: logo on the left, links
// in the middle, and sign-in, sign-up and Get Pro on the right. A three-column
// grid keeps the links centred while the account controls load. On phones the links fold into
// a menu behind a button so nothing wraps or squeezes. `account` is the sign-in / account
// control, on pages that load it.

const HOME = { href: '/', label: 'Home' };
const LINKS = [
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/countries', label: 'Countries' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/#faq', label: 'FAQ' },
  { href: '/contact', label: 'Contact' },
];

export function SiteHeader({ flags, account }: { flags?: React.ReactNode[]; account?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const here = window.location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    const onPointer = (event: PointerEvent) => {
      if (barRef.current && !barRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onResize = () => window.matchMedia('(min-width: 1100px)').matches && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const isCurrent = (href: string) => !href.includes('#') && href === here;
  // Inner pages lead with a way back home; the home page doesn't need one.
  const links = here === '/' ? LINKS : [HOME, ...LINKS];

  return (
    <div ref={barRef} className="site-header relative z-30 mx-auto max-w-6xl">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 min-[1100px]:grid-cols-[1fr_auto_1fr]">
        {/* Small phones (under 380px) get a smaller name, and the smallest
            (under 340px) the flags alone, so the logo, Sign up and the menu
            fit on one line without the page scrolling sideways. */}
        <a
          href="/"
          className="flex min-w-0 items-center gap-2 justify-self-start min-[380px]:gap-2.5"
          aria-label="TestGlobally home"
        >
          <Logo flags={flags ?? [<US />, <DE />, <IN />, <BR />]} />
          <span className="hidden truncate text-base font-bold tracking-tight text-[#3a1408] min-[340px]:inline min-[380px]:text-lg">
            TestGlobally
          </span>
        </a>

        <nav aria-label="Main" className="hidden items-center gap-1 text-sm font-semibold min-[1100px]:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="site-nav-link whitespace-nowrap rounded-full px-3 py-1.5"
              aria-current={isCurrent(link.href) ? 'page' : undefined}
            >
              {link.label}
            </a>
          ))}
          {here !== '/' && !account && (
            <a href="/" className="site-nav-cta ml-1 rounded-full px-4 py-1.5">
              Run a test
            </a>
          )}
        </nav>

        <div className="flex items-center justify-end gap-1 justify-self-end">
          {account}
          <button
            type="button"
            className="site-menu-button min-[1100px]:hidden"
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((value) => !value)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      <nav id="site-menu" aria-label="Main" className={`site-menu min-[1100px]:hidden ${open ? 'is-open' : ''}`} hidden={!open}>
        {links.map((link) => (
          <a
            key={link.href}
            href={link.href}
            aria-current={isCurrent(link.href) ? 'page' : undefined}
            onClick={() => setOpen(false)}
          >
            {link.label}
          </a>
        ))}
        <a href="/" className="site-menu-cta" onClick={() => setOpen(false)}>
          Run a test
        </a>
      </nav>
    </div>
  );
}
