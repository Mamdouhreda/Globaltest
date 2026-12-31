import React from 'react';
import { createRoot } from 'react-dom/client';
import { loadStripe } from '@stripe/stripe-js/pure';
import { AU, BR, CA, CH, CL, DE, ES, FR, GB, HK, ID, IE, IN, IT, JP, KR, MX, MY, NZ, SE, SG, TH, TW, US, ZA } from 'country-flag-icons/react/3x2';

// The $1.99 day pass, paid for without leaving the page: what it opens on one
// side, Stripe's own payment form (Embedded Checkout) on the other. The card
// fields are Stripe's iframe, so card details never touch this site. Once
// paid, Stripe sends the page to /?pass=welcome, which turns the pass on and
// runs the test they were setting up (main.tsx).
//
// Loaded only when someone goes to pay (startPass in account.tsx), so Stripe's
// script isn't on any page before that.

// Every country a pass opens. Keep in step with COUNTRIES in main.tsx.
const FLAGS = [US, GB, DE, FR, ES, IT, IE, CH, SE, CA, MX, BR, CL, IN, JP, KR, SG, HK, TW, TH, MY, ID, AU, NZ, ZA];

const INCLUDED = [
  'Up to 50 tests, from any country',
  'Scroll videos of the whole page',
  'Live browser: click around your site yourself',
  'No account needed',
];

// A free way on from the pop-up, for a visitor who still has their free test:
// closes it and swaps their free country for the one they pressed.
export type FreeChoice = { label: string; onPick: () => void };

type Props = {
  freeChoice?: FreeChoice;
  publishableKey: string;
  // Starts a checkout and returns its client secret.
  createSession: () => Promise<string>;
  // Stripe's full page instead, if its form can't load here.
  onHosted: () => void;
};

let stripePromise: ReturnType<typeof loadStripe> | undefined;

function getStripe(key: string) {
  stripePromise ??= loadStripe(key);
  // A failed load (offline, a content blocker) isn't kept, so they can retry.
  stripePromise.catch(() => {
    stripePromise = undefined;
  });
  return stripePromise;
}

function TrustIcon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

function PayDialog({ publishableKey, createSession, onHosted, freeChoice, onClose }: Props & { onClose: () => void }) {
  const formRef = React.useRef<HTMLDivElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const [error, setError] = React.useState('');
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let closed = false;
    let checkout: { mount: (el: HTMLElement) => void; destroy: () => void } | undefined;
    (async () => {
      try {
        // Stripe first: if its script is blocked, no checkout is started.
        const stripe = await getStripe(publishableKey).catch(() => null);
        if (closed) return;
        if (!stripe) throw new Error("The payment form couldn't load here. A content blocker may be stopping it.");
        const clientSecret = await createSession();
        if (closed) return;
        checkout = await stripe.initEmbeddedCheckout({ clientSecret });
        if (closed || !formRef.current) checkout.destroy();
        else checkout.mount(formRef.current);
      } catch (err) {
        if (!closed) setError(err instanceof Error ? err.message : "Couldn't load the payment form.");
      }
    })();
    return () => {
      closed = true;
      checkout?.destroy();
    };
  }, [attempt, publishableKey, createSession]);

  React.useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [onClose]);

  return (
    // Clicking outside doesn't close it: half-typed card details would be lost.
    <div className="pay-backdrop">
      <div className="pay-dialog" role="dialog" aria-modal="true" aria-labelledby="pay-title">
        <button ref={closeRef} type="button" className="pay-close" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <section className="pay-summary">
          <p className="pay-eyebrow">48-hour pass</p>
          <h2 id="pay-title">Open all {FLAGS.length} countries</h2>
          <p className="pay-price">
            <strong>$1.99</strong> paid once, nothing renews
          </p>
          <div className="pay-flags" aria-hidden>
            {FLAGS.map((Flag, i) => (
              <Flag key={i} />
            ))}
          </div>
          <ul>
            {INCLUDED.map((item) => (
              <li key={item}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
                {item}
              </li>
            ))}
          </ul>
          <ul className="pay-trust">
            <li>
              <TrustIcon d="M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5z" />
              Card details go straight to Stripe. We never see them.
            </li>
            <li>
              <TrustIcon d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" />
              <span>
                Doesn't work for you? Email{' '}
                <a href="mailto:support@testglobally.com">support@testglobally.com</a> within 7 days for a full refund.
              </span>
            </li>
          </ul>
          <p className="pay-small">
            Your pass starts as soon as you pay. <a href="/terms" target="_blank" rel="noopener">Terms</a>
          </p>
          {freeChoice && (
            <button
              type="button"
              className="pay-free"
              onClick={() => {
                onClose();
                freeChoice.onPick();
              }}
            >
              {freeChoice.label}
            </button>
          )}
        </section>
        <section className="pay-form" aria-label="Payment">
          {error ? (
            <div className="pay-error" role="alert">
              <p>{error}</p>
              <button
                type="button"
                className="plan-cta is-primary"
                onClick={() => {
                  setError('');
                  setAttempt((n) => n + 1);
                }}
              >
                Try again
              </button>
              <button type="button" className="plan-cta" onClick={onHosted}>
                Pay on Stripe's page instead
              </button>
            </div>
          ) : (
            <>
              {/* Behind the form, which covers it once Stripe has drawn it. */}
              <p className="pay-loading" role="status">
                <span className="pay-spinner" aria-hidden />
                Loading secure payment…
              </p>
              <div ref={formRef} className="pay-stripe" />
            </>
          )}
        </section>
      </div>
    </div>
  );
}

let isOpen = false;

export function openPayDialog(props: Props): void {
  if (isOpen) return;
  isOpen = true;
  const opener = document.activeElement as HTMLElement | null;
  // An open <dialog> sits above everything else on the page, this included.
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((dialog) => dialog.close());

  // Not a <dialog> itself: Stripe adds its bank-check (3D Secure) windows to
  // the end of <body>, and showModal() would leave them underneath and
  // unclickable. So the page behind is made inert by hand, except for what
  // Stripe put there.
  const behind = [...document.body.children].filter(
    (el): el is HTMLElement =>
      el instanceof HTMLElement && !el.inert && !el.matches('script, iframe') && !el.querySelector('iframe[name^="__privateStripe"]'),
  );
  behind.forEach((el) => (el.inert = true));
  document.documentElement.classList.add('is-pay-open');

  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const close = () => {
    if (!isOpen) return;
    isOpen = false;
    root.unmount();
    host.remove();
    behind.forEach((el) => (el.inert = false));
    document.documentElement.classList.remove('is-pay-open');
    if (opener?.isConnected) opener.focus();
  };
  root.render(<PayDialog {...props} onClose={close} />);
}
