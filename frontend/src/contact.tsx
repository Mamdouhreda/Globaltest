import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AccountButton, AccountProvider } from './account';
import { SiteHeader } from './site-header';
import { renderWidget, turnstileEnabled, type Widget } from './turnstile';
import './styles.css';

// The contact page. contact.html holds the text; this adds the header and the
// form, which posts to /api/contact (worker/index.js) and lands in the
// support inbox. ?topic=refund (or another topic) picks the topic up front.

const TOPICS = [
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'complaint', label: 'Complaint' },
  { value: 'refund', label: 'Refund request' },
  { value: 'other', label: 'Something else' },
] as const;

type Topic = (typeof TOPICS)[number]['value'];

const HINTS: Record<Topic, string> = {
  suggestion: 'A country, a feature, anything that would make TestGlobally more useful to you.',
  complaint: "Tell us what went wrong and when. If it was a test, the page address and country help us find it.",
  refund: 'Use the email address on your TestGlobally account, and tell us which payment and why.',
  other: 'Questions, cancellations, account deletion or anything else.',
};

function initialTopic(): Topic {
  const asked = new URLSearchParams(window.location.search).get('topic');
  return TOPICS.find((topic) => topic.value === asked)?.value ?? 'suggestion';
}

function Header() {
  return (
    <header className="relative px-4 pb-10 pt-4 text-slate-800">
      <SiteHeader account={<AccountButton />} />
    </header>
  );
}

function ContactForm() {
  const [topic, setTopic] = useState<Topic>(initialTopic);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [checkError, setCheckError] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');
  const checkRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<Widget | undefined>(undefined);

  useEffect(() => {
    if (!turnstileEnabled || !checkRef.current) return;
    let cancelled = false;
    renderWidget(checkRef.current, 'contact', setToken)
      .then((widget) => (cancelled ? widget.remove() : (widgetRef.current = widget)))
      .catch(() => setCheckError("The human check couldn't load. Turn off any blocker for challenges.cloudflare.com, or email us."));
    return () => {
      cancelled = true;
      widgetRef.current?.remove();
      widgetRef.current = undefined;
    };
  }, []);

  const needsCheck = turnstileEnabled && !token;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (needsCheck) {
      setError('Please complete the human check first.');
      return;
    }
    setStatus('sending');
    setError('');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, name, email, message, website, turnstile: token ?? '' }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Your message couldn't be sent (error ${response.status}).`);
      setStatus('sent');
    } catch (err) {
      const text = err instanceof Error ? err.message : String(err);
      setError(text === 'Failed to fetch' ? "Your message couldn't be sent. Check your connection and try again." : text);
      setStatus('idle');
      // Each token passes once, so the next try needs a new one.
      setToken(null);
      widgetRef.current?.reset();
    }
  };

  if (status === 'sent') {
    return (
      <div className="contact-sent" role="status">
        <h2>Thanks, {name.split(' ')[0]}. Your message is on its way.</h2>
        <p>
          We'll reply to <strong>{email}</strong>, usually within 2 working days. If you don't see it, check your
          spam folder.
        </p>
      </div>
    );
  }

  return (
    <form className="contact-form" onSubmit={submit}>
      <fieldset>
        <legend>What's it about?</legend>
        <div className="contact-topics">
          {TOPICS.map((option) => (
            <label key={option.value} className="contact-topic">
              <input
                type="radio"
                name="topic"
                value={option.value}
                checked={topic === option.value}
                onChange={() => setTopic(option.value)}
              />
              {option.label}
            </label>
          ))}
        </div>
        <p className="contact-hint">{HINTS[topic]}</p>
      </fieldset>

      <div className="contact-row">
        <label>
          <span>Name</span>
          <input type="text" name="name" autoComplete="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span>Email</span>
          <input type="email" name="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
      </div>

      <label>
        <span>Message</span>
        <textarea name="message" rows={7} required minLength={10} maxLength={5000} value={message} onChange={(e) => setMessage(e.target.value)} />
      </label>

      {/* Hidden from people; only bots fill it in. */}
      <label className="contact-trap" aria-hidden="true">
        Website
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </label>

      {turnstileEnabled && <div ref={checkRef} className="contact-check" />}
      {checkError && <p className="contact-error">{checkError}</p>}
      {error && (
        <p className="contact-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="contact-submit" disabled={status === 'sending' || needsCheck}>
        {status === 'sending' ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AccountProvider>
      <Header />
    </AccountProvider>
  </React.StrictMode>,
);

createRoot(document.getElementById('contact-form')!).render(
  <React.StrictMode>
    <ContactForm />
  </React.StrictMode>,
);
