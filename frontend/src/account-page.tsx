import React from 'react';
import { createRoot } from 'react-dom/client';
import { SignInButton, useAuth, useUser } from '@clerk/react';
import { API_URL, AccountButton, AccountProvider, authHeaders, goToBilling } from './account';
import { SiteHeader } from './site-header';
import './styles.css';

// /account: the signed-in user's plan, when it renews or ends, this month's
// usage, and cancelling. Cancelling only stops the next renewal; the backend
// (backend/account.go) keeps Pro on until the paid-for month runs out.

type Details = {
  plan: 'free' | 'pro' | 'pass';
  // When a running 24-hour pass ends (Unix seconds)
  passUntil?: number;
  status?: string;
  periodEnd?: number;
  endsAt?: number;
  testsUsed: number;
  testsLimit?: number;
  hasBilling: boolean;
};

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
const formatDate = (seconds?: number) => (seconds ? dateFormat.format(new Date(seconds * 1000)) : '');

async function callAccount(path: string, method: 'GET' | 'POST' = 'GET'): Promise<Details> {
  const response = await fetch(`${API_URL}${path}`, { method, headers: await authHeaders() });
  if (!response.ok) {
    throw new Error((await response.text()).trim() || "Couldn't load your account. Try again in a moment.");
  }
  return (await response.json()) as Details;
}

function Card({ children }: { children: React.ReactNode }) {
  return <section className="plan-card text-left hover:transform-none">{children}</section>;
}

function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="mt-3 text-sm text-[#b42318]">
      {children}
    </p>
  );
}

