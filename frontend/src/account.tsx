import React from 'react';
import type { FreeChoice } from './pay-dialog';
import { ClerkProvider, Show, SignInButton, SignUpButton, UserButton, useAuth } from '@clerk/react';

// The US works signed out, and so does one free test from another
// country; after that, other countries need the $1.99 day pass or Pro. Clerk
// shows the sign-in box (Google, email and the rest are switched on in the Clerk
// dashboard), and the backend checks the session token on each request.

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8080';
const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
// Stripe's publishable key (pk_...), public by design. Without it the pass is
// paid for on Stripe's page instead of in the pop-up.
const STRIPE_KEY = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;

export type Plan = 'free' | 'pro';

// The one free test from another country each visitor gets (freeTryCounter in
// backend/ratelimit.go, which is what enforces it, for 30 days per address).
// The page remembers on the device that it's been used, so it can lock the
// other countries; a free try the backend gave back after a failed test never
// gets marked.
const FREE_TRY_KEY = 'freeTryUsedAt';
const FREE_TRY_LIFETIME = 30 * 24 * 60 * 60 * 1000;
const freeTryListeners = new Set<() => void>();

function readFreeTryUsed(): boolean {
  try {
    const at = Number(localStorage.getItem(FREE_TRY_KEY));
    return at > 0 && Date.now() - at < FREE_TRY_LIFETIME;
  } catch {
    return false;
  }
}

let freeTryUsed = readFreeTryUsed();

export function markFreeTryUsed(): void {
  if (freeTryUsed) return;
  freeTryUsed = true;
  try {
    localStorage.setItem(FREE_TRY_KEY, String(Date.now()));
  } catch {
    // Private browsing can refuse storage; the backend still counts it.
  }
  freeTryListeners.forEach((listener) => listener());
}

// Whether this visitor still has their free test from another country.
export function useFreeTry(): boolean {
  const used = React.useSyncExternalStore(
    (listener) => {
      freeTryListeners.add(listener);
      return () => freeTryListeners.delete(listener);
    },
    () => freeTryUsed,
  );
  return !used;
}

// The owner's own browsers can stay out of the daily counts of clicks and
// checkouts: opening /?count=off once switches counting off in that browser,
// and /?count=on switches it back. Nothing else about the site changes.
const COUNT_OFF_KEY = 'countOff';

function readCountOff(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    const choice = params.get('count');
    if (choice === 'off' || choice === 'on') {
      params.delete('count');
      const rest = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
      if (choice === 'off') localStorage.setItem(COUNT_OFF_KEY, '1');
      else localStorage.removeItem(COUNT_OFF_KEY);
      showCountNotice(choice === 'off');
    }
    return localStorage.getItem(COUNT_OFF_KEY) === '1';
  } catch {
    return false;
  }
}

// Says the switch worked, for a few seconds.
function showCountNotice(off: boolean): void {
  const notice = document.createElement('p');
  notice.setAttribute('role', 'status');
  notice.textContent = off ? 'Clicks and checkouts from this browser are no longer counted.' : 'This browser is counted again.';
  notice.style.cssText =
    'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:1000;width:max-content;max-width:90vw;margin:0;padding:12px 18px;border-radius:12px;background:#1c1917;color:#fff;font:600 14px/1.4 system-ui,sans-serif';
  document.body.append(notice);
  setTimeout(() => notice.remove(), 8000);
}

const countOff = readCountOff();

// Adds one to today's count of a step on the way to Pro (backend/stats.go):
// a bare total, nothing about who. sendBeacon goes out even as the page
// navigates away, never holds the page up, and its failures are ignored, so
// counting can't get in the way. text/plain keeps it a simple request, with
// no CORS preflight.
export function countEvent(name: 'pricing_click' | 'get_pro_click' | 'live_click' | 'offer_seen' | 'home_country_click'): void {
  if (countOff) return;
  try {
    navigator.sendBeacon(`${API_URL}/event`, new Blob([JSON.stringify({ name })], { type: 'text/plain' }));
  } catch {
    // Counting is best effort.
  }
}

// Counts the $1.99 offer as seen, once per page visit, so running more tests
// doesn't count the same person again. Nothing is kept in the browser for it:
// the privacy page promises storage only for what the site needs to work.
let offerCounted = false;
export function countOfferSeen(): void {
  if (offerCounted) return;
  offerCounted = true;
  countEvent('offer_seen');
}

