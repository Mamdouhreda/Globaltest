// Live browsing: a Pro visitor drives a real browser in the country for a few
// minutes. POST /live/start (backend/live.go) starts it and answers with the
// relay address (frontend/worker/live.js); the browser in the country sends
// the screen there as JPEG frames, and this page sends back clicks, keys and
// scrolling. POST /live/stop ends it early, which stops the browser and lets
// the visitor start another.
import React, { useEffect, useRef, useState } from 'react';
import { API_URL, authHeaders, countEvent, usePlan } from './account';

type LiveRegion = { value: string; label: string; flag: React.ReactNode };

// The remote browser's window, which every frame fills.
const SCREEN_W = 1280;
const SCREEN_H = 800;

// The browser takes about 20-30 s to start in its country. Past this, it
// isn't coming.
const START_TIMEOUT_MS = 90_000;
// browser-tester ends a session that hears nothing for 15 s, so the page
// pings well inside that. The pong gives the delay shown in the bar.
const PING_MS = 2000;
const RECONNECTS = 3;

type Phase =
  | { kind: 'upsell' }
  | { kind: 'starting'; since: number }
  | { kind: 'live' }
  | { kind: 'ended'; message: string }
  | { kind: 'error'; message: string; upsell: boolean };

type Session = { sessionId: string; viewerUrl: string; expiresAt: number };

// The open live session, in its window or carrying on behind the page. Pro
// has one at a time, so a second "Browse it live" brings this one back rather
// than starting (and counting) another, and a new test with Live on ends it
// first.
let openLive: { reopen: () => void; end: () => void } | null = null;
// A stop still on its way: the next start waits for it, so the backend has
// freed the visitor's one session by then.
let stopping: Promise<void> = Promise.resolve();

// Brings back the live session that's open, if there is one.
export function reopenLiveSession(): boolean {
  if (!openLive) return false;
  openLive.reopen();
  return true;
}

// Ends the live session that's open, if there is one.
export function endLiveSession() {
  openLive?.end();
}

