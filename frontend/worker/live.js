// Live browsing relay. A live session has two ends: the browser, a Chromium
// in a Fargate task in the chosen country (browser-tester with MODE=live),
// and the viewer, the visitor's page on testglobally.com. Both connect out
// to /api/live/connect with a websocket, so the task needs no open port and
// no certificate, and one Durable Object per session passes messages
// between them: screen frames from the browser, clicks and keys from the
// viewer.
//
// Each end shows a token the backend signed with LIVE_SECRET (a Worker
// secret, set with `npx wrangler secret put LIVE_SECRET` in frontend/, and
// the same value in the backend). A token is
//   base64url(JSON {sid, role: "browser" | "viewer", exp}) "." base64url(HMAC-SHA256)
// so the Worker can check it without asking the backend. exp (Unix seconds)
// is also the hard end of the session: the Durable Object closes both ends
// then, whatever browser-tester does.
//
// The viewer may reconnect (a reload, a dropped connection): a new viewer
// replaces the old one, and the browser is told so it resends the screen.
// When the browser leaves, the session is over for good.
import { DurableObject } from 'cloudflare:workers';

const SID = /^[A-Za-z0-9_-]{16,64}$/;

export async function liveConnect(request, env) {
  if (request.headers.get('Upgrade') !== 'websocket') {
    return new Response('Expected a websocket.', { status: 426 });
  }
  if (!env.LIVE_SECRET) {
    console.error('live: LIVE_SECRET is not set');
    return new Response('Live browsing is not available right now.', { status: 503 });
  }

  const token = new URL(request.url).searchParams.get('token') ?? '';
  const claims = await verifyToken(token, env.LIVE_SECRET);
  if (!claims) return new Response('This live session link is invalid or has expired.', { status: 403 });

  // A viewer token only works from our own pages, so a leaked one can't be
  // used from another site. The browser end isn't a web page: no Origin.
  if (claims.role === 'viewer') {
    const origin = request.headers.get('Origin') ?? '';
    const allowed = (env.LIVE_VIEWER_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return new Response('Not allowed from this page.', { status: 403 });
  }

  // The role and expiry go to the Durable Object in headers the Worker sets
  // itself, overwriting any the caller sent.
  const headers = new Headers(request.headers);
  headers.set('X-Live-Role', claims.role);
  headers.set('X-Live-Exp', String(claims.exp));
  const stub = env.LIVE_SESSION.get(env.LIVE_SESSION.idFromName(claims.sid));
  return stub.fetch(new Request(request, { headers }));
}

export class LiveSession extends DurableObject {
  async fetch(request) {
    const role = request.headers.get('X-Live-Role');
    const exp = Number(request.headers.get('X-Live-Exp'));
    if (role !== 'browser' && role !== 'viewer') return new Response('Bad role.', { status: 400 });

    if (await this.ctx.storage.get('ended')) {
      return new Response('This live session has ended.', { status: 410 });
    }
    if (role === 'browser' && this.ctx.getWebSockets('browser').length > 0) {
      return new Response('This session already has a browser.', { status: 409 });
    }

    const [client, server] = Object.values(new WebSocketPair());

    if (role === 'viewer') {
      for (const old of this.ctx.getWebSockets('viewer')) {
        safeClose(old, 4000, 'The session was opened in another tab.');
      }
    }
    // Hibernatable: while no messages flow, the object can be evicted and
    // isn't billed for the time.
    this.ctx.acceptWebSocket(server, [role]);

    if (role === 'browser') {
      // The hard end of the session, in case browser-tester never ends it.
      if (exp > 0 && !(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(exp * 1000);
      if (this.ctx.getWebSockets('viewer').length > 0) send(this.ctx.getWebSockets('browser'), VIEWER_JOINED);
    } else {
      send(this.ctx.getWebSockets('browser'), VIEWER_JOINED);
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    const to = this.ctx.getTags(ws)[0] === 'browser' ? 'viewer' : 'browser';
    send(this.ctx.getWebSockets(to), message);
  }

  async webSocketClose(ws, code, reason) {
    await this.left(ws);
    safeClose(ws, code === 1005 ? 1000 : code, reason);
  }

  async webSocketError(ws) {
    await this.left(ws);
  }

  async alarm() {
    await this.end('The live session time is up.');
  }

  async left(ws) {
    if (this.ctx.getTags(ws)[0] === 'browser') {
      await this.end('The live session has ended.');
    } else {
      send(this.ctx.getWebSockets('browser'), VIEWER_LEFT);
    }
  }

  async end(reason) {
    await this.ctx.storage.put('ended', true);
    await this.ctx.storage.deleteAlarm();
    for (const ws of this.ctx.getWebSockets()) safeClose(ws, 1000, reason);
  }
}

const VIEWER_JOINED = JSON.stringify({ t: 'viewer' });
const VIEWER_LEFT = JSON.stringify({ t: 'viewer-left' });

function send(sockets, message) {
  for (const ws of sockets) {
    try {
      ws.send(message);
    } catch {
      // Closing already: its close handler tidies up.
    }
  }
}

function safeClose(ws, code, reason) {
  try {
    ws.close(code, reason.slice(0, 120));
  } catch {
    // Already closed.
  }
}

// The token's claims, or null if it isn't signed with secret, is malformed
// or has expired.
export async function verifyToken(token, secret) {
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra !== undefined) return null;

  let ok = false;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    ok = await crypto.subtle.verify('HMAC', key, fromBase64url(signature), new TextEncoder().encode(body));
  } catch {
    return null;
  }
  if (!ok) return null;

  let claims;
  try {
    claims = JSON.parse(new TextDecoder().decode(fromBase64url(body)));
  } catch {
    return null;
  }
  if (!claims || typeof claims.sid !== 'string' || !SID.test(claims.sid)) return null;
  if (claims.role !== 'browser' && claims.role !== 'viewer') return null;
  if (!(typeof claims.exp === 'number' && claims.exp > Date.now() / 1000)) return null;
  return claims;
}

function fromBase64url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