function Usage({ used, limit, resetsOn }: { used: number; limit: number; resetsOn?: number }) {
  const percent = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold text-[#3a1408]">Tests this billing month</span>
        <span className="text-slate-600">
          {used} of {limit}
        </span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-[#fde3dc]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={used}
        aria-label="Tests used this billing month"
      >
        <div className="h-full rounded-full bg-[#d03011]" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {resetsOn ? `You get ${limit} new tests on ${formatDate(resetsOn)}.` : 'Your tests reset each time your plan renews.'}
      </p>
    </div>
  );
}

function Account() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();
  const [details, setDetails] = React.useState<Details | null>(null);
  const [loadError, setLoadError] = React.useState('');
  const [actionError, setActionError] = React.useState('');
  const [busy, setBusy] = React.useState<'' | 'cancel' | 'resume' | 'billing'>('');
  const [confirming, setConfirming] = React.useState(false);

  React.useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let cancelled = false;
    callAccount('/account')
      .then((d) => !cancelled && setDetails(d))
      .catch((err) => !cancelled && setLoadError(err instanceof Error ? err.message : String(err)));
    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn]);

  const change = async (kind: 'cancel' | 'resume') => {
    setBusy(kind);
    setActionError('');
    try {
      setDetails(await callAccount(`/account/${kind}`, 'POST'));
      setConfirming(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy('');
    }
  };

  const billing = async (kind: 'checkout' | 'portal' | 'pass') => {
    setBusy('billing');
    setActionError('');
    try {
      await goToBilling(kind);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
      setBusy('');
    }
  };

  if (!isLoaded) return <p className="text-slate-600">Loading…</p>;

  if (!isSignedIn) {
    return (
      <Card>
        <h2 className="text-xl font-bold text-[#3a1408]">Sign in to see your plan</h2>
        <p className="mt-2 text-sm text-slate-600">Your plan, renewal date and billing are here once you sign in.</p>
        <SignInButton mode="modal" forceRedirectUrl="/account" signUpForceRedirectUrl="/account">
          <button type="button" className="plan-cta is-primary w-full cursor-pointer">
            Sign in
          </button>
        </SignInButton>
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card>
        <ErrorText>{loadError}</ErrorText>
      </Card>
    );
  }
  if (!details) return <p className="text-slate-600">Loading your plan…</p>;

  const email = user?.primaryEmailAddress?.emailAddress;
  const signedInAs = email && <p className="mt-1 text-sm text-slate-500">Signed in as {email}</p>;

  if (details.plan === 'pass') {
    const limit = details.testsLimit ?? 50;
    const ends = details.passUntil ? new Date(details.passUntil * 1000) : undefined;
    return (
      <Card>
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your plan</p>
        <h2 className="mt-1 text-2xl font-bold text-[#3a1408]">24-hour pass</h2>
        {signedInAs}
        <p className="mt-4 text-sm text-slate-700">
          Every country, the scrolling video and live browsing
          {ends && <> until <strong>{ends.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</strong></>}. It
          doesn't renew, so there's nothing to cancel.
        </p>
        <div className="mt-6">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold text-[#3a1408]">Tests on this pass</span>
            <span className="text-slate-600">
              {details.testsUsed} of {limit}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#fde3dc]" role="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={details.testsUsed} aria-label="Tests used on this pass">
            <div className="h-full rounded-full bg-[#d03011]" style={{ width: `${Math.min(100, Math.round((details.testsUsed / limit) * 100))}%` }} />
          </div>
        </div>
        <button type="button" onClick={() => billing('checkout')} disabled={busy !== ''} className="plan-cta is-primary w-full cursor-pointer disabled:cursor-wait disabled:opacity-70">
          {busy === 'billing' ? 'Opening Stripe…' : 'Get Pro, $9/month: 1,000 tests'}
        </button>
        <button type="button" onClick={() => billing('pass')} disabled={busy !== ''} className="plan-cta w-full cursor-pointer disabled:opacity-70">
          Add 24 hours, $1.99
        </button>
        {actionError && <ErrorText>{actionError}</ErrorText>}
      </Card>
    );
  }

  if (details.plan === 'free') {
    return (
      <Card>
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your plan</p>
        <h2 className="mt-1 text-2xl font-bold text-[#3a1408]">Free</h2>
        {signedInAs}
        <p className="mt-4 text-sm text-slate-700">
          Test from the US and UK, 12 tests a day (one test is one country), plus 5 free tests a month from any other country. Pro adds every
          country, a scrolling video and 1,000 tests a month for $9 a month.
        </p>
        <button type="button" onClick={() => billing('checkout')} disabled={busy !== ''} className="plan-cta is-primary w-full cursor-pointer disabled:cursor-wait disabled:opacity-70">
          {busy === 'billing' ? 'Opening Stripe…' : 'Get Pro'}
        </button>
        <button type="button" onClick={() => billing('pass')} disabled={busy !== ''} className="plan-cta w-full cursor-pointer disabled:opacity-70">
          Or 24 hours for $1.99, no subscription
        </button>
        {details.hasBilling && (
          <button type="button" onClick={() => billing('portal')} disabled={busy !== ''} className="plan-cta w-full cursor-pointer disabled:opacity-70">
            Past invoices
          </button>
        )}
        {actionError && <ErrorText>{actionError}</ErrorText>}
      </Card>
    );
  }

  const ending = Boolean(details.endsAt);
  const pastDue = details.status === 'past_due';

  return (
    <Card>
      <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your plan</p>
      <h2 className="mt-1 text-2xl font-bold text-[#3a1408]">
        Pro <span className="text-base font-medium text-slate-600">· $9 a month</span>
      </h2>
      {signedInAs}

      {pastDue ? (
        <p className="mt-4 rounded-xl bg-[#fff3f0] px-4 py-3 text-sm text-[#7c2d12]">
          Your last payment didn't go through. Stripe will try again. Update your card so you don't lose Pro.
        </p>
      ) : ending ? (
        <p className="mt-4 rounded-xl bg-[#fff3f0] px-4 py-3 text-sm text-[#7c2d12]">
          Your subscription is cancelled. You keep Pro until <strong>{formatDate(details.endsAt)}</strong>, then your account moves
          to Free. You won't be charged again.
        </p>
      ) : (
        details.periodEnd && (
          <p className="mt-4 text-sm text-slate-700">
            Renews on <strong>{formatDate(details.periodEnd)}</strong>.
          </p>
        )
      )}

      {details.testsLimit ? <Usage used={details.testsUsed} limit={details.testsLimit} resetsOn={ending ? undefined : details.periodEnd} /> : null}

      {ending ? (
        <button type="button" onClick={() => change('resume')} disabled={busy !== ''} className="plan-cta is-primary w-full cursor-pointer disabled:cursor-wait disabled:opacity-70">
          {busy === 'resume' ? 'Keeping Pro…' : 'Keep Pro'}
        </button>
      ) : null}

      <button type="button" onClick={() => billing('portal')} disabled={busy !== ''} className="plan-cta w-full cursor-pointer disabled:opacity-70">
        {busy === 'billing' ? 'Opening Stripe…' : pastDue ? 'Update your card' : 'Card and invoices'}
      </button>

      {!ending &&
        (confirming ? (
          <div className="mt-5 rounded-xl border border-[#f3c7bb] px-4 py-4">
            <p className="text-sm font-semibold text-[#3a1408]">Cancel your subscription?</p>
            <p className="mt-1 text-sm text-slate-700">
              {details.periodEnd
                ? `You keep Pro until ${formatDate(details.periodEnd)}. After that your account moves to Free and you won't be charged again.`
                : "You keep Pro until the end of the month you've paid for, then your account moves to Free."}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => change('cancel')}
                disabled={busy !== ''}
                className="plan-cta mt-0 flex-1 cursor-pointer disabled:cursor-wait disabled:opacity-70"
              >
                {busy === 'cancel' ? 'Cancelling…' : 'Yes, cancel'}
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={busy !== ''} className="plan-cta is-primary mt-0 flex-1 cursor-pointer">
                Keep Pro
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="mt-4 w-full cursor-pointer text-center text-sm font-medium text-slate-500 underline-offset-2 hover:text-[#aa280e] hover:underline"
          >
            Cancel subscription
          </button>
        ))}

      {actionError && <ErrorText>{actionError}</ErrorText>}
    </Card>
  );
}

function Page() {
  return (
    <main className="relative min-h-screen px-4 pb-16 pt-4 text-slate-800">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="glow glow-red" />
        <div className="glow glow-rose" />
        <div className="glow glow-peach" />
      </div>

      <SiteHeader account={<AccountButton />} />

      <div className="relative mx-auto mt-10 max-w-md sm:mt-14">
        <h1 className="mb-6 text-3xl font-bold tracking-tight text-[#3a1408]">Plan and billing</h1>
        <Account />
        <p className="mt-6 text-center text-sm text-slate-500">
          Questions about billing? <a href="mailto:support@testglobally.com" className="underline underline-offset-2">Email us</a>.
          See <a href="/terms#refunds" className="underline underline-offset-2">cancelling and refunds</a>.
        </p>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AccountProvider>
      <Page />
    </AccountProvider>
  </React.StrictMode>,
);