// "Browse live" under a result: opens the live browser for Pro, and for
// everyone else says what it is and offers Pro.
export function LiveButton({ region, site, screenshot }: { region: LiveRegion; site: string; screenshot?: string }) {
  const plan = usePlan();
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className="live-note">
        <button
          type="button"
          onClick={() => {
            countEvent('live_click');
            if (!reopenLiveSession()) setOpen(true);
          }}
          className="live-note-button"
        >
          <span className="live-dot" aria-hidden />
          <span className="live-note-label">Browse it live from {region.label}</span>
          {plan !== 'pro' && <span className="live-pro-pill">Pro</span>}
        </button>
      </p>
      {open && (
        <LiveDialog
          region={region}
          site={site}
          screenshot={screenshot}
          pro={plan === 'pro'}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function LiveDialog({
  region,
  site,
  screenshot,
  pro,
  onClose,
}: {
  region: LiveRegion;
  site: string;
  screenshot?: string;
  pro: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<Phase>(pro ? { kind: 'starting', since: Date.now() } : { kind: 'upsell' });
  const [address, setAddress] = useState(site);
  const [editing, setEditing] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [delay, setDelay] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState(0);
  const running = phase.kind === 'starting' || phase.kind === 'live';
  const now = useTicker(running);
  // Closing the window (Escape, or the browser's own close gesture) doesn't
  // end a running session: it carries on behind the page until it's brought
  // back or ended. Only End session ends it.
  const [away, setAway] = useState(false);
  const awayRef = useRef(false);
  awayRef.current = away;
  const ending = useRef(false);
  const finishRef = useRef<(next: Phase) => void>(undefined);

  // The session and its socket live outside React state: input handlers
  // send on the socket directly.
  const live = useRef<{ session?: Session; ws?: WebSocket; over: boolean }>({ over: false });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (!pro) return;
    const state = { session: undefined as Session | undefined, ws: undefined as WebSocket | undefined, over: false };
    live.current = state;
    let reconnects = 0;
    let started = false;
    let pinger: number | undefined;

    const finish = (next: Phase) => {
      if (state.over) return;
      state.over = true;
      window.clearInterval(pinger);
      state.ws?.close(1000);
      if (state.session) stopSession(state.session.sessionId);
      setPhase(next);
    };
    finishRef.current = finish;

    const connect = () => {
      const session = state.session!;
      const ws = new WebSocket(session.viewerUrl);
      ws.binaryType = 'blob';
      state.ws = ws;

      ws.onopen = () => {
        window.clearInterval(pinger);
        pinger = window.setInterval(() => {
          send(ws, { t: 'ping', id: performance.now() });
          // Hidden behind the page isn't idle: keep it for its 5 minutes.
          if (awayRef.current) send(ws, { t: 'hold' });
        }, PING_MS);
      };
      ws.onmessage = async (event) => {
        if (typeof event.data === 'string') {
          const message = JSON.parse(event.data) as {
            t: string;
            url?: string;
            remaining?: number;
            id?: number;
            message?: string;
          };
          if (message.t === 'pong' && message.id !== undefined) setDelay(Math.round(performance.now() - message.id));
          if (message.t === 'status') {
            if (message.url) setAddress(message.url);
            if (message.remaining) setRemaining(Date.now() + message.remaining * 1000);
          }
          if (message.t === 'error' && message.message) setNotice(describeLiveError(message.message));
          if (message.t === 'end') finish({ kind: 'ended', message: describeEnd(message.message) });
          return;
        }
        if (!started) {
          started = true;
          setPhase({ kind: 'live' });
        }
        reconnects = 0;
        const frame = await createImageBitmap(event.data as Blob);
        canvasRef.current?.getContext('2d')?.drawImage(frame, 0, 0, SCREEN_W, SCREEN_H);
        frame.close();
      };
      ws.onclose = (event) => {
        window.clearInterval(pinger);
        if (state.over || ws !== state.ws) return;
        // The relay closes with 1000 when the session is over, and 4000 when
        // it was opened in another tab. Anything else is the connection:
        // reconnect while the session lasts, and the browser resends the
        // screen.
        if (event.code === 1000 || event.code === 4000) {
          finish({ kind: 'ended', message: describeEnd(event.reason) });
        } else if (reconnects < RECONNECTS && Date.now() / 1000 < session.expiresAt) {
          reconnects++;
          window.setTimeout(() => !state.over && connect(), 1000 * reconnects);
        } else {
          finish({ kind: 'error', message: 'Lost the connection to the live browser.', upsell: false });
        }
      };
    };

    // Started on the next tick, so React's development double run (mount,
    // unmount, mount) doesn't start two sessions.
    const begin = window.setTimeout(async () => {
      setPhase({ kind: 'starting', since: Date.now() });
      await stopping;
      if (state.over) return;
      let response: Response;
      try {
        response = await fetch(`${API_URL}/live/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
          body: JSON.stringify({ url: site, region: region.value }),
        });
      } catch {
        if (!state.over) setPhase({ kind: 'error', message: "Couldn't reach the service. Check your connection.", upsell: false });
        state.over = true;
        return;
      }
      if (!response.ok) {
        if (state.over) return;
        const text = (await response.text()).trim();
        state.over = true;
        setPhase({
          kind: 'error',
          message: response.status >= 500 ? "Couldn't start the live browser. Try again in a moment." : text,
          upsell: text.includes('part of Pro') || text.includes('day pass'),
        });
        return;
      }
      const session = (await response.json()) as Session;
      // Closed while it was starting: end it now rather than at its hard end.
      if (state.over) {
        stopSession(session.sessionId);
        return;
      }
      state.session = session;
      connect();
      window.setTimeout(() => {
        if (!started) finish({ kind: 'error', message: "The live browser didn't start. Try again.", upsell: false });
      }, START_TIMEOUT_MS);
    }, 0);

    return () => {
      window.clearTimeout(begin);
      finish({ kind: 'ended', message: '' });
    };
  }, [pro, region.value, site, attempt]);

  // Closing the page mid-session frees it straight away rather than at its
  // hard end.
  useEffect(() => {
    const leave = () => {
      if (live.current.session && !live.current.over) stopSession(live.current.session.sessionId);
    };
    window.addEventListener('pagehide', leave);
    return () => window.removeEventListener('pagehide', leave);
  }, []);

  const reopen = () => {
    setAway(false);
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  };
  const endSession = () => {
    ending.current = true;
    finishRef.current?.({ kind: 'ended', message: '' });
    dialogRef.current?.close();
  };

  useEffect(() => {
    if (!running) return;
    const handle = { reopen, end: endSession };
    openLive = handle;
    return () => {
      if (openLive === handle) openLive = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  // A session that ends while it's behind the page (a minute without input,
  // or its 5 minutes) just goes.
  useEffect(() => {
    if (away && !running) onClose();
  }, [away, running, onClose]);

  const sendInput = (message: object) => {
    if (live.current.ws && !live.current.over) send(live.current.ws, message);
  };

  const left = remaining === null ? null : Math.max(0, Math.round((remaining - now) / 1000));

  return (
    <>
    {away && running && (
      <div className="live-away" role="status">
        <span className="live-dot" aria-hidden />
        <span className="min-w-0 truncate">
          Live from {region.label}
          {left !== null && ` · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`}
        </span>
        <button type="button" onClick={reopen} className="picker-upsell-cta">
          Return
        </button>
        <button type="button" onClick={endSession} className="retry-button">
          End
        </button>
      </div>
    )}
    <dialog
      ref={dialogRef}
      onClose={() => {
        if (running && !ending.current) setAway(true);
        else onClose();
      }}
      onCancel={(event) => {
        // Escape belongs to the remote page while it has the keyboard.
        if (document.activeElement === canvasRef.current) event.preventDefault();
      }}
      aria-label={`Live browser in ${region.label}`}
      className="live-dialog"
    >
      <header className="live-header">
        <span aria-hidden>{region.flag}</span>
        <h2 className="min-w-0 truncate text-base font-semibold text-slate-900">Live from {region.label}</h2>
        {phase.kind === 'live' && (
          <span className="status bg-rose-100 text-rose-900">
            <span className="live-dot" aria-hidden /> Live
            {left !== null && ` · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`}
          </span>
        )}
        <span className="flex-1" />
        {running && (
          <button type="button" onClick={() => dialogRef.current?.close()} className="retry-button" title="Keep the session open behind the page">
            Hide
          </button>
        )}
        <button type="button" onClick={running ? endSession : () => dialogRef.current?.close()} className="retry-button">
          {running ? 'End session' : 'Close'}
        </button>
      </header>

      {phase.kind === 'live' && (
        <div className="live-toolbar">
          <button type="button" className="icon-button" aria-label="Back" onClick={() => sendInput({ t: 'nav', action: 'back' })}>
            ←
          </button>
          <button type="button" className="icon-button" aria-label="Forward" onClick={() => sendInput({ t: 'nav', action: 'forward' })}>
            →
          </button>
          <button type="button" className="icon-button" aria-label="Reload" onClick={() => sendInput({ t: 'nav', action: 'reload' })}>
            ⟳
          </button>
          <form
            className="min-w-0 flex-1"
            onSubmit={(event) => {
              event.preventDefault();
              let url = address.trim();
              if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
              setNotice('');
              setEditing(false);
              sendInput({ t: 'nav', action: 'go', url });
              canvasRef.current?.focus();
            }}
          >
            <input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              onFocus={() => setEditing(true)}
              onBlur={() => setEditing(false)}
              aria-label="Address"
              spellCheck={false}
              className="live-address"
            />
          </form>
          {TOUCH && <PhoneKeyboard onInput={sendInput} />}
          {delay !== null && !editing && (
            <span className="hidden text-xs tabular-nums text-slate-500 sm:inline" title="How long a click takes to reach the browser and back">
              {delay} ms
            </span>
          )}
        </div>
      )}

      <div className="live-stage">
        <LiveScreen canvasRef={canvasRef} onInput={sendInput} hidden={phase.kind !== 'live'} />
        {phase.kind !== 'live' && (
          <div className="live-cover">
            {screenshot && <img src={screenshot} alt="" className="live-cover-shot" />}
            <div className="live-cover-card">
              {phase.kind === 'starting' && (
                <>
                  <p className="font-semibold text-slate-900">Opening a real browser in {region.label}…</p>
                  <p className="text-sm text-slate-600">
                    Usually takes about 30 seconds · {Math.round((now - phase.since) / 1000)} s
                  </p>
                </>
              )}
              {phase.kind === 'upsell' && (
                <>
                  <p className="font-semibold text-slate-900">Browse your site live, as a visitor in {region.label}</p>
                  <p className="text-sm text-slate-600">
                    Click, scroll and type on a real browser in the country, up to 5 minutes at a time. Check checkout,
                    prices and cookie banners the way local visitors see them. Pro includes 12 live sessions a month.
                  </p>
                  <a href="/pricing" onClick={() => countEvent('pricing_click')} className="picker-upsell-cta">
                    Get Pro, $9/month
                  </a>
                </>
              )}
              {phase.kind === 'ended' && (
                <>
                  <p className="font-semibold text-slate-900">{phase.message || 'The live session has ended.'}</p>
                  <button type="button" onClick={() => setAttempt((n) => n + 1)} className="picker-upsell-cta">
                    Start another session
                  </button>
                </>
              )}
              {phase.kind === 'error' && (
                <>
                  <p className="font-semibold text-rose-800">{phase.message}</p>
                  {phase.upsell ? (
                    <a href="/pricing" onClick={() => countEvent('pricing_click')} className="picker-upsell-cta">
                      Get Pro, $9/month
                    </a>
                  ) : (
                    !phase.message.includes("this month's") &&
                    !phase.message.includes("can't be opened") && (
                      <button type="button" onClick={() => setAttempt((n) => n + 1)} className="retry-button">
                        Try again
                      </button>
                    )
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
      {notice && phase.kind === 'live' && <p className="live-notice">{notice}</p>}
    </dialog>
    </>
  );
}

// The remote screen. Mouse and keys go to the browser as they are; on a
// touch screen a tap is a click and a drag scrolls.
function LiveScreen({
  canvasRef,
  onInput,
  hidden,
}: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onInput: (message: object) => void;
  hidden: boolean;
}) {
  const touch = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const lastMove = useRef(0);

  const at = (event: { clientX: number; clientY: number }) => {
    const box = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) * SCREEN_W) / box.width,
      y: ((event.clientY - box.top) * SCREEN_H) / box.height,
    };
  };
  const modifiers = (event: React.MouseEvent | React.KeyboardEvent) =>
    (event.altKey ? 1 : 0) | (event.ctrlKey ? 2 : 0) | (event.metaKey ? 4 : 0) | (event.shiftKey ? 8 : 0);
  const button = (n: number) => ['left', 'middle', 'right'][n] ?? 'none';

  // React's wheel listener is passive, so the page would scroll too.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      onInput({ t: 'wheel', ...at(event), dx: event.deltaX, dy: event.deltaY });
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => canvas.removeEventListener('wheel', wheel);
  });

  return (
    <canvas
      ref={canvasRef}
      width={SCREEN_W}
      height={SCREEN_H}
      tabIndex={0}
      aria-label="The live page. Click it to use the keyboard there."
      className={`live-screen ${hidden ? 'invisible' : ''}`}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        canvasRef.current?.focus();
        if (event.pointerType === 'touch') {
          touch.current = { x: event.clientX, y: event.clientY, moved: false };
          return;
        }
        onInput({ t: 'mouse', type: 'down', ...at(event), button: button(event.button), buttons: event.buttons, clicks: event.detail || 1, modifiers: modifiers(event) });
      }}
      onPointerMove={(event) => {
        if (event.pointerType === 'touch') {
          const t = touch.current;
          if (!t) return;
          const dx = t.x - event.clientX;
          const dy = t.y - event.clientY;
          if (!t.moved && Math.hypot(dx, dy) < 8) return;
          t.moved = true;
          const scale = SCREEN_H / canvasRef.current!.getBoundingClientRect().height;
          onInput({ t: 'wheel', ...at(event), dx: dx * scale, dy: dy * scale });
          touch.current = { x: event.clientX, y: event.clientY, moved: true };
          return;
        }
        const time = performance.now();
        if (time - lastMove.current < 33) return;
        lastMove.current = time;
        onInput({ t: 'mouse', type: 'move', ...at(event), button: 'none', buttons: event.buttons, modifiers: modifiers(event) });
      }}
      onPointerUp={(event) => {
        if (event.pointerType === 'touch') {
          const t = touch.current;
          touch.current = null;
          if (t && !t.moved) {
            const point = at(event);
            onInput({ t: 'mouse', type: 'move', ...point, button: 'none', buttons: 0 });
            onInput({ t: 'mouse', type: 'down', ...point, button: 'left', buttons: 1, clicks: 1 });
            onInput({ t: 'mouse', type: 'up', ...point, button: 'left', buttons: 0, clicks: 1 });
          }
          return;
        }
        onInput({ t: 'mouse', type: 'up', ...at(event), button: button(event.button), buttons: event.buttons, clicks: event.detail || 1, modifiers: modifiers(event) });
      }}
      onKeyDown={(event) => {
        // The visitor's own browser keeps reload, new tab and closing.
        if (event.metaKey && ['r', 't', 'w', 'l'].includes(event.key.toLowerCase())) return;
        event.preventDefault();
        onInput({ t: 'key', type: 'down', key: event.key, code: event.code, keyCode: event.keyCode, modifiers: modifiers(event) });
      }}
      onKeyUp={(event) => {
        event.preventDefault();
        onInput({ t: 'key', type: 'up', key: event.key, code: event.code, keyCode: event.keyCode, modifiers: modifiers(event) });
      }}
    />
  );
}

// Phones and tablets: the screen is a picture, so tapping it can't open the
// keyboard. This button focuses a hidden field instead, and what's typed
// there goes to the browser as text. The field always holds one space, so
// a Backspace with nothing typed still shows up, as the space going.
const TOUCH = window.matchMedia('(pointer: coarse)').matches;

function PhoneKeyboard({ onInput }: { onInput: (message: object) => void }) {
  const field = useRef<HTMLInputElement>(null);
  const key = (name: string, code: number) => {
    onInput({ t: 'key', type: 'down', key: name, code: name, keyCode: code });
    onInput({ t: 'key', type: 'up', key: name, code: name, keyCode: code });
  };
  return (
    <>
      <button type="button" className="icon-button" aria-label="Type" onClick={() => field.current?.focus()}>
        ⌨
      </button>
      <input
        ref={field}
        defaultValue=" "
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label="Type into the live page"
        className="live-keys"
        onChange={(event) => {
          const value = event.target.value;
          if (value === '') key('Backspace', 8);
          else if (value.length > 1) onInput({ t: 'text', text: value.slice(1) });
          event.target.value = ' ';
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            key('Enter', 13);
          }
        }}
      />
    </>
  );
}

function send(ws: WebSocket, message: object) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

// Ends the session at the backend. keepalive lets it finish as the page
// closes.
function stopSession(sessionId: string): Promise<void> {
  stopping = sendStop(sessionId);
  return stopping;
}

async function sendStop(sessionId: string) {
  try {
    await fetch(`${API_URL}/live/stop`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ sessionId }),
    });
  } catch {
    // The session still ends on its own.
  }
}

// What browser-tester or the relay said the session ended with, for people.
function describeEnd(reason: string | undefined): string {
  if (!reason) return 'The live session has ended.';
  if (reason.startsWith('time limit') || reason.includes('time is up')) return 'The 5 minutes are up.';
  if (reason.startsWith('no input')) return 'The session ended after a minute without any clicks or typing.';
  if (reason.includes('another tab')) return 'This session was opened in another tab.';
  return 'The live session has ended.';
}

function describeLiveError(error: string): string {
  if (error.includes("can't be opened in live browsing")) return "This site can't be opened in live browsing.";
  if (error.includes('not a public internet address')) return 'Only public websites can be opened.';
  if (/ERR_NAME_NOT_RESOLVED|no such host/.test(error)) return "That address doesn't exist. Check the spelling.";
  if (error.includes('not an http or https address')) return 'Enter a web address, like example.com.';
  return "Couldn't open that page.";
}

// The time, updated each second while on.
function useTicker(on: boolean): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [on]);
  return now;
}
