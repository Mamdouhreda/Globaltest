import React from 'react';
import { createRoot } from 'react-dom/client';
import './guide';
import { useAuth, useClerk } from '@clerk/react';
import { AccountButton, AccountProvider, countEvent, goToBilling, passTimeLeft, usePass, usePlan } from './account';
import msnUs from './assets/example-msn-us.png';
import msnBrazil from './assets/example-msn-brazil.png';
import msnGermany from './assets/example-msn-germany.png';
import msnIndia from './assets/example-msn-india.png';
import { SiteHeader } from './site-header';
import './styles.css';

type Plan = {
  name: string;
  tagline: string;
  // Dollars per month; 0 for the free plan
  monthly: number;
  // What the price is for, when it isn't a month
  per?: string;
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
      '2 countries: the US and UK',
      '5 tests a month from any other country, with a free account',
      '12 tests a day (1 test = 1 country)',
      'Screenshot and load time',
      'Results kept for 1 day',
    ],
  },
  {
    name: '24-hour pass',
    tagline: 'One site to check today? Pay once.',
    monthly: 1.99,
    per: 'once',
    note: 'No subscription, nothing to cancel',
    cta: 'Get a pass',
    features: [
      'Every country, for 24 hours',
      '50 tests (1 test = 1 country)',
      'Scrolling video of the whole page',
      'Live browser in the country, 3 sessions',
      'Buy another any time to add 24 hours',
    ],
  },
  {
    name: 'Pro',
    tagline: 'Every country, plus video and live browsing.',
    monthly: 9,
    note: 'Founding price, yours for as long as you stay',
    cta: 'Get Pro',
    popular: true,
    features: [
      'Every country we run, and each new one we add',
      '1,000 tests a month (1 test = 1 country)',
      'Scrolling video of the whole page',
      'Live browser in the country: click, scroll and type on your site, 12 sessions a month',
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
  // A day pass shows as Pro elsewhere, but here its holder can still subscribe.
  const pass = usePass();
  const onPro = plan === 'pro' && !pass;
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
    if (!onPro) go('checkout');
  }, [isSignedIn, plan, onPro, go]);

  const onClick = () => {
    if (!onPro) countEvent('get_pro_click');
    if (!isSignedIn) {
      const back = `${window.location.pathname}?checkout=1`;
      clerk.openSignIn({ forceRedirectUrl: back, signUpForceRedirectUrl: back });
      return;
    }
    if (onPro) {
      window.location.assign('/account');
      return;
    }
    go('checkout');
  };

  const label = busy ? 'Opening Stripe…' : onPro ? 'Manage your plan' : 'Get Pro';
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
      {onPro && <p className="mt-2 text-center text-sm font-medium text-[#3a1408]">You're on Pro.</p>}
      {/* What happens next, so the sign-in box and Stripe aren't a surprise */}
      {!onPro && plan !== null && (
        <p className="mt-2 text-center text-xs text-slate-600">
          {isSignedIn ? 'Secure payment with Stripe. ' : 'Sign in or create an account, then pay securely with Stripe. '}
          Cancel any time.
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-center text-sm text-[#b42318]">
          {error}
        </p>
      )}
    </>
  );
}

