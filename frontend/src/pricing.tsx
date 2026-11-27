import React from 'react';
import { createRoot } from 'react-dom/client';
import { BR, DE, IN, US } from 'country-flag-icons/react/3x2';
import './guide';
import { useAuth, useClerk } from '@clerk/react';
import { AccountButton, AccountProvider, goToBilling, usePlan } from './account';
import { Logo } from './logo';
import './styles.css';

type Plan = {
  name: string;
  tagline: string;
  // Dollars per month; 0 for the free plan
  monthly: number;
  note: string;
  cta: string;
  // Where the button goes; left out while the plan can't be bought yet
  href?: string;
  popular?: boolean;
  features: string[];
};

const PLANS: Plan[] = [
  {
    name: 'Free',
    tagline: 'Try it now. No sign-up, no card.',
    monthly: 0,
    note: 'Your tests reset every day',
    cta: 'Start testing',
    href: '/',
    features: [
      '4 countries: US, UK, Germany and India',
      '12 tests a day (1 test = 1 country)',
      'Screenshot and load time',
      'Results kept for 1 day',
    ],
  },
  {
    name: 'Pro',
    tagline: 'Every country, plus video.',
    monthly: 9,
    note: 'Founding price, yours for as long as you stay',
    cta: 'Get Pro',
    popular: true,
    features: [
      'Every country we run, and each new one we add',
      '1,000 tests a month (1 test = 1 country)',
      'Scrolling video of the whole page',
      'Screenshot and load time',
    ],
  },
];

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="mt-0.5 size-5 shrink-0 text-[#d03011]" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

// The Pro button. Signed out, it opens sign-in and comes back here with
// ?checkout=1, which goes straight on to Stripe. Signed in, it goes to
// Stripe Checkout, or to the account page for someone already on Pro.
function ProButton() {
  const { isLoaded, isSignedIn } = useAuth();
  const clerk = useClerk();
  const plan = usePlan();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const go = React.useCallback(async (kind: 'checkout' | 'portal') => {
    setBusy(true);
    setError('');
    try {
      await goToBilling(kind);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }, []);

  // Back from sign-in: carry on to checkout once the plan is known.
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!isSignedIn || plan === null || !params.has('checkout')) return;
    params.delete('checkout');
    const rest = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''));
    if (plan === 'free') go('checkout');
  }, [isSignedIn, plan, go]);

  const onClick = () => {
    if (!isSignedIn) {
      const back = `${window.location.pathname}?checkout=1`;
      clerk.openSignIn({ forceRedirectUrl: back, signUpForceRedirectUrl: back });
      return;
    }
    if (plan === 'pro') {
      window.location.assign('/account');
      return;
    }
    go('checkout');
  };

  const label = busy ? 'Opening Stripe…' : plan === 'pro' ? 'Manage your plan' : 'Get Pro';
  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={!isLoaded || (isSignedIn && plan === null) || busy}
        className="plan-cta is-primary w-full cursor-pointer disabled:cursor-wait disabled:opacity-70"
      >
        {label}
      </button>
      {plan === 'pro' && <p className="mt-2 text-center text-sm font-medium text-[#3a1408]">You're on Pro.</p>}
      {error && (
        <p role="alert" className="mt-2 text-center text-sm text-[#b42318]">
          {error}
        </p>
      )}
    </>
  );
}

function PlanCard({ plan }: { plan: Plan }) {
  return (
    <article className={`plan-card ${plan.popular ? 'is-popular' : ''}`}>
      {plan.popular && <p className="popular-badge">Founding price</p>}
      <h2 className="text-xl font-bold text-[#3a1408]">{plan.name}</h2>
      <p className="mt-1 text-sm text-slate-600">{plan.tagline}</p>

      <p className="mt-5 flex items-baseline gap-1">
        <span className="text-5xl font-bold tracking-tight text-[#3a1408]">${plan.monthly}</span>
        <span className="text-sm font-medium text-slate-600">{plan.monthly === 0 ? 'forever' : '/ month'}</span>
      </p>
      <p className="mt-1 h-5 text-sm text-slate-500">{plan.note}</p>

      {plan.name === 'Pro' ? (
        <ProButton />
      ) : plan.href ? (
        <a href={plan.href} className={`plan-cta ${plan.popular ? 'is-primary' : ''}`}>
          {plan.cta}
        </a>
      ) : (
        <span className={`plan-cta is-disabled ${plan.popular ? 'is-primary' : ''}`} aria-disabled="true">
          {plan.cta}
        </span>
      )}

      <ul className="mt-6 space-y-3 text-sm text-slate-700">
        {plan.features.map((feature) => (
          <li key={feature} className="flex gap-2.5">
            <CheckIcon />
            {feature}
          </li>
        ))}
      </ul>
    </article>
  );
}

function Pricing() {
  return (
    <main className="relative px-4 pb-16 pt-4 text-slate-800">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="glow glow-red" />
        <div className="glow glow-rose" />
        <div className="glow glow-peach" />
      </div>

      <div className="relative mx-auto flex max-w-6xl items-center gap-2.5">
        <a href="/" className="flex items-center gap-2.5">
          <Logo flags={[<US />, <DE />, <IN />, <BR />]} />
          <span className="text-lg font-bold tracking-tight text-[#3a1408]">TestGlobally</span>
        </a>
        <nav className="ml-auto flex items-center gap-1">
          <a href="/" className="text-button rounded-full px-3 py-1.5 text-sm font-semibold">
            Run a test
          </a>
          <AccountButton />
        </nav>
      </div>

      <div className="relative mx-auto mt-10 flex max-w-3xl flex-col items-center text-center sm:mt-14">
        <h1 className="text-balance text-3xl font-bold tracking-tight text-[#3a1408] sm:text-[40px]">
          Try 4 countries free. Pay only when you want the rest.
        </h1>
        <p className="mt-3 max-w-2xl text-base text-slate-700 sm:text-lg">
          Test your site from the US, UK, Germany and India for free. Pro unlocks every other country and a scrolling video.
        </p>
      </div>

      <div className="relative mx-auto mt-10 grid max-w-3xl items-start gap-5 md:grid-cols-2">
        {PLANS.map((plan) => (
          <PlanCard key={plan.name} plan={plan} />
        ))}
      </div>

    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AccountProvider>
      <Pricing />
    </AccountProvider>
  </React.StrictMode>,
);
