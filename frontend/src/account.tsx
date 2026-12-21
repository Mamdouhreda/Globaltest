import React from 'react';
import { ClerkProvider, Show, SignInButton, SignUpButton, UserButton, useAuth, useClerk } from '@clerk/react';

// The US and UK work signed out; other countries need a free account (5 tests
// a month) or Pro. Clerk shows
// the sign-in box (Google, email and the rest are switched on in the Clerk
// dashboard), and the backend checks the session token on each request.

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8080';
const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

export type Plan = 'free' | 'pro';

// Adds one to today's count of a step on the way to Pro (backend/stats.go):
// a bare total, nothing about who. sendBeacon goes out even as the page
// navigates away, never holds the page up, and its failures are ignored, so
// counting can't get in the way. text/plain keeps it a simple request, with
// no CORS preflight.
export function countEvent(name: 'pricing_click' | 'get_pro_click' | 'live_click'): void {
  try {
    navigator.sendBeacon(`${API_URL}/event`, new Blob([JSON.stringify({ name })], { type: 'text/plain' }));
  } catch {
    // Counting is best effort.
  }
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

// Code outside React (runTest in main.tsx) reads the signed-in user's token
// through this, set by TokenBridge below.
let tokenGetter: (() => Promise<string | null>) | undefined;

function TokenBridge() {
  const { getToken } = useAuth();
  tokenGetter = getToken;
  return null;
}

export function AccountProvider({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider publishableKey={PUBLISHABLE_KEY} appearance={{ variables: { colorPrimary: '#d03011' } }}>
      <TokenBridge />
      {children}
    </ClerkProvider>
  );
}

// The Authorization header for a signed-in visitor; empty when signed out.
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await tokenGetter?.();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// One /me request per page and signed-in user, shared by every component
// that asks (the header badge and the pricing cards both do).
// A free account also gets a few free tests a month from Pro countries.
// A day pass ($1.99, 24 hours) comes back as plan "pass": it opens what Pro
// does, so the page treats it as Pro (usePlan), and usePass says how long
// it has left.
type Me = { plan: Plan | 'pass'; proTrialsLeft?: number; passUntil?: number; passTestsLeft?: number };
let planRequest: { userId: string; me: Promise<Me> } | undefined;

async function fetchMe(): Promise<Me> {
  try {
    const response = await fetch(`${API_URL}/me`, { headers: await authHeaders() });
    return response.ok ? ((await response.json()) as Me) : { plan: 'free', proTrialsLeft: 0 };
  } catch {
    return { plan: 'free', proTrialsLeft: 0 };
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
    if (!isSignedIn || !userId) {
      planRequest = undefined;
      setMe(null);
      return;
    }
    if (planRequest?.userId !== userId) {
      planRequest = { userId, me: fetchMe() };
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

// Free tests from Pro countries this month: for a signed-in free user, what
// /me says is left; undefined when signed out (the page keeps that count
// itself), null while loading.
export function useAccountTrials(): { signedIn: boolean | null; left: number | null | undefined } {
  const { signedIn, me } = useMe();
  if (signedIn === null) return { signedIn, left: null };
  if (!signedIn) return { signedIn, left: undefined };
  return { signedIn, left: me ? (me.proTrialsLeft ?? 0) : null };
}

// Opens Clerk's sign-up box from code, for a test that needs an account.
export function useOpenSignUp(): () => void {
  const clerk = useClerk();
  return () => clerk.openSignUp();
}

// An inline link that opens Clerk's sign-up box, for use inside a sentence.
export function SignUpLink({ children }: { children: React.ReactNode }) {
  return (
    <SignUpButton mode="modal">
      <button type="button" className="signup-link">
        {children}
      </button>
    </SignUpButton>
  );
}

// Opens Clerk's sign-up box, for the free account's monthly Pro-country tests.
export function SignUpFreeButton({ label = 'Get 5 free tests a month' }: { label?: string }) {
  return (
    <SignUpButton mode="modal">
      <button type="button" className="picker-upsell-cta picker-signup-cta">
        {label}
      </button>
    </SignUpButton>
  );
}

// Whether the visitor is signed in: null while that's loading.
export function useSignedIn(): boolean | null {
  return useMe().signedIn;
}

// The visitor's plan: null while loading, 'free' when signed out. A day
// pass counts as Pro while it runs.
export function usePlan(): Plan | null {
  const { signedIn, me } = useMe();
  if (signedIn === false) return 'free';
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

// Next to every Pro offer: the one-off option, for a visitor with one site to
// check today. The pricing page takes it from there (sign-in, then Stripe).
export function PassLink() {
  return (
    <a href="/pricing?buy=pass" className="pass-link">
      or 24 hours for $1.99, no subscription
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
        title={`24-hour pass: ${pass.testsLeft} tests left`}
        aria-label="24-hour pass: see how long it has left"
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

// "Get Pro $9" at the right end of the top bar, for anyone not on Pro yet.
// Wide screens only, and not on the pricing page it links to.
function GetProLink() {
  // Shown while the plan loads too, so the bar doesn't change once it does;
  // only a Pro member sees it go.
  const plan = usePlan();
  if (plan === 'pro' || window.location.pathname.replace(/\.html$/, '').replace(/\/$/, '') === '/pricing') return null;
  return (
    <a href="/pricing" className="site-nav-cta hidden items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold lg:inline-flex">
      Get Pro
      <span className="rounded-full bg-white px-1.5 text-xs font-extrabold text-[#c2300f]">$9</span>
    </a>
  );
}

// Sends the visitor to Stripe: Checkout to start Pro, or the billing portal
// to manage it. The backend picks the portal for someone already on Pro.
export async function goToBilling(kind: 'checkout' | 'portal' | 'pass'): Promise<void> {
  const response = await fetch(`${API_URL}/billing/${kind}`, { method: 'POST', headers: await authHeaders() });
  if (!response.ok) {
    throw new Error((await response.text()).trim() || "Couldn't reach billing. Try again in a moment.");
  }
  const { url } = (await response.json()) as { url: string };
  window.location.assign(url);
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
      title="Free account: 5 tests a month from any country"
      className="site-signup whitespace-nowrap rounded-full px-2.5 py-1.5 text-sm font-semibold min-[380px]:px-3.5"
    >
      Sign up free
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
      {/* Sign up is the one to see: a free account gets 5 tests a month from
          any country. Phones show only it; Clerk's sign-up box links to sign in. */}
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