// Every page loads this module, so one listener counts clicks on any link to
// the pricing page, wherever it sits.
document.addEventListener(
  'click',
  (event) => {
    const link = (event.target as Element | null)?.closest?.('a[href]');
    if (link && new URL((link as HTMLAnchorElement).href, window.location.href).pathname.replace(/\.html$/, '') === '/pricing') {
      countEvent('pricing_click');
    }
  },
  { capture: true },
);

// A day pass bought without an account belongs to a pass key the backend
// hands out at checkout (receivePassCheckout in backend/pass.go). It's kept
// here, in this browser, and sent as "Authorization: Guest <key>" whenever
// no one is signed in. A pass link (/?passkey=<key>) opens the same pass in
// another browser: the key is taken from the address and the address
// cleaned at once.
const PASS_KEY = 'passKey';
const PASS_KEY_PATTERN = /^[0-9a-f]{64}$/;

function readPassKey(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const linked = params.get('passkey');
    if (linked !== null) {
      params.delete('passkey');
      const rest = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
      if (PASS_KEY_PATTERN.test(linked)) localStorage.setItem(PASS_KEY, linked);
    }
    const key = localStorage.getItem(PASS_KEY);
    return key && PASS_KEY_PATTERN.test(key) ? key : null;
  } catch {
    return null;
  }
}

let passKey = readPassKey();

function savePassKey(key: string): void {
  passKey = key;
  storePassKey(key);
}

function storePassKey(key: string): void {
  try {
    localStorage.setItem(PASS_KEY, key);
  } catch {
    // Private browsing can refuse storage: the pass then lasts this page.
  }
}

// The link that opens this browser's pass in another one, or null.
export function passLink(): string | null {
  return passKey ? `${window.location.origin}/?passkey=${passKey}` : null;
}

// Code outside React (runTest in main.tsx, startPass below) reads the
// signed-in user's token through this, set by TokenBridge below.
let tokenGetter: (() => Promise<string | null>) | undefined;

function TokenBridge() {
  const { getToken, isLoaded } = useAuth();
  tokenGetter = getToken;
  return null;
}

// Why the last pass checkout didn't open, for the pricing page to show once.
const PASS_ERROR = 'passError';

export function takePassError(): string {
  try {
    const message = sessionStorage.getItem(PASS_ERROR) ?? '';
    sessionStorage.removeItem(PASS_ERROR);
    return message;
  } catch {
    return '';
  }
}

const isPricingPage = () => window.location.pathname.replace(/\.html$/, '').replace(/\/$/, '') === '/pricing';

// Stripe's own page, for when the payment pop-up can't be used.
async function payOnStripePage(): Promise<void> {
  document.documentElement.classList.add('is-paying');
  try {
    await goToBilling('pass');
  } catch (err) {
    // The pricing page shows why (already on Pro, Stripe down) and a button
    // to try again.
    document.documentElement.classList.remove('is-paying');
    try {
      sessionStorage.setItem(PASS_ERROR, err instanceof Error ? err.message : String(err));
    } catch {
      // Without storage they still get the button, just not the reason.
    }
    window.location.assign('/pricing?buy=pass');
  }
}

// Starts a checkout for the pay pop-up and returns its client secret.
async function createPassSession(): Promise<string> {
  const { clientSecret, url, passKey: newKey } = await requestBilling('pass?ui=embedded');
  // Only stored, not used by this page yet: until it's paid for, the visitor
  // is still on the free plan here. The page they land on after paying reads it.
  if (newKey && PASS_KEY_PATTERN.test(newKey)) storePassKey(newKey);
  if (clientSecret) return clientSecret;
  // A backend without the pop-up yet: its answer is Stripe's page.
  if (url) window.location.assign(url);
  return new Promise<string>(() => {});
}

async function payForPass(freeChoice?: FreeChoice): Promise<void> {
  if (!STRIPE_KEY) return payOnStripePage();
  document.documentElement.classList.add('is-paying');
  try {
    const { openPayDialog } = await import('./pay-dialog');
    openPayDialog({
      publishableKey: STRIPE_KEY,
      freeChoice,
      createSession: createPassSession,
      onHosted: () => void payOnStripePage(),
    });
    document.documentElement.classList.remove('is-paying');
  } catch {
    await payOnStripePage();
  }
}

// startPass buys the $1.99 day pass from wherever the visitor is, in a pop-up
// over the page (pay-dialog.tsx), signed in or not. Signed out, the pass goes
// on a pass key kept in this browser, so there's no account to make first.
export function startPass(): void {
  void payForPass();
}

// The same pop-up, with a button to go on free instead.
export function startPassOrFree(freeChoice: FreeChoice): void {
  void payForPass(freeChoice);
}

