import React from 'react';
import { ClerkProvider, Show, SignInButton, UserButton, useAuth } from '@clerk/react';

// Accounts are only needed for Pro: free tests work signed out. Clerk shows
// the sign-in box (Google, email and the rest are switched on in the Clerk
// dashboard), and the backend checks the session token on each request.

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8080';
const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

export type Plan = 'free' | 'pro';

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

// The visitor's plan: null while loading, 'free' when signed out.
export function usePlan(): Plan | null {
  const { isLoaded, isSignedIn } = useAuth();
  const [plan, setPlan] = React.useState<Plan | null>(null);

  React.useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setPlan('free');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`${API_URL}/me`, { headers: await authHeaders() });
        const data = response.ok ? ((await response.json()) as { plan: Plan }) : { plan: 'free' as Plan };
        if (!cancelled) setPlan(data.plan);
      } catch {
        if (!cancelled) setPlan('free');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn]);

  return plan;
}

// Sends the visitor to Stripe: Checkout to start Pro, or the billing portal
// to manage it. The backend picks the portal for someone already on Pro.
export async function goToBilling(kind: 'checkout' | 'portal'): Promise<void> {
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
export function AccountButton() {
  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button type="button" className="text-button rounded-full px-3 py-1.5 text-sm font-semibold">
            Sign in
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <UserButton>
          <UserButton.MenuItems>
            <UserButton.Link label="Plan and billing" labelIcon={<CardIcon />} href="/account" />
          </UserButton.MenuItems>
        </UserButton>
      </Show>
    </>
  );
}
