// The site is static files, except POST /api/contact (the contact form at
// /contact) and /api/live/connect (the live browsing relay, worker/live.js).
// The contact form checks the Turnstile token, then emails the message to the
// support inbox through Cloudflare Email Routing (the SUPPORT_EMAIL binding in
// wrangler.jsonc). Only /api/* runs this code (assets.run_worker_first), so
// every other request is still a free static-asset request.
//
// Secrets, set once with `npx wrangler secret put <NAME>` in frontend/:
//   TURNSTILE_SECRET_KEY  the same widget's secret the backend uses
//   CONTACT_TO            the inbox to deliver to. It must be a verified
//                         destination address under Email Routing, so it's the
//                         Gmail behind support@, kept out of this public repo.
//   LIVE_SECRET           signs live browsing tokens; the backend has the same
import { EmailMessage } from 'cloudflare:email';
import { liveConnect } from './live.js';

export { LiveSession } from './live.js';

const FROM = 'contact@testglobally.com';
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const TOPICS = {
  suggestion: 'Suggestion',
  complaint: 'Complaint',
  refund: 'Refund request',
  other: 'Other',
};

const LIMITS = { name: 100, email: 254, message: 5000 };

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/contact') {
      if (request.method !== 'POST') return reply(405, { error: 'Use POST.' });
      return contact(request, env);
    }
    if (pathname === '/api/live/connect') return liveConnect(request, env);
    return env.ASSETS.fetch(request);
  },
};

async function contact(request, env) {
  if (!env.TURNSTILE_SECRET_KEY || !env.CONTACT_TO) {
    console.error('contact: TURNSTILE_SECRET_KEY or CONTACT_TO is not set');
    return reply(503, { error: 'The form is unavailable right now. Please email support@testglobally.com.' });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return reply(400, { error: 'Invalid request.' });
  }

  // A field people never see. Bots that fill it get a quiet "sent".
  if (clean(body.website)) return reply(200, { ok: true });

  const topic = TOPICS[body.topic] ? body.topic : '';
  const name = clean(body.name).replace(/[\r\n]+/g, ' ');
  const email = clean(body.email);
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!topic) return reply(400, { error: 'Choose what your message is about.' });
  if (!name || name.length > LIMITS.name) return reply(400, { error: 'Enter your name (up to 100 characters).' });
  if (email.length > LIMITS.email || !/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(email)) {
    return reply(400, { error: 'Enter a valid email address, so we can reply.' });
  }
  if (message.length < 10 || message.length > LIMITS.message) {
    return reply(400, { error: 'Your message needs between 10 and 5,000 characters.' });
  }

  const ip = request.headers.get('CF-Connecting-IP') ?? '';
  const human = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, clean(body.turnstile), ip);
  if (human === null) return reply(502, { error: "The human check couldn't run. Try again in a moment." });
  if (!human) return reply(403, { error: "The human check didn't pass. Please try it again." });

  const subject = `[${TOPICS[topic]}] ${name}`;
  const text = [
    `Topic: ${TOPICS[topic]}`,
    `Name: ${name}`,
    `Email: ${email}`,
    `Country: ${request.headers.get('CF-IPCountry') ?? 'unknown'}`,
    '',
    message,
    '',
    '--',
    'Sent from the contact form at https://testglobally.com/contact. Reply to answer them directly.',
  ].join('\n');

  try {
    const raw = mime({ to: env.CONTACT_TO, replyTo: { name, email }, subject, text });
    await env.SUPPORT_EMAIL.send(new EmailMessage(FROM, env.CONTACT_TO, raw));
  } catch (err) {
    console.error('contact: send failed', err);
    return reply(502, { error: "Your message couldn't be sent. Please try again, or email support@testglobally.com." });
  }
  return reply(200, { ok: true });
}

// true or false from Cloudflare, or null if it couldn't be asked. The action
// is set by the contact page, so a token from the test runner doesn't pass.
async function verifyTurnstile(secret, token, ip) {
  if (!token) return false;
  try {
    const form = new FormData();
    form.append('secret', secret);
    form.append('response', token);
    if (ip) form.append('remoteip', ip);
    const response = await fetch(SITEVERIFY, { method: 'POST', body: form });
    if (!response.ok) return null;
    const result = await response.json();
    return result.success === true && result.action === 'contact';
  } catch (err) {
    console.error('contact: siteverify failed', err);
    return null;
  }
}

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function reply(status, data) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

// A plain-text email. Headers that carry what people typed are encoded
// (RFC 2047), so a name can't add headers of its own.
function mime({ to, replyTo, subject, text }) {
  const headers = [
    `From: TestGlobally contact form <${FROM}>`,
    `To: <${to}>`,
    `Reply-To: ${encodeWord(replyTo.name)} <${replyTo.email}>`,
    `Subject: ${encodeWord(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@testglobally.com>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
  ];
  const body = base64(text).replace(/.{76}/g, '$&\r\n');
  return `${headers.join('\r\n')}\r\n\r\n${body}\r\n`;
}

function encodeWord(value) {
  return `=?UTF-8?B?${base64(value)}?=`;
}

function base64(value) {
  let binary = '';
  for (const byte of new TextEncoder().encode(value)) binary += String.fromCharCode(byte);
  return btoa(binary);
}