// A click on any link to the pass ("/pricing?buy=pass") buys it in place. Only
// a click does: opening that address just shows the pass on the pricing page,
// so crawlers following the link don't open Stripe checkouts. main.tsx
// listens for the same click to remember the test being set up, which runs
// once the pass is on.
document.addEventListener(
  'click',
  (event) => {
    const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const target = new URL(link.href, window.location.href);
    if (target.pathname.replace(/\.html$/, '') !== '/pricing' || target.searchParams.get('buy') !== 'pass') return;
    event.preventDefault();
    startPass();
  },
  { capture: true },
);

export function AccountProvider({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider publishableKey={PUBLISHABLE_KEY} appearance={{ variables: { colorPrimary: '#d03011' } }}>
      <TokenBridge />
      {children}
    </ClerkProvider>
  );
}

// The Authorization header for a signed-in visitor, or for a pass key when
// signed out; empty when neither.
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await tokenGetter?.();
  if (token) return { Authorization: `Bearer ${token}` };
  return passKey ? { Authorization: `Guest ${passKey}` } : {};
}

// One /me request per page and signed-in user, shared by every component
// that asks (the header badge and the pricing cards both do).
// A day pass ($1.99, 48 hours) comes back as plan "pass": it opens what Pro
// does, so the page treats it as Pro (usePlan), and usePass says how long
// it has left.
type Me = { plan: Plan | 'pass'; passUntil?: number; passTestsLeft?: number };
let planRequest: { userId: string; me: Promise<Me> } | undefined;

async function fetchMe(): Promise<Me> {
  try {
    const response = await fetch(`${API_URL}/me`, { headers: await authHeaders() });
    return response.ok ? ((await response.json()) as Me) : { plan: 'free' };
  } catch {
    return { plan: 'free' };
  }
}

// refreshPlan asks /me again, for a page that knows the plan just changed:
// back from Stripe, the webhook that records the payment can land a moment
// after the visitor does.
const planListeners = new Set<() => void>();
export function refreshPlan(): void {
  planRequest = undefined;
  planListeners.forEach((listener) => listener());
}

// The signed-in visitor's /me answer: null while loading or signed out.
function useMe(): { signedIn: boolean | null; me: Me | null } {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const [me, setMe] = React.useState<Me | null>(null);
  const [version, setVersion] = React.useState(0);

  React.useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    planListeners.add(listener);
    return () => {
      planListeners.delete(listener);
    };
  }, []);

  React.useEffect(() => {
    if (!isLoaded) return;
    // Signed out, a pass key bought without an account still has a plan.
    const holder = isSignedIn && userId ? userId : passKey ? 'guest' : null;
    if (!holder) {
      planRequest = undefined;
      setMe(null);
      return;
    }
    if (planRequest?.userId !== holder) {
      planRequest = { userId: holder, me: fetchMe() };
    }
    let cancelled = false;
    planRequest.me.then((result) => {
      if (!cancelled) setMe(result);
    });
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, userId, version]);

  return { signedIn: isLoaded ? Boolean(isSignedIn) : null, me };
}

// Whether the visitor is signed in: null while that's loading.
export function useSignedIn(): boolean | null {
  return useMe().signedIn;
}

// The visitor's plan: null while loading, 'free' when signed out with no
// pass key. A day pass counts as Pro while it runs.
export function usePlan(): Plan | null {
  const { signedIn, me } = useMe();
  if (signedIn === false && !passKey) return 'free';
  if (!me) return null;
  return me.plan === 'pass' ? 'pro' : me.plan;
}

// The running day pass, or null: when it ends (Unix seconds) and how many of
// its tests are left.
export function usePass(): { until: number; testsLeft: number } | null {
  const { me } = useMe();
  if (me?.plan !== 'pass' || !me.passUntil) return null;
  return { until: me.passUntil, testsLeft: me.passTestsLeft ?? 0 };
}