// The 24-hour pass button. Like ProButton, signed out it opens sign-in and
// comes back with ?buy=pass, which goes straight on to Stripe. Links to the
// pass from elsewhere on the site (PassLink) arrive the same way.
function PassButton() {
  const { isLoaded, isSignedIn } = useAuth();
  const clerk = useClerk();
  const plan = usePlan();
  const pass = usePass();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const buy = React.useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      await goToBilling('pass');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }, []);

  const signInFirst = React.useCallback(() => {
    const back = `${window.location.pathname}?buy=pass`;
    clerk.openSignIn({ forceRedirectUrl: back, signUpForceRedirectUrl: back });
  }, [clerk]);

  // Arrived with ?buy=pass: carry on to Stripe, signing in first if needed.
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!isLoaded || params.get('buy') !== 'pass') return;
    if (isSignedIn && plan === null) return;
    params.delete('buy');
    const rest = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''));
    document.getElementById('pass')?.scrollIntoView({ block: 'center' });
    if (!isSignedIn) signInFirst();
    else if (plan === 'free' || pass) buy();
  }, [isLoaded, isSignedIn, plan, pass, buy, signInFirst]);

  const onPro = plan === 'pro' && !pass;
  const label = busy ? 'Opening Stripe…' : pass ? 'Add 24 hours, $1.99' : 'Get a pass, $1.99';
  return (
    <>
      <button
        type="button"
        onClick={() => (isSignedIn ? buy() : signInFirst())}
        disabled={!isLoaded || (isSignedIn && plan === null) || busy || onPro}
        className="plan-cta w-full cursor-pointer disabled:cursor-not-allowed disabled:opacity-70"
      >
        {label}
      </button>
      <p className="mt-2 text-center text-xs text-slate-600">
        {onPro
          ? "You're on Pro, which already covers this."
          : pass
            ? `Your pass has ${passTimeLeft(pass.until)} and ${pass.testsLeft} tests.`
            : isSignedIn
              ? 'One secure payment with Stripe.'
              : 'Sign in or create an account, then pay once with Stripe.'}
      </p>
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
    <article id={plan.per ? 'pass' : undefined} className={`plan-card ${plan.popular ? 'is-popular' : ''}`}>
      {plan.popular && <p className="popular-badge">Founding price</p>}
      <h2 className="text-xl font-bold text-[#3a1408]">{plan.name}</h2>
      <p className="mt-1 text-sm text-slate-600">{plan.tagline}</p>

      <p className="mt-5 flex items-baseline gap-1">
        <span className="text-5xl font-bold tracking-tight text-[#3a1408]">${plan.monthly}</span>
        <span className="text-sm font-medium text-slate-600">{plan.per ?? (plan.monthly === 0 ? 'forever' : '/ month')}</span>
      </p>
      <p className="mt-1 h-5 text-sm text-slate-500">{plan.note}</p>

      {plan.name === 'Pro' ? (
        <ProButton />
      ) : plan.per ? (
        <PassButton />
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

// A real test, so the visitor sees what the countries are worth before paying:
// one site, four countries, four different pages.
const EXAMPLE = [
  { country: 'United States', screenshot: msnUs, ms: 6903, free: true },
  { country: 'Brazil', screenshot: msnBrazil, ms: 1527, free: false },
  { country: 'Germany', screenshot: msnGermany, ms: 1233, free: false },
  { country: 'India', screenshot: msnIndia, ms: 1241, free: false },
];

function ProExample() {
  return (
    <section aria-labelledby="pro-example" className="relative mx-auto mt-16 max-w-5xl text-center">
      <h2 id="pro-example" className="text-2xl font-bold tracking-tight text-[#3a1408]">
        One site, four countries, four different pages
      </h2>
      <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-700">
        msn.com tested on 4 November 2026. Each country got its own language, news and load time. With Pro you see this
        for your own site, from every country, whenever you like.
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {EXAMPLE.map((shot) => (
          <figure key={shot.country} className="overflow-hidden rounded-2xl border border-[rgb(142_33_11/0.12)] bg-white text-left shadow-sm">
            <img
              src={shot.screenshot}
              alt={`msn.com as seen from ${shot.country}`}
              loading="lazy"
              className="aspect-[16/9] w-full object-cover object-top"
            />
            <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <strong className="font-semibold text-[#3a1408]">{shot.country}</strong>
              <span className="text-slate-600">
                {(shot.ms / 1000).toFixed(1)}s · {shot.free ? 'Free' : 'Pro'}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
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

      <SiteHeader account={<AccountButton />} />

      <div className="relative mx-auto mt-10 flex max-w-3xl flex-col items-center text-center sm:mt-14">
        <h1 className="text-balance text-3xl font-bold tracking-tight text-[#3a1408] sm:text-[40px]">
          Try the US and UK free. Pay only when you want the rest.
        </h1>
        <p className="mt-3 max-w-2xl text-base text-slate-700 sm:text-lg">
          Test your site from the US and UK for free. A free account adds 5 tests a month from 22 more countries. Need
          them all today? A 24-hour pass is $1.99, once. Testing often? Pro unlocks everything for $9 a month.
        </p>
      </div>

      <div className="relative mx-auto mt-10 grid max-w-5xl items-start gap-5 md:grid-cols-3">
        {PLANS.map((plan) => (
          <PlanCard key={plan.name} plan={plan} />
        ))}
      </div>

      <ProExample />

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