// "5h left" or "40m left" for a pass ending at until (Unix seconds).
export function passTimeLeft(until: number): string {
  const minutes = Math.max(0, Math.round((until * 1000 - Date.now()) / 60000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h left` : `${minutes}m left`;
}

// The offer wherever a free visitor meets a country or extra they can't use:
// the $1.99 day pass, bought in place (startPass, through the link).
export function PassCta({ label = 'Every country, video and live, 48 hours: $1.99', className = 'picker-upsell-cta' }: { label?: string; className?: string }) {
  return (
    <a href="/pricing?buy=pass" className={className}>
      {label}
    </a>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden>
      <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
    </svg>
  );
}

// Shown next to the account menu for Pro members. Links to their plan page.
function ProBadge() {
  const plan = usePlan();
  const pass = usePass();
  if (pass) {
    return (
      <a
        href="/account"
        title={`48-hour pass: ${pass.testsLeft} tests left`}
        aria-label="48-hour pass: see how long it has left"
        className="inline-flex items-center gap-1 rounded-full bg-[#d03011] px-2.5 py-1 text-xs font-bold tracking-wide text-white shadow-sm hover:bg-[#b0280e]"
      >
        <StarIcon />
        PASS · {passTimeLeft(pass.until)}
      </a>
    );
  }
  if (plan !== 'pro') return null;
  return (
    <a
      href="/account"
      title="You're on Pro"
      aria-label="Pro plan: see your plan and billing"
      className="inline-flex items-center gap-1 rounded-full bg-[#d03011] px-2.5 py-1 text-xs font-bold tracking-wide text-white shadow-sm hover:bg-[#b0280e]"
    >
      <StarIcon />
      PRO
    </a>
  );
}

// "All countries $1.99" at the right end of the top bar, for anyone without
// a pass or Pro: it buys the day pass in place. Wide screens only, and not on
// the pricing page.
function GetProLink() {
  // Shown while the plan loads too, so the bar doesn't change once it does;
  // only someone with a pass or Pro sees it go.
  const plan = usePlan();
  if (plan === 'pro' || isPricingPage()) return null;
  return (
    <a href="/pricing?buy=pass" className="site-nav-cta hidden items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold lg:inline-flex">
      All countries
      <span className="rounded-full bg-white px-1.5 text-xs font-extrabold text-[#c2300f]">$1.99</span>
    </a>
  );
}

type BillingResponse = { url?: string; clientSecret?: string; passKey?: string };

async function requestBilling(path: string): Promise<BillingResponse> {
  let headers = await authHeaders();
  if (!headers.Authorization && path.startsWith('pass')) {
    // A key from a pop-up opened earlier, here or in another tab: buying on
    // the same key means the one kept is always the one paid for.
    const stored = readPassKey();
    if (stored) headers = { Authorization: `Guest ${stored}` };
  }
  const query = countOff ? `${path.includes('?') ? '&' : '?'}count=off` : '';
  const response = await fetch(`${API_URL}/billing/${path}${query}`, { method: 'POST', headers });
  if (!response.ok) {
    throw new Error((await response.text()).trim() || "Couldn't reach billing. Try again in a moment.");
  }
  return (await response.json()) as BillingResponse;
}

// Sends the visitor to Stripe: Checkout to start Pro, or the billing portal
// to manage it. The backend picks the portal for someone already on Pro.
export async function goToBilling(kind: 'checkout' | 'portal' | 'pass'): Promise<void> {
  const { url, passKey: newKey } = await requestBilling(kind);
  // A pass bought signed out goes on this key: keep it before leaving for
  // Stripe, so the pass is here when they come back.
  if (newKey && PASS_KEY_PATTERN.test(newKey)) savePassKey(newKey);
  if (url) window.location.assign(url);
}

function CardIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M2.5 10h19" />
    </svg>
  );
}

// Sign in when signed out, the account menu when signed in.
// Until Clerk loads, the signed-out controls are drawn as they will look, so
// the bar doesn't jump when they turn live. Most visitors are signed out.
export function AccountButton() {
  const { isLoaded } = useAuth();
  const signIn = (
    <button type="button" className="text-button hidden whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold lg:inline-flex">
      Sign in
    </button>
  );
  const signUp = (
    <button
      type="button"
      className="site-signup whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm font-semibold min-[380px]:px-3.5"
    >
      Sign up
    </button>
  );
  if (!isLoaded) {
    return (
      <>
        {signIn}
        {signUp}
        <GetProLink />
      </>
    );
  }
  return (
    <>
      {/* Phones show only sign up; Clerk's sign-up box links to sign in. */}
      <Show when="signed-out">
        <SignInButton mode="modal">{signIn}</SignInButton>
        <SignUpButton mode="modal">{signUp}</SignUpButton>
        <GetProLink />
      </Show>
      <Show when="signed-in">
        <span className="inline-flex items-center gap-2">
          <GetProLink />
          <ProBadge />
          <UserButton>
            <UserButton.MenuItems>
              <UserButton.Link label="Plan and billing" labelIcon={<CardIcon />} href="/account" />
            </UserButton.MenuItems>
          </UserButton>
        </span>
      </Show>
    </>
  );
}
