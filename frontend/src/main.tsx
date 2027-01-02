import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AU, BH, BR, CA, CH, CL, DE, ES, FR, GB, HK, ID, IE, IN, IT, JP, KR, MX, MY, NZ, SE, SG, TH, TW, US, ZA } from 'country-flag-icons/react/3x2';
import facebookBrazil from './assets/example-facebook-brazil.webp';
import facebookGermany from './assets/example-facebook-germany.webp';
import facebookIndia from './assets/example-facebook-india.webp';
import facebookUs from './assets/example-facebook-us.webp';
import msnBrazil from './assets/example-msn-brazil.webp';
import msnBrazilVideo from './assets/example-msn-brazil.mp4';
import msnGermany from './assets/example-msn-germany.webp';
import msnGermanyVideo from './assets/example-msn-germany.mp4';
import msnIndia from './assets/example-msn-india.webp';
import msnIndiaVideo from './assets/example-msn-india.mp4';
import msnUs from './assets/example-msn-us.webp';
import msnUsVideo from './assets/example-msn-us.mp4';
import yahooBrazil from './assets/example-yahoo-brazil.webp';
import yahooBrazilVideo from './assets/example-yahoo-brazil.mp4';
import yahooGermany from './assets/example-yahoo-germany.webp';
import yahooGermanyVideo from './assets/example-yahoo-germany.mp4';
import yahooIndia from './assets/example-yahoo-india.webp';
import yahooIndiaVideo from './assets/example-yahoo-india.mp4';
import yahooUs from './assets/example-yahoo-us.webp';
import yahooUsVideo from './assets/example-yahoo-us.mp4';
import './guide';
import { endLiveSession, LiveButton, LiveDialog } from './live';
import { SiteHeader } from './site-header';
import { refreshPlan, PassCta,
  AccountButton,
  AccountProvider,
  authHeaders,
  countEvent,
  countOfferSeen,
  markFreeTryUsed,
  passLink,
  startPass,
  startPassOrFree,
  useFreeTry,
  usePlan,
  useSignedIn,
} from './account';
import { homeCountry } from './home-country';
import './reach';
import './styles.css';
import { getTurnstileToken } from './turnstile';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8080';

type UrlResponse = {
  status: string;
  url: string;
  responseTimeMs?: number;
  screenshot?: string;
  video?: string;
  // Set instead of screenshot when a region is selected: the test runs as a
  // Fargate task, which doesn't return a screenshot synchronously yet.
  taskArn?: string;
  testId?: string;
  // No test ran: the site blocked this same one twice in the last hour, and
  // testId is the last of those.
  repeat?: boolean;
};

type ResultResponse = {
  status: 'pending' | 'ok' | 'error';
  responseTimeMs?: number;
  // The site's firewall showed our browser a block page instead of the site.
  blocked?: boolean;
  // Why, when the block page says: a rule against the country, or a check for
  // automated browsers.
  blockReason?: 'country' | 'bot';
  // What the server answered for the page.
  httpStatus?: number;
  error?: string;
  screenshot?: string;
  // The page showed a cookie banner, which the test browser accepted:
  // screenshot is the page behind it, bannerScreenshot the page as it first
  // appeared, banner and all.
  cookieBanner?: boolean;
  bannerScreenshot?: string;
  // A link to a video of the page scrolling top to bottom.
  video?: string;
  // The page hadn't finished loading after the tester's 25s wait: the
  // screenshot is the page as it was then.
  stillLoading?: boolean;
};

type RegionResult =
  | { state: 'running'; startedAt: number }
  | {
      state: 'ok';
      responseTimeMs?: number;
      screenshot?: string;
      bannerScreenshot?: string;
      video?: string;
      blocked?: boolean;
      // Blocked with a 451: the site turned the visit away because of where
      // it came from, rather than because it was automated.
      refused?: boolean;
      blockReason?: 'country' | 'bot';
      // An earlier answer shown again, instead of a test that would be blocked
      // the same way.
      repeat?: boolean;
      stillLoading?: boolean;
    }
  | { state: 'error'; error: string };

// Where a country's browsers run, as a dot on the world map. x and y are
// percentages of the map image, which spans latitudes 80°N to 56°S.
type Pin = { x: number; y: number };

// soon marks a country with an AWS region but no browsers deployed yet: it is
// shown but can't be picked. Take it off once the region is live (see
// "Structure" in terraform/README.md for what a new region needs).
// city is where the browsers run, for the lines a running test shows.
type Region = { value: string; label: string; flag: React.ReactNode; area: string; city?: string; keywords?: string; pin?: Pin; soon?: boolean };

// Flags are SVGs because Windows has no flag emoji.
const COUNTRIES: Region[] = [
  // Pins sit on the cities the browsers run in: London, Northern Virginia,
  // Frankfurt, Sydney, Dublin, Mumbai, São Paulo, Montreal, Paris, Stockholm,
  // Tokyo, Seoul, Singapore,
  { value: 'uk', label: 'United Kingdom', flag: <GB className="flag" />, area: 'Europe', city: 'London', keywords: 'Britain England', pin: { x: 49.97, y: 20.96 } },
  { value: 'us', label: 'United States', flag: <US className="flag" />, area: 'Americas', city: 'Virginia', keywords: 'USA America', pin: { x: 28.47, y: 30.15 } },
  { value: 'germany', label: 'Germany', flag: <DE className="flag" />, area: 'Europe', city: 'Frankfurt', pin: { x: 52.42, y: 21.99 } },
  { value: 'australia', label: 'Australia', flag: <AU className="flag" />, area: 'Asia Pacific', city: 'Sydney', pin: { x: 92.0, y: 83.75 } },
  { value: 'ireland', label: 'Ireland', flag: <IE className="flag" />, area: 'Europe', city: 'Dublin', pin: { x: 48.25, y: 19.63 } },
  { value: 'india', label: 'India', flag: <IN className="flag" />, area: 'Asia Pacific', city: 'Mumbai', pin: { x: 70.25, y: 44.78 } },
  { value: 'brazil', label: 'Brazil', flag: <BR className="flag" />, area: 'Americas', city: 'São Paulo', pin: { x: 37.06, y: 76.18 } },
  { value: 'canada', label: 'Canada', flag: <CA className="flag" />, area: 'Americas', city: 'Montreal', pin: { x: 29.56, y: 25.37 } },
  { value: 'france', label: 'France', flag: <FR className="flag" />, area: 'Europe', city: 'Paris', pin: { x: 50.65, y: 22.9 } },
  { value: 'sweden', label: 'Sweden', flag: <SE className="flag" />, area: 'Europe', city: 'Stockholm', pin: { x: 55.02, y: 15.2 } },
  { value: 'japan', label: 'Japan', flag: <JP className="flag" />, area: 'Asia Pacific', city: 'Tokyo', pin: { x: 88.8, y: 32.59 } },
  { value: 'southkorea', label: 'South Korea', flag: <KR className="flag" />, area: 'Asia Pacific', city: 'Seoul', pin: { x: 85.27, y: 31.2 } },
  { value: 'singapore', label: 'Singapore', flag: <SG className="flag" />, area: 'Asia Pacific', city: 'Singapore', pin: { x: 78.84, y: 57.83 } },
  // Hong Kong, Jakarta, Milan, Kuala Lumpur, Querétaro, Santiago, Auckland,
  // Cape Town, Aragón, Zurich, Taipei and Bangkok.
  // Bahrain's AWS region was unreachable on 2026-11-30, so it isn't deployed.
  { value: 'bahrain', label: 'Bahrain', flag: <BH className="flag" />, area: 'Middle East and Africa', pin: { x: 64.04, y: 39.65 }, soon: true },
  { value: 'hongkong', label: 'Hong Kong', flag: <HK className="flag" />, area: 'Asia Pacific', city: 'Hong Kong', pin: { x: 81.71, y: 42.41 } },
  { value: 'indonesia', label: 'Indonesia', flag: <ID className="flag" />, area: 'Asia Pacific', city: 'Jakarta', pin: { x: 79.68, y: 63.39 } },
  { value: 'italy', label: 'Italy', flag: <IT className="flag" />, area: 'Europe', city: 'Milan', pin: { x: 52.55, y: 25.4 } },
  { value: 'malaysia', label: 'Malaysia', flag: <MY className="flag" />, area: 'Asia Pacific', city: 'Kuala Lumpur', pin: { x: 78.25, y: 56.51 } },
  { value: 'chile', label: 'Chile', flag: <CL className="flag" />, area: 'Americas', city: 'Santiago', pin: { x: 30.38, y: 83.4 } },
  { value: 'mexico', label: 'Mexico', flag: <MX className="flag" />, area: 'Americas', city: 'Querétaro', pin: { x: 22.11, y: 43.68 } },
  { value: 'newzealand', label: 'New Zealand', flag: <NZ className="flag" />, area: 'Asia Pacific', city: 'Auckland', pin: { x: 98.54, y: 85.93 } },
  { value: 'southafrica', label: 'South Africa', flag: <ZA className="flag" />, area: 'Middle East and Africa', city: 'Cape Town', pin: { x: 55.12, y: 83.76 } },
  { value: 'spain', label: 'Spain', flag: <ES className="flag" />, area: 'Europe', city: 'Aragón', pin: { x: 49.76, y: 28.2 } },
  { value: 'switzerland', label: 'Switzerland', flag: <CH className="flag" />, area: 'Europe', city: 'Zurich', pin: { x: 52.37, y: 23.99 } },
  { value: 'taiwan', label: 'Taiwan', flag: <TW className="flag" />, area: 'Asia Pacific', city: 'Taipei', pin: { x: 83.77, y: 40.42 } },
  { value: 'thailand', label: 'Thailand', flag: <TH className="flag" />, area: 'Asia Pacific', city: 'Bangkok', pin: { x: 77.92, y: 48.71 } },
];

const REGIONS: Region[] = [
  // The local option runs Chrome on the dev machine, so only offer it in dev.
  ...(import.meta.env.DEV ? [{ value: '', label: 'Local', flag: '💻', area: 'This computer', city: 'your computer' }] : []),
  ...COUNTRIES,
];

// The continents in the country picker, in the order it lists them.
const AREAS = ['This computer', 'Americas', 'Europe', 'Asia Pacific', 'Middle East and Africa'];

type Shot = { region: Region; screenshot: string; bannerScreenshot?: string; responseTimeMs?: number; video?: string };

// What a result shows: the page (behind any cookie banner), the page with
// the cookie banner it first showed, or the scroll video.
type View = 'screenshot' | 'banner' | 'video';

type Example = { name: string; url: string; date: string; shots: Shot[] };

// The countries the examples show: the United States, Brazil, Germany and India.
const EXAMPLE_COUNTRIES = [COUNTRIES[1], COUNTRIES[6], COUNTRIES[2], COUNTRIES[5]];

// The countries anyone can test from without Pro. Keep in step with
// freeRegions in backend/billing.go, which is what actually enforces it.
const FREE_COUNTRIES = new Set(['us']);

const isProCountry = (value: string) => value !== '' && !FREE_COUNTRIES.has(value);
// A free visitor's one free test from another country covers a selection with
// exactly one paid country in it; two or more need the day pass.
const freeTryCovers = (regions: string[], freeTry: boolean) =>
  freeTry && regions.filter(isProCountry).length === 1;
// The part of a free visitor's pick that runs without paying: the free
// countries, and the first paid one while they have their free try.
const freePart = (regions: string[], freeTry: boolean) => {
  const first = freeTry ? regions.find(isProCountry) : undefined;
  return regions.filter((region) => !isProCountry(region) || region === first);
};
// The backend's refusal once the day's free US tests are used, by this
// visitor or, rarely, by everyone: "You've used today's free tests…" or "All
// of today's free tests have been used…". Retrying can't help until tomorrow,
// so the card offers Pro instead.
const isDailyLimitMessage = (message: string) => message.includes("today's free tests");
// The backend's refusal of a country that needs the day pass.
const isPassNeededMessage = (message: string) => /\d+-hour pass/.test(message);
// The countries a first visit starts with: the free ones, so the first test
// works without an account.
const STARTING_COUNTRIES = ['us'];

// One example per site, with a screenshot and a time for each example
// country, and a scroll video for some.
function example(
  name: string,
  url: string,
  date: string,
  screenshots: string[],
  times: number[],
  videos: (string | undefined)[] = [],
): Example {
  return {
    name,
    url,
    date,
    shots: EXAMPLE_COUNTRIES.map((region, index) => ({
      region,
      screenshot: screenshots[index],
      responseTimeMs: times[index],
      video: videos[index],
    })),
  };
}

// Real results from tests run on the given dates, shown until the visitor
// runs a test of their own, in the order of EXAMPLE_COUNTRIES. MSN and Yahoo
// change language and news by country and their pages scroll, so every
// result has a scroll video; Facebook fits on one screen. MSN comes first
// because its page is full from the top; Yahoo's opens on empty ad space.
const EXAMPLES: Example[] = [
  example('MSN', 'msn.com', '4 November 2026', [msnUs, msnBrazil, msnGermany, msnIndia], [6903, 1527, 1233, 1241], [msnUsVideo, msnBrazilVideo, msnGermanyVideo, msnIndiaVideo]),
  example('Facebook', 'facebook.com', '4 November 2026', [facebookUs, facebookBrazil, facebookGermany, facebookIndia], [1364, 1687, 1035, 2730]),
  example('Yahoo', 'yahoo.com', '4 November 2026', [yahooUs, yahooBrazil, yahooGermany, yahooIndia], [1361, 4418, 2113, 2343], [yahooUsVideo, yahooBrazilVideo, yahooGermanyVideo, yahooIndiaVideo]),
];

// A copied test link carries the address and the countries, so opening it
// fills in the same test, ready to run.
function readLinkedTest(): { url: string; countries: string[] } {
  const params = new URLSearchParams(window.location.search);
  const countries = (params.get('countries') ?? '')
    .split(',')
    .filter((value) => COUNTRIES.some((region) => region.value === value && !region.soon));
  return { url: params.get('url') ?? '', countries: countries.length > 0 ? countries : STARTING_COUNTRIES };
}
const LINKED_TEST = readLinkedTest();

function testLink(url: string, countries: string[]): string {
  const params = new URLSearchParams({ url, countries: countries.filter(Boolean).join(',') });
  return `${window.location.origin}${window.location.pathname}?${params}`;
}

// The site's name without the rest of its address, for file names.
function hostName(site: string): string {
  try {
    return new URL(/^https?:\/\//i.test(site) ? site : `https://${site}`).hostname;
  } catch {
    return 'screenshot';
  }
}

// A part of an address that marks a staging, test or internal copy of a
// site, like homolog.example.com.br or sit.example.mu. Such copies usually
// open only inside their own network, so a browser in another country can't
// reach them, and visitors retry the same failing test.
const NON_PUBLIC_LABEL =
  /^(?:staging|stage|stg|dev|develop|development|test|testing|sit|uat|qa|homolog|homologacao|hml|preprod|pre-prod|preview|sandbox|internal|intranet|local)$|^(?:staging|stage|stg|dev|test|sit|uat|qa|hml|preprod)-|-(?:staging|stage|stg|dev|test|sit|uat|qa|hml|preprod)$/;
const NON_PUBLIC_ENDING = /\.(?:local|internal|lan|corp|localdomain|test|invalid)$/;

// Whether an address looks like a staging or internal site and, when it can
// tell, the public site it is a copy of ("homolog.example.com.br" gives
// "example.com.br").
function nonPublicSite(site: string): { publicSite?: string } | undefined {
  const host = hostName(site).toLowerCase();
  if (NON_PUBLIC_ENDING.test(host)) return {};
  const labels = host.split('.');
  // The site's own name is its last two parts, or three for endings like
  // .com.br and .co.uk.
  const nameLength =
    labels.length >= 3 && /^(?:com|net|org|co|gov|edu|ac|or|ne)$/.test(labels[labels.length - 2]) && labels[labels.length - 1].length === 2 ? 3 : 2;
  const prefixes = labels.slice(0, -nameLength);
  const marker = prefixes.findIndex((label) => NON_PUBLIC_LABEL.test(label));
  if (marker < 0) return undefined;
  return { publicSite: [...prefixes.filter((_, index) => index !== marker), ...labels.slice(-nameLength)].join('.') };
}

// Saves a screenshot as a file. A result's screenshot is a link to another
// server, which the browser only saves if it is fetched first; if that isn't
// allowed, the image opens in a new tab to save from there.
async function downloadScreenshot(shot: Shot, site: string, view: View = 'screenshot') {
  const banner = view === 'banner' && shot.bannerScreenshot;
  const source = banner ? shot.bannerScreenshot! : shot.screenshot;
  let href = source;
  if (!href.startsWith('data:')) {
    try {
      const response = await fetch(href);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      href = URL.createObjectURL(await response.blob());
      setTimeout(() => URL.revokeObjectURL(href), 10_000);
    } catch {
      window.open(source, '_blank', 'noopener');
      return;
    }
  }
  const link = document.createElement('a');
  link.href = href;
  link.download = `${hostName(site)}-${shot.region.value || 'local'}${banner ? '-cookie-banner' : ''}.${/\.webp$/.test(source) ? 'webp' : 'png'}`;
  link.click();
}

// The title in index.html, which a running test swaps for its progress.
const PAGE_TITLE = document.title;

const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 120_000;

// An error whose message is written for the user and safe to show as-is.
class TestError extends Error {}

// `rejected`, if given, is the message for a 400: the service refused the
// request itself, so trying again won't help.
async function request(input: string, failure: string, init?: RequestInit, rejected?: string): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch {
    throw new TestError("Couldn't reach the test service. Check your connection and try again.");
  }
  if (response.status === 400 && rejected) {
    throw new TestError(rejected);
  }
  // The backend writes these for the user: an expired sign-in, a Pro-only
  // country or video, the bot check, or a usage limit.
  if (response.status === 401 || response.status === 403 || response.status === 429) {
    throw new TestError((await response.text()).trim());
  }
  if (!response.ok) {
    console.error(await response.text());
    throw new TestError(failure);
  }
  return response;
}

async function pollResult(testId: string, repeat = false): Promise<ResultResponse> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    // An earlier result is already there.
    if (!repeat) await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    const response = await request(`${API_URL}/result?id=${testId}${repeat ? '&repeat=1' : ''}`, 'Lost contact with the test. Try again.');
    const result = (await response.json()) as ResultResponse;
    if (result.status !== 'pending') {
      return result;
    }
    repeat = false;
  }
  throw new TestError('No result after 2 minutes. Try again.');
}

// A country as it reads in a sentence: "the United States", "Japan".
function inSentence(region: Region): string {
  return region.label.startsWith('United ') ? `the ${region.label}` : region.label;
}

// "Japan", "Japan and Germany", "Japan, Germany and the United States".
function listCountries(regions: Region[]): string {
  const names = regions.map(inSentence);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const WRONG_ADDRESS_MESSAGE = "This address doesn't exist. Check the spelling.";

// Turns the browser's raw failure (a Chrome net:: error or a timeout) into a
// sentence that says what went wrong.
function describeSiteError(error: string | undefined, region: string): string {
  if (!error) {
    return "The site couldn't be loaded from here.";
  }
  if (/ERR_NAME_NOT_RESOLVED|no such host/.test(error)) {
    return WRONG_ADDRESS_MESSAGE;
  }
  if (error.includes('not a public internet address')) {
    return 'Only public websites can be tested.';
  }
  // browser-tester's notLoadedError: nothing showed within its 25s wait.
  if (error.includes("didn't load within")) {
    const country = REGIONS.find((r) => r.value === region)?.label;
    const from = !country || region === '' ? 'here' : country.startsWith('United ') ? `the ${country}` : country;
    return `Nothing showed after 25 seconds from ${from}. Visitors there may give up before your site appears.`;
  }
  if (/deadline exceeded|TIMED_OUT/.test(error)) {
    const country = REGIONS.find((r) => r.value === region)?.label;
    if (!country || region === '') {
      return 'The site took too long to respond from here.';
    }
    const from = country.startsWith('United ') ? `the ${country}` : country;
    return `Your site didn't respond from ${from}. Visitors there may not be able to open it.`;
  }
  // browser-tester's blankPageError: the screenshot showed nothing at all.
  if (error.includes('came up blank')) {
    return "The page came up blank from here. The site may be blocking test browsers, or it didn't finish drawing in time.";
  }
  if (/ERR_CERT|ERR_SSL/.test(error)) {
    return "The site's security certificate was rejected.";
  }
  if (/ERR_CONNECTION|ERR_ADDRESS_UNREACHABLE|ERR_TUNNEL_CONNECTION_FAILED|ERR_EMPTY_RESPONSE/.test(error)) {
    return 'The connection to the site failed from here.';
  }
  return "The site couldn't be loaded from here.";
}

// The backend's pass lasts 10 minutes; stop using it a little before that.
const BOT_PASS_LIFETIME_MS = 9 * 60_000;

async function fetchBotPass(checkArea: HTMLElement): Promise<string | undefined> {
  let token: string | undefined;
  try {
    token = await getTurnstileToken(checkArea);
  } catch {
    throw new TestError("The bot check couldn't run. Refresh the page and try again.");
  }
  if (token === undefined) {
    return undefined;
  }
  const response = await request(`${API_URL}/verify`, "The bot check couldn't run. Try again in a moment.", {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ token }),
  });
  return ((await response.json()) as { pass: string }).pass;
}

let botPass: { value: Promise<string | undefined>; expiresAt: number } | undefined;

// A visitor does the bot check once, and every country in the run and any run
// soon after uses the same pass. A failed check isn't kept, so the next run can
// try again.
function getBotPass(checkArea: HTMLElement): Promise<string | undefined> {
  if (!botPass || Date.now() >= botPass.expiresAt) {
    const value = fetchBotPass(checkArea);
    const current = { value, expiresAt: Date.now() + BOT_PASS_LIFETIME_MS };
    botPass = current;
    value.catch(() => {
      if (botPass === current) {
        botPass = undefined;
      }
    });
  }
  return botPass.value;
}

// The backend's words for a pass it won't take (botCheckFailedMessage).
function isBotCheckMessage(message: string): boolean {
  return message.startsWith("The bot check didn't pass");
}

// A pass only works from the internet address it was given to, so moving to
// another one (mobile data, a VPN, an office network) makes it useless. This
// drops the refused pass and gets a new one. Countries refused together share
// the new one: only the first still finds the refused pass in place.
async function renewBotPass(refused: string | undefined, checkArea: HTMLElement): Promise<string | undefined> {
  const kept = botPass;
  if (kept && (await kept.value.catch(() => undefined)) === refused && botPass === kept) {
    botPass = undefined;
  }
  return getBotPass(checkArea);
}

// Runs one test in one region, with a screenshot and, if asked for, a scroll
// video. Regional
// tests start a Fargate task and are polled; the local test returns its
// results directly.
async function runTest(
  url: string,
  region: string,
  video: boolean,
  turnstile: string | undefined,
  onStarted?: () => void,
  // Runs even if the site just blocked the same test.
  fresh = false,
): Promise<RegionResult> {
  const response = await request(`${API_URL}/url`, "Couldn't start a browser here. Try again in a moment.", {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders()),
    },
    body: JSON.stringify({ url, region, video, turnstile, ...(fresh && { fresh }) }),
  }, 'Only public websites can be tested.');

  const data = (await response.json()) as UrlResponse;

  if (data.status === 'started' && data.testId) {
    onStarted?.();
    const result = await pollResult(data.testId, data.repeat);
    if (result.status === 'ok') {
      const refused = Boolean(result.blocked) && result.httpStatus === 451;
      return {
        state: 'ok',
        responseTimeMs: result.responseTimeMs,
        // A refusal is usually an empty page: the card explains it instead.
        screenshot: refused ? undefined : result.screenshot,
        bannerScreenshot: result.cookieBanner ? result.bannerScreenshot : undefined,
        video: result.video,
        blocked: result.blocked,
        refused,
        blockReason: result.blockReason,
        repeat: data.repeat,
        stillLoading: result.stillLoading,
      };
    }
    return { state: 'error', error: describeSiteError(result.error, region) };
  }
  return { state: 'ok', responseTimeMs: data.responseTimeMs, screenshot: data.screenshot, video: data.video };
}

// Returns the address as a full URL, or null if it isn't a usable website
// address.
function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    // An address pasted after another, or one missing its colon, leaves
    // "https" at the end of the host ("example.comhttps//example.com/page").
    // The address meant is the one after it.
    const doubled = parsed.hostname.match(/(?:^|[^-])(https?)$/);
    if (doubled && parsed.pathname.startsWith('//')) {
      return normalizeUrl(`${doubled[1]}://${parsed.pathname.replace(/^\/+/, '')}${parsed.search}${parsed.hash}`);
    }
    // A real hostname has a dot (example.com); localhost is for local testing.
    if (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

// "Brazil, Germany and India"
function joinNames(list: string[]): string {
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

function formatTime(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
}

// A test reports nothing until it finishes, so the meter is an estimate: it
// eases towards full without reaching it, paced for a run of under a minute.
function estimateProgress(elapsedMs: number): number {
  return 0.95 * (1 - Math.exp(-elapsedMs / 25_000));
}

function useElapsed(startedAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, now - startedAt);
}

// The countries whose flags make up the logo
const LOGO_REGIONS = ['us', 'germany', 'india', 'brazil'];

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-slate-600" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

// What the closed picker says: the first countries by name, then how many more.
function describeCountries(chosen: Region[], total: number): string {
  if (chosen.length === 0) {
    return 'Choose countries';
  }
  // "All" only when it means every country; on the free plan the total is
  // just the free ones, so name them instead.
  if (chosen.length === total && total > 2) {
    return `All ${total} countries`;
  }
  const names = chosen.slice(0, 2).map((region) => region.label).join(', ');
  return chosen.length > 2 ? `${names} +${chosen.length - 2} more` : names;
}

// The closed picker's short form, beside the chosen flags.
function countCountries(chosen: Region[], total: number): string {
  if (chosen.length === 0) {
    return 'Choose countries';
  }
  if (chosen.length === 1) {
    return chosen[0].label;
  }
  return chosen.length === total && total > 2 ? `All ${total} countries` : `${chosen.length} countries`;
}

// Whether the payment pop-up (pay-dialog.tsx) is over the page.
const isPayOpen = () => document.documentElement.classList.contains('is-pay-open');

// The countries as a dropdown: a line with the chosen flags that opens a list
// to search, grouped by continent, under a map that lights up as they're
// picked. On a phone the list is a sheet from the bottom of the screen.
function CountryPicker({
  selected,
  onToggle,
  onUnlock,
  onSetAll,
  errorId,
}: {
  selected: string[];
  onToggle: (value: string) => void;
  // Buys the day pass for the countries picked, plus the locked one pressed.
  onUnlock: (value?: string, freeChoice?: { label: string; onPick: () => void }) => void;
  onSetAll: (values: string[]) => void;
  errorId?: string;
}) {
  const labelId = useId();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState<string>();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // For a free visitor the US says "Free"; with their free try, the rest say
  // "1 free" until one is picked, then all but that one carry a lock. Pressing
  // a locked one opens the payment pop-up and doesn't tick it, so closing the
  // pop-up leaves them in the list with their free countries as they were.
  // "Select all" still ticks locked ones; under the list it then says what
  // they take, with a button to pay.
  const plan = usePlan();
  const freeTry = useFreeTry();
  const paidChosen = selected.filter(isProCountry);
  const badgeFor = (region: Region): 'free' | 'oneFree' | 'locked' | null => {
    if (plan !== 'free' || region.soon) return null;
    if (!isProCountry(region.value)) return 'free';
    if (freeTry && (paidChosen.length === 0 || paidChosen[0] === region.value)) return 'oneFree';
    return 'locked';
  };
  // Beside the US in the box: the free country still to pick.
  const offerOneFree = plan === 'free' && freeTry && paidChosen.length === 0;
  const available = REGIONS.filter((region) => !region.soon);
  const chosen = REGIONS.filter((region) => !region.soon && selected.includes(region.value));
  const allSelected = chosen.length === available.length;
  const lockedChosen = chosen.filter((region) => badgeFor(region) === 'locked');

  const needle = query.trim().toLowerCase();
  const matching = REGIONS.filter((region) =>
    `${region.label} ${region.value} ${region.keywords ?? ''}`.toLowerCase().includes(needle),
  );

  function pick(region: Region) {
    if (badgeFor(region) !== 'locked' || selected.includes(region.value)) {
      onToggle(region.value);
      return;
    }
    if (!freeTry) {
      onUnlock(region.value);
      return;
    }
    // Locked only because another country has their free test: they can move
    // it to this one instead of paying.
    const instead = REGIONS.filter((other) => paidChosen.includes(other.value));
    onUnlock(region.value, {
      label: `Not now, test ${inSentence(region)} free${instead.length === 1 ? ` instead of ${inSentence(instead[0])}` : ''}`,
      onPick: () => onSetAll([...selected.filter((value) => !isProCountry(value)), region.value]),
    });
  }

  function close(returnFocus = false) {
    setOpen(false);
    setQuery('');
    setPreview(undefined);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      // The list stays open behind the payment pop-up, to come back to.
      if (!rootRef.current?.contains(event.target as Node) && !isPayOpen()) {
        close();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    // On a phone the keyboard would cover the list, so only wider screens
    // start in the search box.
    if (window.matchMedia('(min-width: 640px)').matches) {
      searchRef.current?.focus();
      panelRef.current?.scrollIntoView({ block: 'nearest' });
    }
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <>
      <p id={labelId} className="sr-only">
        Test from
      </p>
      <div
        ref={rootRef}
        className="picker"
        onKeyDown={(event) => {
          if (open && event.key === 'Escape') {
            close(true);
          }
        }}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && !isPayOpen()) {
            close();
          }
        }}
      >
        <button
          ref={triggerRef}
          data-tour="countries"
          type="button"
          onClick={() => (open ? close() : setOpen(true))}
          aria-expanded={open}
          aria-controls={panelId}
          aria-labelledby={`${labelId} ${panelId}-summary`}
          aria-describedby={errorId}
          className={`picker-trigger ${open ? 'is-open' : ''}`}
        >
          {chosen.length > 0 && (
            <span className="picker-flags" aria-hidden>
              {chosen.slice(0, 4).map((region) => (
                <span key={region.value} className="picker-flag">
                  {region.flag}
                </span>
              ))}
            </span>
          )}
          {/* The pill is short, so it shows a count beside the flags; screen
              readers get the names. */}
          <span id={`${panelId}-summary`} className="sr-only">
            {describeCountries(chosen, available.length)}
          </span>
          <span aria-hidden className="min-w-0 flex-1 truncate text-left">
            {countCountries(chosen, available.length)}
          </span>
          {offerOneFree && <span className="picker-free shrink-0">+1 free</span>}
          <svg viewBox="0 0 24 24" className="picker-chevron size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>

        {open && <div className="picker-backdrop" aria-hidden />}

        <div ref={panelRef} id={panelId} role="group" aria-labelledby={labelId} hidden={!open} className="picker-panel">
          <div className="picker-map" aria-hidden>
            <CountryMap selected={selected} preview={preview} />
          </div>

          <div className="picker-search">
            <SearchIcon />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                // Enter picks the first match and is ready for the next one,
                // instead of submitting the test.
                if (event.key === 'Enter') {
                  event.preventDefault();
                  const first = matching.find((region) => !region.soon);
                  if (needle && first) {
                    pick(first);
                    setQuery('');
                  }
                }
              }}
              placeholder="Search countries"
              aria-label="Search countries"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="done"
              className="min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-500 sm:text-sm"
            />
          </div>

          <div className="picker-list">
            {matching.length === 0 && <p className="px-3 py-8 text-center text-sm text-slate-600">No country matches “{query.trim()}”.</p>}
            {AREAS.map((area) => {
              const regions = matching
                .filter((region) => region.area === area)
                // Countries ready to test come first, then A to Z.
                .sort((a, b) => Number(!!a.soon) - Number(!!b.soon) || a.label.localeCompare(b.label));
              if (regions.length === 0) {
                return null;
              }
              const ready = regions.filter((region) => !region.soon).map((region) => region.value);
              const allReady = ready.every((value) => selected.includes(value));
              return (
                <div key={area} role="group" aria-label={area} className="picker-area">
                  <div className="picker-area-heading">
                    <p>{area}</p>
                    {!needle && ready.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onSetAll(
                            allReady
                              ? selected.filter((value) => !ready.includes(value))
                              : [...new Set([...selected, ...ready])],
                          )
                        }
                        aria-label={`${allReady ? 'Clear' : 'Select'} all in ${area}`}
                        className="text-button rounded-full px-2 py-0.5 text-xs font-semibold"
                      >
                        {allReady ? 'Clear' : 'Select all'}
                      </button>
                    )}
                  </div>
                  <div className="picker-rows">
                    {regions.map((region) => {
                      const checked = selected.includes(region.value);
                      const badge = badgeFor(region);
                      return (
                        <label
                          key={region.value}
                          title={badge === 'locked' ? 'Open all countries: $1.99 for 48 hours' : undefined}
                          onMouseEnter={() => setPreview(region.value)}
                          onMouseLeave={() => setPreview(undefined)}
                          onFocus={() => setPreview(region.value)}
                          className={`picker-row ${checked ? 'is-checked' : ''} ${region.soon ? 'is-soon' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={region.soon}
                            onChange={() => pick(region)}
                            className="sr-only"
                          />
                          <span aria-hidden>{region.flag}</span>
                          <span className="min-w-0 flex-1 truncate">{region.label}</span>
                          {region.soon ? (
                            <span className="picker-soon">Soon</span>
                          ) : (
                            <>
                              {badge === 'free' && <span className="picker-free">Free</span>}
                              {badge === 'oneFree' && <span className="picker-free">1 free</span>}
                              {badge === 'locked' && <LockIcon />}
                              <span className="country-chip-mark" aria-hidden>
                                <CheckIcon />
                              </span>
                            </>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {lockedChosen.length > 0 ? (
            <div role="status" className="picker-unlock">
              <p>
                <LockIcon />{' '}
                <strong>{lockedChosen.length > 2 ? `${lockedChosen.length} of these countries` : joinNames(lockedChosen.map(inSentence))}</strong>{' '}
                {lockedChosen.length === 1 ? 'comes' : 'come'} with the 48-hour pass: all {available.length} countries, scroll videos and the
                live browser. $1.99, paid once.
              </p>
              <button type="button" onClick={() => onUnlock()} className="picker-upsell-cta">
                Open all countries, $1.99
              </button>
            </div>
          ) : plan === 'free' && (
            <p className="picker-pass-line">
              {offerOneFree ? 'Pick 1 more country free. ' : ''}All {available.length} countries:{' '}
              <a href="/pricing?buy=pass">
                <strong>$1.99 for 48 hours</strong>
              </a>
            </p>
          )}
          <div className="picker-footer">
            <button
              type="button"
              onClick={() => onSetAll(allSelected ? [] : available.map((region) => region.value))}
              className="text-button rounded-full px-2.5 py-1 text-sm font-semibold"
            >
              {allSelected ? 'Clear all' : 'Select all'}
            </button>
            <p role="status" className="ml-auto text-sm text-slate-700">
              {chosen.length} selected
            </p>
            <button type="button" onClick={() => close(true)} className="picker-done">
              Done
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// Pills beside the countries that add a Pro extra to the test: a scroll
// video, or the site live. A free visitor's press doesn't switch one on (a
// free test asking for video is refused in every country, leaving no
// screenshots at all); it opens a short offer instead.
function ProToggle({
  checked,
  onChange,
  tour,
  icon,
  label,
  hint,
  title,
  offer,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  tour: string;
  icon: React.ReactNode;
  label: string;
  hint: string;
  title: string;
  offer: string;
}) {
  const plan = usePlan();
  const isPro = plan === 'pro';
  const [offerOpen, setOfferOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!offerOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOfferOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOfferOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [offerOpen]);

  return (
    <span ref={wrapRef} className="video-toggle-wrap">
      <label
        data-tour={tour}
        title={isPro ? title : `${label} comes with the 48-hour pass, $1.99`}
        className={`country-chip box-chip cursor-pointer ${isPro && checked ? 'is-checked' : ''}`}
      >
        <input
          type="checkbox"
          checked={isPro && checked}
          aria-expanded={isPro ? undefined : offerOpen}
          onChange={(event) => {
            if (isPro) {
              onChange(event.target.checked);
            } else {
              setOfferOpen((open) => !open);
            }
          }}
          className="sr-only"
        />
        {icon}
        {label}
        {isPro ? (
          <span className="hidden text-xs font-normal text-slate-600 sm:inline">{hint}</span>
        ) : (
          // A quiet lock rather than another Pro tag: tapping still says
          // it's part of Pro before anything happens.
          <LockIcon />
        )}
      </label>
      {offerOpen && !isPro && (
        <span role="dialog" aria-label={`${label} comes with the 48-hour pass`} className="video-offer picker-upsell">
          <span className="video-offer-text">{offer}</span>
          <PassCta label="Get the 48-hour pass, $1.99" />
        </span>
      )}
    </span>
  );
}

// Every test takes a screenshot; this pill adds a video of the page
// scrolling, which takes a little longer.
function VideoToggle({ recordVideo, onChange }: { recordVideo: boolean; onChange: (recordVideo: boolean) => void }) {
  return (
    <ProToggle
      checked={recordVideo}
      onChange={onChange}
      tour="video"
      icon={<PlayIcon />}
      label="Video"
      hint="+10 s"
      title="Also record a video of the whole page scrolling. About 10 s longer."
      offer="A video of the whole page scrolling, from any country. It comes with the 48-hour pass, along with every country and the live browser. Your US screenshots stay free."
    />
  );
}

// The test's screenshot from the live country, shown behind the live
// browser while it starts.
function liveShot(result: RegionResult | undefined): string | undefined {
  return result?.state === 'ok' ? result.screenshot : undefined;
}

// Opens the site live in the first country picked, starting with the test:
// the live browser takes about 30 s to start, the same as the test, so it's
// ready about when the screenshots are.
function LiveToggle({ goLive, onChange }: { goLive: boolean; onChange: (goLive: boolean) => void }) {
  return (
    <ProToggle
      checked={goLive}
      onChange={onChange}
      tour="live"
      icon={<span className="live-dot" aria-hidden />}
      label="Live"
      hint="5 min"
      title="Also open your site live in the first country you picked: click, scroll and type in a real browser there for 5 minutes. It starts with the test."
      offer="Click, scroll and type on your site in a real browser in the country, live for 5 minutes. The 48-hour pass includes 3 live sessions, plus every country and scroll videos."
    />
  );
}

// A short tour of the test box. Each step lights up one part of the real
// page, found by its data-tour name, and says what it does.
const TOUR_STEPS = [
  {
    target: 'address',
    title: 'Type a website',
    text: "Any public address works, like example.com. You don't need an account.",
  },
  {
    target: 'countries',
    title: 'Choose the countries',
    text: 'Open this to pick where to test from. A real Chrome browser opens your site in each one.',
  },
  {
    target: 'video',
    title: 'Add a video, if you like',
    text: 'Every test takes a screenshot. Turn on Video to also record the whole page scrolling. It takes about 10 s longer.',
  },
  {
    target: 'live',
    title: 'Or use it live',
    text: 'Turn on Live to click, scroll and type on your site in a real browser in the first country you picked, for 5 minutes. It opens as the test runs.',
  },
  {
    target: 'start',
    title: 'Start the test',
    text: 'Press Test or Enter. Each country gets a card below with its screenshot and load time, usually in under a minute.',
  },
];

// Room the card needs under a part before it goes above it instead.
const TOUR_CARD_ROOM = 230;

function Tour({ onClose, onTry }: { onClose: () => void; onTry: () => void }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect>();
  const [radius, setRadius] = useState('16px');
  const cardRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const textId = useId();
  const step = TOUR_STEPS[index];
  const last = index === TOUR_STEPS.length - 1;

  // Bring the step's part into view, and keep the light on it as the page
  // scrolls or resizes.
  useLayoutEffect(() => {
    const element = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
    if (!element) {
      return;
    }
    element.scrollIntoView({ block: 'center', behavior: REDUCE_MOTION ? 'auto' : 'smooth' });
    const own = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 8;
    setRadius(`${Math.min(own, 28) + 6}px`);
    const update = () => setRect(element.getBoundingClientRect());
    update();
    window.addEventListener('scroll', update, { capture: true, passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, { capture: true });
      window.removeEventListener('resize', update);
    };
  }, [step.target]);

  // The card can only take focus once it's placed and showing.
  const placed = rect !== undefined;
  useEffect(() => {
    if (placed) {
      cardRef.current?.focus();
    }
  }, [index, placed]);

  // Esc and the arrow keys work wherever focus is while the tour is open.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowRight' && !last) {
        setIndex(index + 1);
      } else if (event.key === 'ArrowLeft' && index > 0) {
        setIndex(index - 1);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [index, last, onClose]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Tab') {
      // Keep the keyboard inside the card while the tour is open.
      const buttons = [...(cardRef.current?.querySelectorAll('button') ?? [])];
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      event.preventDefault();
      buttons[(at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    }
  }

  // The card sits under the lit part, or above it when there's no room,
  // and stays inside the screen.
  let cardStyle: React.CSSProperties = { visibility: 'hidden' };
  if (rect) {
    const width = Math.min(340, window.innerWidth - 32);
    const left = Math.min(Math.max(16, rect.left + rect.width / 2 - width / 2), window.innerWidth - 16 - width);
    cardStyle =
      window.innerHeight - rect.bottom >= TOUR_CARD_ROOM
        ? { left, width, top: rect.bottom + 16 }
        : { left, width, bottom: window.innerHeight - rect.top + 16 };
  }

  return (
    <div className="tour" onKeyDown={onKeyDown}>
      {rect && (
        <div
          className="tour-spot"
          style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12, borderRadius: radius }}
          aria-hidden
        />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        tabIndex={-1}
        className="tour-card"
        style={cardStyle}
      >
        <p className="tour-count">
          Step {index + 1} of {TOUR_STEPS.length}
        </p>
        <h2 id={titleId} className="mt-1 text-[17px] font-bold text-slate-900">
          {step.title}
        </h2>
        <p id={textId} className="mt-1.5 text-sm leading-relaxed text-slate-700">
          {step.text}
        </p>
        <div className="mt-4 flex items-center gap-2">
          <span className="tour-dots" aria-hidden>
            {TOUR_STEPS.map((item, itemIndex) => (
              <i key={item.target} className={itemIndex === index ? 'is-active' : ''} />
            ))}
          </span>
          <span className="ml-auto flex items-center gap-2">
            {last ? (
              <>
                <button type="button" onClick={onClose} className="retry-button">
                  Done
                </button>
                <button type="button" onClick={onTry} className="picker-done">
                  Try example.com
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={onClose} className="text-button rounded-full px-2.5 py-1 text-sm font-semibold">
                  Skip
                </button>
                {index > 0 && (
                  <button type="button" onClick={() => setIndex(index - 1)} className="retry-button">
                    Back
                  </button>
                )}
                <button type="button" onClick={() => setIndex(index + 1)} className="picker-done">
                  Next
                </button>
              </>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

function TourIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4.5M12 8h.01" />
    </svg>
  );
}

function ArrowUpIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m2.5 6.5 2.4 2.4 4.6-5.4" />
    </svg>
  );
}

// The world map behind the hero, with a dot where each country's browsers
// run. A chosen country's dot is lit. It is only a picture: countries are
// picked with the picker. preview marks the country being pointed at there,
// even one with no browsers yet.
function CountryMap({ selected, preview }: { selected: string[]; preview?: string }) {
  return (
    <div className="world-map">
      <div className="world-map-image" />
      {REGIONS.map(
        (region) =>
          region.pin &&
          (!region.soon || region.value === preview) && (
            <span
              key={region.value}
              className={`map-dot ${selected.includes(region.value) ? 'is-checked' : ''} ${region.value === preview ? 'is-preview' : ''}`}
              style={{ left: `${region.pin.x}%`, top: `${region.pin.y}%` }}
            />
          ),
      )}
    </div>
  );
}

// A phone, or a browser asked to save data, gets the examples as pictures: the
// videos are a megabyte or two each.
const IS_PHONE = window.matchMedia('(max-width: 639px)').matches;
const SAVE_DATA = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
const EXAMPLE_VIDEOS = !IS_PHONE && !SAVE_DATA;

// How long an example shows each country before moving to the next.
const SHOWCASE_MS = 6000;

// A browser window playing one real example, moving through its countries to
// show the same address giving a different page in each. A visitor can pick a
// country, pause, or open the page larger, which holds it on that country. With
// reduced motion it starts paused, on the screenshot.
function ExampleShowcase({
  example,
  hold,
  onZoom,
}: {
  example: Example;
  hold: boolean;
  onZoom: (shot: Shot, view: View) => void;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(REDUCE_MOTION);
  const shot = example.shots[index];
  // Nothing plays, downloads or moves on until the example is on screen.
  const [onScreen, setOnScreen] = useState(false);
  const figureRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(figureRef.current!);
    return () => observer.disconnect();
  }, []);
  const playing = Boolean(EXAMPLE_VIDEOS && shot.video && !paused && onScreen);

  useEffect(() => {
    if (paused || hold || !onScreen) {
      return;
    }
    const timer = window.setTimeout(() => setIndex((index + 1) % example.shots.length), SHOWCASE_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, hold, onScreen, example.shots.length]);

  return (
    <figure ref={figureRef} className="showcase">
      <div className="showcase-window">
        <div className="showcase-bar">
          <span className="showcase-lights" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span className="showcase-address">{example.url}</span>
        </div>
        <div className="showcase-screen">
          <button
            type="button"
            onClick={() => onZoom(shot, playing ? 'video' : 'screenshot')}
            aria-label={`Enlarge ${example.url} from ${shot.region.label}`}
            className="block size-full cursor-zoom-in"
          >
            {playing ? (
              <video
                key={shot.region.value}
                ref={playMuted}
                src={shot.video}
                poster={shot.screenshot}
                loop
                playsInline
                className="fade-in block size-full object-cover object-top"
              />
            ) : (
              <img key={shot.region.value} src={shot.screenshot} alt="" className="fade-in block size-full object-cover object-top" />
            )}
          </button>
          <p className="showcase-badge">
            <span aria-hidden>{shot.region.flag}</span>
            <span>
              <strong>Seen from {shot.region.label}</strong>
              {shot.responseTimeMs !== undefined && <span className="block">Loaded in {formatTime(shot.responseTimeMs)}</span>}
            </span>
          </p>
        </div>
      </div>
      <div className="showcase-tabs">
        {example.shots.map((item, itemIndex) => (
          <button
            key={item.region.value}
            type="button"
            onClick={() => setIndex(itemIndex)}
            aria-pressed={itemIndex === index}
            aria-label={`Show ${example.url} from ${item.region.label}`}
            className={`showcase-tab ${itemIndex === index ? 'is-active' : ''} ${paused || !onScreen ? 'is-paused' : ''}`}
            style={{ '--showcase-ms': `${SHOWCASE_MS}ms` } as React.CSSProperties}
          >
            <span aria-hidden>{item.region.flag}</span>
            <span className="hidden sm:inline">{item.region.label}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? 'Play the example' : 'Pause the example'}
          className="showcase-pause"
        >
          {paused ? <PlayIcon /> : <PauseIcon />}
        </button>
      </div>
    </figure>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
      <path d="M4.5 3h2.2v10H4.5zM9.3 3h2.2v10H9.3z" />
    </svg>
  );
}

// The test a visitor was setting up when they went to buy a pass or Pro, so
// it can run as soon as they're back from Stripe. Kept in localStorage for an
// hour: Stripe sends them back to this tab, but sign-in on the way can open
// another.
const CHECKOUT_TEST_KEY = 'checkoutTest';
const CHECKOUT_TEST_LIFETIME = 60 * 60 * 1000;

function rememberCheckoutTest(url: string, regions: string[]) {
  try {
    localStorage.setItem(CHECKOUT_TEST_KEY, JSON.stringify({ url, regions, at: Date.now() }));
  } catch {
    // Private browsing can refuse storage; the visitor just starts again.
  }
}

function takeCheckoutTest(): { url: string; regions: string[] } | null {
  try {
    const raw = localStorage.getItem(CHECKOUT_TEST_KEY);
    localStorage.removeItem(CHECKOUT_TEST_KEY);
    const saved = raw ? (JSON.parse(raw) as { url?: unknown; regions?: unknown; at?: unknown }) : null;
    if (!saved || typeof saved.at !== 'number' || Date.now() - saved.at > CHECKOUT_TEST_LIFETIME) return null;
    const regions = Array.isArray(saved.regions) ? saved.regions.filter((region): region is string => REGIONS.some((r) => r.value === region)) : [];
    return { url: typeof saved.url === 'string' ? saved.url : '', regions };
  } catch {
    return null;
  }
}

// Back from Stripe without paying: "?pass=cancelled".
function readCancelled(): boolean {
  return new URLSearchParams(window.location.search).get('pass') === 'cancelled';
}

// Back from Stripe: "?pass=welcome" or "?pro=welcome" on the address.
function readWelcome(): 'pass' | 'pro' | null {
  const params = new URLSearchParams(window.location.search);
  if (params.get('pass') === 'welcome') return 'pass';
  if (params.get('pro') === 'welcome') return 'pro';
  return null;
}

function App() {
  const [url, setUrl] = useState(LINKED_TEST.url);
  const [urlError, setUrlError] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');
  const checkAreaRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string[]>(LINKED_TEST.countries);
  const [testedUrl, setTestedUrl] = useState('');
  // A scroll video adds time and cost, so tests take a screenshot only unless
  // the visitor asks for one.
  const [recordVideo, setRecordVideo] = useState(false);
  const [testedVideo, setTestedVideo] = useState(false);
  // Live opens the site in a real browser in the first country picked,
  // started together with the test.
  const [goLive, setGoLive] = useState(false);
  const [liveTest, setLiveTest] = useState<{ region: Region; site: string; key: number } | null>(null);
  const [results, setResults] = useState<Record<string, RegionResult>>({});
  // The enlarged view holds every shot of the test, so it can flip between
  // countries in place.
  const [zoomed, setZoomed] = useState<{ shots: Shot[]; index: number; view: View; site: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [exampleIndex, setExampleIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const tourButtonRef = useRef<HTMLButtonElement>(null);
  const [touring, setTouring] = useState(false);
  const resultsRef = useRef<HTMLElement>(null);
  const urlErrorId = useId();
  const countryErrorId = useId();

  const isSubmitting = checking || Object.values(results).some((result) => result.state === 'running');

  // Free visitors can only run the free countries. The backend refuses the
  // rest anyway, so they're left out here rather than started and shown as
  // failures. Until the plan has loaded, a visitor counts as free.
  const plan = usePlan();
  const signedIn = useSignedIn();
  const freeTry = useFreeTry();
  // A free visitor runs the free countries, plus one other with their free
  // try; the rest need the day pass.
  const runnable = (regions: string[]) =>
    plan === 'pro' || freeTryCovers(regions, freeTry) ? regions : regions.filter((region) => !isProCountry(region));

  // A link can carry Pro countries, like a country page's "Test from Japan
  // now". A free visitor keeps only the free ones (or the starting ones if
  // none are left), and a notice names the Pro ones, so the swap is never
  // silent.
  const [linkedPro, setLinkedPro] = useState<string[]>([]);
  useEffect(() => {
    if (plan !== 'free') {
      setLinkedPro([]);
      return;
    }
    // Back from Stripe without paying: put the test back as it was, and offer
    // the free countries now or the pass again.
    if (!readCancelled()) return;
    const params = new URLSearchParams(window.location.search);
    params.delete('pass');
    const rest = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
    const saved = takeCheckoutTest();
    if (!saved || saved.regions.length === 0) return;
    setUrl(saved.url);
    const free = runnable(saved.regions);
    setSelected(free.length > 0 ? saved.regions : [...new Set([...STARTING_COUNTRIES, ...saved.regions])]);
    setLinkedPro(saved.regions.filter((region) => isProCountry(region)));
    // Only once the plan is known, so a pass bought meanwhile isn't missed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);
  const labelOf = (value: string) => COUNTRIES.find((region) => region.value === value)?.label ?? value;
  const linkedProNames = linkedPro.map((value) => COUNTRIES.find((region) => region.value === value)?.label ?? value);
  const freeNames = runnable(selected)
    .map((value) => COUNTRIES.find((region) => region.value === value)?.label ?? value)
    .map((label) => (label.startsWith('United ') ? `the ${label.replace('United States', 'US').replace('United Kingdom', 'UK')}` : label));

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // A locked country, or "Open all countries", in the list goes to the day
  // pass. Once it's on, the test runs with the countries picked and that one.
  function unlockCountries(extra?: string, freeChoice?: { label: string; onPick: () => void }) {
    rememberCheckoutTest(normalizeUrl(url) ?? '', extra ? [...selected, extra] : selected);
    if (freeChoice) startPassOrFree(freeChoice);
    else startPass();
  }

  function toggleRegion(value: string) {
    setLinkedPro([]);
    setSelected((current) =>
      current.includes(value) ? current.filter((region) => region !== value) : [...current, value],
    );
  }

  function setResult(region: string, result: RegionResult) {
    setResults((current) => ({ ...current, [region]: result }));
  }

  // Returns the bot pass, or null if the check failed and said why on the form.
  async function passBotCheck(): Promise<string | undefined | null> {
    setCheckError('');
    setChecking(true);
    try {
      return await getBotPass(checkAreaRef.current!);
    } catch (error) {
      if (!(error instanceof TestError)) {
        console.error(error);
      }
      setCheckError(error instanceof TestError ? error.message : 'Something went wrong. Try again.');
      return null;
    } finally {
      setChecking(false);
    }
  }

  async function runRegion(region: string, target: string, video: boolean, pass: string | undefined, fresh = false) {
    setResult(region, { state: 'running', startedAt: Date.now() });
    try {
      const result = await runTest(target, region, video, pass, () => {}, fresh).catch(async (error) => {
        if (!(error instanceof TestError) || !isBotCheckMessage(error.message)) throw error;
        const renewed = await renewBotPass(pass, checkAreaRef.current!);
        return runTest(target, region, video, renewed, () => {}, fresh);
      });
      setResult(region, result);
      // The free try is used once it showed the site; a failed or blocked
      // test gets it back from the backend.
      if (plan === 'free' && isProCountry(region) && result.state === 'ok' && !result.blocked) {
        markFreeTryUsed();
      }
    } catch (error) {
      if (!(error instanceof TestError)) {
        console.error(error);
      }
      // The backend says this address's free try is already used.
      if (error instanceof TestError && isProCountry(region) && isPassNeededMessage(error.message)) {
        markFreeTryUsed();
      }
      setResult(region, {
        state: 'error',
        error: error instanceof TestError ? error.message : 'Something went wrong. Try again.',
      });
    }
  }

  async function retryRegion(region: string, fresh = false) {
    // Shown as running from the click, which takes the Retry button away: the
    // bot check takes a moment, and each click in it used to send a test.
    const before = results[region];
    if (before.state === 'running') return;
    setResult(region, { state: 'running', startedAt: Date.now() });
    const pass = await passBotCheck();
    if (pass === null) {
      setResult(region, before);
      return;
    }
    await runRegion(region, testedUrl, testedVideo, pass, fresh);
  }

  async function startTest(target: string, requested: string[], video: boolean, live = false) {
    const regions = runnable(requested);
    if (regions.length === 0) {
      return;
    }
    setResults({});

    // Nothing is sent, and no card or timer shows, until the check has passed.
    const pass = await passBotCheck();
    if (pass === null) {
      return;
    }

    setTestedUrl(target);
    setTestedVideo(video);
    const liveRegion = live ? REGIONS.find((region) => region.value === regions[0]) : undefined;
    if (liveRegion) {
      // One live session at a time: a new one replaces any still open.
      endLiveSession();
      setLiveTest({ region: liveRegion, site: target, key: Date.now() });
    }
    // A phone shows little of the results under the form, so there they go to
    // the top of the screen, with the keyboard out of the way.
    if (IS_PHONE) (document.activeElement as HTMLElement | null)?.blur();
    requestAnimationFrame(() =>
      resultsRef.current?.scrollIntoView({ behavior: REDUCE_MOTION ? 'auto' : 'smooth', block: IS_PHONE ? 'start' : 'nearest' }),
    );

    await Promise.all(regions.map((region) => runRegion(region, target, video, pass)));
  }

  // The countries picked go past what's free: the test button buys the pass,
  // and a note under it offers the free part instead. The US if none is.
  const needsPass = plan === 'free' && selected.some(isProCountry) && !freeTryCovers(selected, freeTry);
  // Right after a test the box still holds the same one, and offering to pay
  // for what was just seen free would be wrong: the offer is under the results.
  const justTested =
    normalizeUrl(url) === testedUrl &&
    Object.keys(results).length === selected.length &&
    selected.every((region) => region in results);
  const freeInstead = freePart(selected, freeTry).length > 0 ? freePart(selected, freeTry) : STARTING_COUNTRIES;

  const needPassNames = selected.filter((region) => !freeInstead.includes(region)).map((region) => labelOf(region).replace(/^United/, 'the United'));

  async function testFreePart() {
    if (isSubmitting) return;
    const target = normalizeUrl(url);
    if (!target) {
      setUrlError('Enter a website address, like example.com');
      inputRef.current?.focus();
      return;
    }
    setSelected(freeInstead);
    await startTest(target, freeInstead, false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const target = normalizeUrl(url);
    if (!target) {
      setUrlError('Enter a website address, like example.com');
      inputRef.current?.focus();
      return;
    }
    if (selected.length === 0) {
      return;
    }

    const chosen = REGIONS.filter((region) => selected.includes(region.value)).map((region) => region.value);
    // Other countries need the day pass, beyond the one free try: buy it
    // straight away, and the test runs once it's on (the welcome effect below).
    if (needsPass) {
      rememberCheckoutTest(target, chosen);
      startPass();
      return;
    }
    const left = chosen.filter((region) => !runnable(chosen).includes(region));
    setLinkedPro(left);
    await startTest(target, chosen, recordVideo && plan === 'pro', goLive && plan === 'pro');
  }

  // On the way to pricing, remember the test being set up, with the country
  // whose offer was clicked, so it runs once they've paid (below).
  const draftRef = useRef({ url, selected });
  draftRef.current = { url, selected };
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || new URL(link.href, window.location.href).pathname.replace(/\.html$/, '') !== '/pricing') return;
      const extra = link.closest('[data-region]')?.getAttribute('data-region');
      const { url: draftUrl, selected: draftRegions } = draftRef.current;
      rememberCheckoutTest(draftUrl, extra && !draftRegions.includes(extra) ? [...draftRegions, extra] : draftRegions);
    };
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, []);

  // Back from paying: say so, and run the test they were setting up once the
  // new plan has loaded. Stripe's webhook can land a moment after the
  // visitor, so ask for the plan again a few times until it shows.
  const [welcome] = useState(readWelcome);
  const [welcomeReady, setWelcomeReady] = useState(false);
  const [welcomeSlow, setWelcomeSlow] = useState(false);
  useEffect(() => {
    if (!welcome) return;
    const params = new URLSearchParams(window.location.search);
    params.delete('pass');
    params.delete('pro');
    const rest = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
  }, [welcome]);
  useEffect(() => {
    if (!welcome || welcomeReady || plan === null) return;
    if (plan === 'pro') {
      setWelcomeReady(true);
      const saved = takeCheckoutTest();
      if (!saved || saved.regions.length === 0) return;
      setSelected(saved.regions);
      setUrl(saved.url);
      const target = normalizeUrl(saved.url);
      if (target) void startTest(target, saved.regions, false);
      return;
    }
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      refreshPlan();
      if (tries >= 10) {
        window.clearInterval(timer);
        setWelcomeSlow(true);
      }
    }, 2000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [welcome, welcomeReady, plan]);

  const resultRegions = REGIONS.filter((region) => region.value in results);
  const finished = resultRegions.filter((region) => results[region.value].state !== 'running').length;
  const isBlocked = (result: RegionResult) => result.state === 'ok' && Boolean(result.blocked);
  const loaded = resultRegions.filter((region) => results[region.value].state === 'ok' && !isBlocked(results[region.value])).length;
  // Countries where the page finished loading within the tester's 25s.
  const loadedInTime = resultRegions.filter((region) => {
    const result = results[region.value];
    return result.state === 'ok' && !result.blocked && !result.stillLoading;
  }).length;
  // Countries the site refused (451), and ones its firewall blocked.
  const refusedRegions = resultRegions.filter((region) => {
    const result = results[region.value];
    return result.state === 'ok' && Boolean(result.refused);
  });
  const blockedCount = resultRegions.filter((region) => isBlocked(results[region.value])).length - refusedRegions.length;
  // Of those, the ones whose page said it was the country, and whether every
  // other one said it was a check for automated browsers.
  const blockedFor = (reason?: string) =>
    resultRegions.filter((region) => {
      const result = results[region.value];
      return result.state === 'ok' && Boolean(result.blocked) && !result.refused && result.blockReason === reason;
    });
  const countryBlocked = blockedFor('country');
  const botBlocked = blockedFor('bot');
  const slowCount = resultRegions.filter((region) => {
    const result = results[region.value];
    return result.state === 'ok' && !result.blocked && Boolean(result.stillLoading);
  }).length;
  // A test takes up to a minute, so visitors often switch tabs while it runs.
  // The tab title counts the countries as they finish, and once all have,
  // says so until the visitor comes back.
  useEffect(() => {
    const total = resultRegions.length;
    if (total === 0) {
      document.title = PAGE_TITLE;
      return;
    }
    if (finished < total) {
      document.title = `(${finished}/${total}) Testing… · TestGlobally`;
      return;
    }
    const watching = () => document.visibilityState === 'visible' && document.hasFocus();
    if (watching()) {
      document.title = PAGE_TITLE;
      return;
    }
    document.title = loaded > 0 ? '✓ Results ready · TestGlobally' : "✕ Didn't load · TestGlobally";
    function onReturn() {
      if (watching()) {
        document.title = PAGE_TITLE;
        stopListening();
      }
    }
    function stopListening() {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    }
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    return stopListening;
  }, [resultRegions.length, finished, loaded]);

  let fastest: { region: Region; ms: number } | undefined;
  let slowest: { region: Region; ms: number } | undefined;
  for (const region of resultRegions) {
    const result = results[region.value];
    if (result.state === 'ok' && !result.blocked && !result.stillLoading && result.responseTimeMs !== undefined) {
      if (!fastest || result.responseTimeMs < fastest.ms) {
        fastest = { region, ms: result.responseTimeMs };
      }
      if (!slowest || result.responseTimeMs > slowest.ms) {
        slowest = { region, ms: result.responseTimeMs };
      }
    }
  }

  // Once every country has finished, the line says how the test went: how
  // many countries the site loaded in, and the fastest and slowest of them.
  const allFinished = resultRegions.length > 0 && finished === resultRegions.length;
  let summary = `${finished} of ${resultRegions.length} countries finished`;
  if (allFinished) {
    const limitCount = resultRegions.filter((region) => {
      const result = results[region.value];
      return result.state === 'error' && isDailyLimitMessage(result.error);
    }).length;
    if (loaded === 0 && limitCount > 0) {
      summary = "You've used today's free tests";
    } else if (loaded === 0 && refusedRegions.length > 0) {
      summary = `The site refused our visit from ${listCountries(refusedRegions)}`;
    } else if (loaded === 0 && blockedCount > 0) {
      summary =
        countryBlocked.length > 0
          ? `The site doesn't allow visitors from ${listCountries(countryBlocked)}`
          : botBlocked.length === blockedCount
            ? "The site checks for automated browsers, so ours was turned away. Real visitors are most likely fine"
            : "The site blocked our visit and didn't say why";
    } else if (loaded === 0 && nonPublicSite(testedUrl)) {
      summary = "This looks like a staging or internal site, so it couldn't be opened from outside its network";
    } else if (loaded === 0) {
      summary = "The site didn't load from any country";
    } else if (resultRegions.length === 1) {
      summary = fastest
        ? `Loaded from ${fastest.region.label} in ${formatTime(fastest.ms)}`
        : slowCount > 0
          ? `Still loading after 25s from ${resultRegions[0].label}`
          : 'Loaded';
    } else {
      summary =
        loadedInTime > 0
          ? `Loaded in ${loadedInTime} of ${resultRegions.length} countries`
          : `Didn't finish loading in ${resultRegions.length - blockedCount - refusedRegions.length} of ${resultRegions.length} countries`;
      if (fastest && slowest && fastest.region !== slowest.region) {
        summary += ` · fastest ${fastest.region.label} ${formatTime(fastest.ms)} · slowest ${slowest.region.label} ${formatTime(slowest.ms)}`;
      }
      if (slowCount > 0 && loadedInTime > 0) {
        summary += ` · ${slowCount} still loading after 25s`;
      }
      if (refusedRegions.length > 0) {
        summary += ` · refused from ${listCountries(refusedRegions)}`;
      }
      if (blockedCount > 0) {
        summary += ` · blocked in ${blockedCount}`;
      }
    }
  }

  // After a test that only used the free countries and showed the site, the
  // next step is seeing it from countries where it may well differ: a free
  // account's tries, and after them Pro.
  const offerMoreCountries =
    allFinished &&
    plan === 'free' &&
    signedIn !== null &&
    loaded > 0 &&
    resultRegions.every((region) => !isProCountry(region.value));
  // After the free try showed the site from another country: the moment to
  // offer the rest, with a locked country or two beside the result.
  const seenPro = resultRegions.filter((region) => {
    const result = results[region.value];
    return isProCountry(region.value) && result.state === 'ok' && !result.blocked;
  });
  const offerRest = allFinished && plan === 'free' && signedIn !== null && seenPro.length > 0;
  // Counted once part of the offer is really on screen, since the results can
  // reach below it.
  useEffect(() => {
    if (!offerRest || !resultsRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        countOfferSeen();
      },
      { threshold: 0.5 },
    );
    resultsRef.current.querySelectorAll('.locked-card, .after-trial').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [offerRest]);
  // Nothing but blocks: offer the site's home country, where it's likeliest to
  // open. Not when it checks for automated browsers, which stops ours anywhere.
  const home = allFinished && plan !== null && signedIn !== null && loaded === 0 && blockedCount + refusedRegions.length > 0 && botBlocked.length === 0
    ? homeCountry(hostName(testedUrl))
    : undefined;
  const homeRegion = home && COUNTRIES.find((region) => region.value === home.value && !region.soon && !(region.value in results));
  const homeFree = homeRegion !== undefined && (plan === 'pro' || !isProCountry(homeRegion.value) || freeTry);
  // Paying is only offered when the site said it's about the country: with no
  // reason given, it may well block us there too.
  const homeOffer = homeRegion && (homeFree || countryBlocked.length + refusedRegions.length > 0) ? homeRegion : undefined;
  const nextLocked = NEXT_COUNTRIES.filter((value) => !(value in results));
  // Enough locked cards to fill the row.
  const lockedCards = offerRest
    ? COUNTRIES.filter((region) => nextLocked.slice(0, resultRegions.length % 2 === 1 ? 1 : 2).includes(region.value))
    : [];
  const lockedCount = COUNTRIES.filter((region) => !region.soon && isProCountry(region.value) && !(region.value in results)).length;
  function tryMoreCountries(more: string[]) {
    if (isSubmitting) return;
    const regions = [...resultRegions.map((region) => region.value), ...more];
    setSelected(regions);
    // They need the day pass: buy it, and this test runs once it's on.
    rememberCheckoutTest(testedUrl, regions);
    startPass();
  }

  const resultShots: Shot[] = [];
  for (const region of resultRegions) {
    const result = results[region.value];
    if (result.state === 'ok' && result.screenshot) {
      resultShots.push({
        region,
        screenshot: result.screenshot,
        bannerScreenshot: result.bannerScreenshot,
        // A page still loading has no load time to show.
        responseTimeMs: result.stillLoading ? undefined : result.responseTimeMs,
        video: result.video,
      });
    }
  }

  function zoom(shots: Shot[], shot: Shot, view: View, site: string) {
    setZoomed({ shots, index: Math.max(0, shots.findIndex((item) => item.region.value === shot.region.value)), view, site });
  }

  // Tests another address in the countries just tested, like the public
  // site in place of a staging copy that couldn't be reached.
  function testOtherSite(next: string) {
    const target = normalizeUrl(next);
    if (!target || isSubmitting) return;
    setUrl(next);
    setUrlError('');
    void startTest(target, resultRegions.map((region) => region.value), false);
  }

  async function copyTestLink() {
    try {
      await navigator.clipboard.writeText(testLink(testedUrl, resultRegions.map((region) => region.value)));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error(error);
    }
  }

  const startLabel = isSubmitting ? (checking ? 'Checking…' : 'Testing…') : startLabelFor(selected, plan, freeTry);

  const shown = EXAMPLES[exampleIndex];
  // A free visitor runs the example from its free countries only, and the
  // button says so, instead of starting countries that would be refused.
  const exampleRegions = shown.shots.map((shot) => shot.region.value);
  const labelsOf = (values: string[]) =>
    joinNames(shown.shots.filter((shot) => values.includes(shot.region.value)).map((shot) => (shot.region.label.startsWith('United ') ? `the ${shot.region.label}` : shot.region.label)));
  // The example never spends the free test from a Pro country: that's worth
  // more on the visitor's own site.
  const exampleRuns = plan === 'pro' ? exampleRegions : exampleRegions.filter((region) => !isProCountry(region));
  const exampleFree = labelsOf(exampleRuns);
  const exampleLocked = labelsOf(exampleRegions.filter((region) => !exampleRuns.includes(region)));

  return (
    <main className="relative px-4 pb-12 pt-4 text-slate-800">
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="hero-glow">
          <div className="hero-glow-orb" />
        </div>
      </div>

      <SiteHeader
        flags={LOGO_REGIONS.flatMap((value) => REGIONS.filter((region) => region.value === value).map((region) => region.flag))}
        account={<AccountButton />}
      />

      <div className="relative mx-auto mt-6 flex max-w-4xl flex-col items-center text-center sm:mt-8">
        <h1 className="text-balance text-3xl font-bold tracking-tight text-[#3a1408] sm:text-[36px] lg:whitespace-nowrap lg:text-[40px]">
          See your website from another country
        </h1>
        <p className="mt-3 max-w-3xl text-base text-slate-700 sm:text-lg">
          Real Chrome browsers open your site in the countries you pick.
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-8 flex w-full max-w-3xl flex-col items-center gap-3">
          {/* One box holds the whole test: the address on top, and under it
              the countries, the video choice and the button to start. */}
          <div
            className={`prompt-box w-full ${urlError ? 'is-invalid' : ''}`}
            // The box reads as one field, so a press on its empty space goes to the address.
            onMouseDown={(event) => {
              if (!(event.target as Element).closest('button, label, input, .picker')) {
                event.preventDefault();
                inputRef.current?.focus();
              }
            }}
          >
            <label className="block pb-5 sm:pb-8">
              <span className="sr-only">Website address</span>
              <input
                ref={inputRef}
                data-tour="address"
                type="text"
                inputMode="url"
                autoFocus
                autoComplete="url"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="go"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setUrlError('');
                }}
                placeholder="Your website, like example.com"
                aria-invalid={urlError ? true : undefined}
                aria-describedby={urlError ? urlErrorId : undefined}
                className="block h-8 w-full bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-500 sm:text-lg"
              />
            </label>
            {/* On a phone the pills take two rows; the send button sits on
                the lower one, beside Video and Live, not between the rows. */}
            <div className="flex items-end gap-2 sm:items-center">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <CountryPicker
                  selected={selected}
                  onToggle={toggleRegion}
                  onUnlock={unlockCountries}
                  onSetAll={setSelected}
                  errorId={selected.length === 0 ? countryErrorId : undefined}
                />
                <VideoToggle recordVideo={recordVideo} onChange={setRecordVideo} />
                <LiveToggle goLive={goLive} onChange={setGoLive} />
              </div>
              <button
                ref={sendRef}
                data-tour="start"
                type="submit"
                disabled={isSubmitting}
                aria-label={startLabel}
                className={`send-button ${isSubmitting ? '' : 'has-words'}`}
              >
                {/* Phones have room for a word or two: whether pressing it is
                    free, or goes to pay. */}
                <span className="hidden sm:inline">{startLabel}</span>
                {!isSubmitting && (
                  <span className="sm:hidden">{needsPass ? '$1.99' : plan === 'pro' || selected.length === 0 ? 'Test' : 'Test free'}</span>
                )}
                {isSubmitting ? <span className="spinner" aria-hidden /> : <ArrowUpIcon />}
              </button>
            </div>
          </div>
          {urlError && (
            <p id={urlErrorId} role="alert" className="self-start text-left text-sm font-medium text-rose-700">
              {urlError}
            </p>
          )}
          {linkedPro.length > 0 && (
            <div role="status" className="picker-upsell linked-pro">
              <p>
                <strong>{joinNames(linkedProNames)}</strong> {linkedPro.length === 1 ? 'needs' : 'need'} the 48-hour pass:
                every country for $1.99, paid once.
                {freeNames.length > 0 && <> {joinNames(freeNames).replace(/^the/, 'The')} {freeNames.length === 1 ? 'is' : 'are'} free.</>}
              </p>
              {freeNames.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const target = normalizeUrl(url);
                    if (!target) {
                      setUrlError('Enter a website address, like example.com');
                      inputRef.current?.focus();
                      return;
                    }
                    const free = runnable(selected);
                    setSelected(free);
                    setLinkedPro([]);
                    void startTest(target, free, false);
                  }}
                  className="text-button rounded-full px-3 py-1 text-sm font-semibold"
                >
                  Run {joinNames(freeNames)} free
                </button>
              )}
              <PassCta label={`Unlock ${linkedProNames.length === 1 ? linkedProNames[0] : 'them'} now, $1.99`} />
            </div>
          )}
          {needsPass && !justTested && linkedPro.length === 0 && !isSubmitting && (
            <div role="status" className="picker-upsell linked-pro">
              <p>
                <strong>{needPassNames.length > 2 ? `${needPassNames.length} of these countries` : joinNames(needPassNames)}</strong>{' '}
                {needPassNames.length === 1 ? 'comes' : 'come'} with the 48-hour pass: every country, scroll videos and the live
                browser. $1.99, paid once, full refund within 7 days.
              </p>
              <button type="submit" className="picker-upsell-cta">
                Test {selected.length === 1 ? labelOf(selected[0]) : `all ${selected.length} countries`}, $1.99
              </button>
              <button type="button" onClick={() => void testFreePart()} className="picker-upsell-cta is-quiet">
                {freeInstead.every((region) => selected.includes(region)) ? 'Test only' : 'Test from'}{' '}
                {joinNames(freeInstead.map((region) => labelOf(region).replace(/^United/, 'the United')))}, free
              </button>
            </div>
          )}
          {welcome && (
            <p role="status" className="trial-note">
              {!welcomeReady && welcomeSlow
                ? "Thanks! Your payment is still being confirmed. Refresh this page in a minute; if nothing changes, email support@testglobally.com."
                : !welcomeReady
                ? 'Thanks! Confirming your payment…'
                : welcome === 'pass'
                  ? 'Your 48-hour pass is on: every country, video and live browsing.'
                  : "You're on Pro: every country, video and live browsing."}{' '}
              {welcomeReady && !welcomeSlow && (testedUrl ? 'Your test is running below.' : 'Pick any countries and test.')}
              {welcome === 'pass' && welcomeReady && signedIn === false && <PassLinkNote />}
            </p>
          )}
          {/* Kept during a test, so nothing below it moves as one ends. */}
          {plan === 'free' && linkedPro.length === 0 && (!needsPass || justTested) && (
            <p className="plan-line">
              {freeTry ? 'The US is free, and so is one more country of your choice.' : 'The US is free.'}{' '}
              Every country, scroll videos and the live browser:{' '}
              <a href="/pricing?buy=pass">
                <strong>$1.99 for 48 hours</strong>
              </a>
              , paid once, no subscription.
            </p>
          )}
          {selected.length === 0 && (
            <p id={countryErrorId} role="alert" className="self-start text-left text-sm font-medium text-rose-700">
              Pick at least one country.
            </p>
          )}

          {checking && (
            <p role="status" className="text-sm font-medium text-slate-700">
              Checking you're human before starting the test…
            </p>
          )}
          <div ref={checkAreaRef} className="flex justify-center empty:hidden" />
          {checkError && (
            <p role="alert" className="text-sm font-medium text-rose-700">
              {checkError}
            </p>
          )}

          <button ref={tourButtonRef} type="button" onClick={() => setTouring(true)} className="tour-link">
            <TourIcon />
            New here? Take a quick tour
          </button>
        </form>
      </div>

      {touring && (
        <Tour
          onClose={() => {
            setTouring(false);
            requestAnimationFrame(() => tourButtonRef.current?.focus());
          }}
          onTry={() => {
            setUrl('example.com');
            setUrlError('');
            setTouring(false);
            requestAnimationFrame(() => sendRef.current?.focus());
          }}
        />
      )}

      {resultRegions.length > 0 && (
        <section ref={resultsRef} aria-labelledby="results-heading" className="relative mx-auto mt-10 w-full max-w-6xl scroll-mt-6">
          <div className="mb-4 flex flex-col gap-1">
            <h2 id="results-heading" className="min-w-0 text-lg font-semibold text-slate-900">
              Results for <span className="break-all">{testedUrl}</span>
            </h2>
            <p role="status" className="text-balance text-sm font-medium text-slate-700">
              {summary}
            </p>
          </div>
          {/* Each test waits for a browser to start, so it takes longer than the time it reports. */}
          <p className="-mt-2 mb-4 text-xs text-slate-600">
            Times are how long the page took to load in each country. The test takes longer because a browser has to
            start there first. Select a screenshot to enlarge it.
          </p>
          {allFinished && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => startTest(testedUrl, resultRegions.map((region) => region.value), testedVideo)}
                className="retry-button"
              >
                Run again
              </button>
              <button type="button" onClick={copyTestLink} className="retry-button">
                {copied ? 'Link copied' : 'Copy test link'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setUrl('');
                  setUrlError('');
                  inputRef.current?.focus();
                }}
                className="retry-button"
              >
                Test another site
              </button>
            </div>
          )}
          <div className="results-grid">
            {resultRegions.map((region) => (
              <ResultCard
                key={region.value}
                region={region}
                result={results[region.value]}
                site={testedUrl}
                loadedFrom={resultRegions.filter((other) => {
                  const result = results[other.value];
                  return result.state === 'ok' && !result.blocked && !result.stillLoading;
                })}
                onRetry={() => retryRegion(region.value)}
                onTestAnyway={() => retryRegion(region.value, true)}
                onFixAddress={() => {
                  setUrl(testedUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''));
                  inputRef.current?.focus({ preventScroll: true });
                  inputRef.current?.scrollIntoView({ behavior: REDUCE_MOTION ? 'auto' : 'smooth', block: 'center' });
                }}
                onTestSite={testOtherSite}
                onZoom={(shot, view) => zoom(resultShots, shot, view, testedUrl)}
              />
            ))}
            {lockedCards.map((region) => (
              <LockedCard key={region.value} region={region} site={hostName(testedUrl)} onUnlock={() => tryMoreCountries([region.value])} />
            ))}
          </div>
          {offerRest && (
            <div role="note" className="after-trial">
              <p>
                <strong>You've seen {hostName(testedUrl)} from {joinNames(seenPro.map((region) => region.label))}.</strong> Compare it
                with the {lockedCount} countries still locked: language, prices, cookie banner and load time. $1.99 for 48 hours, paid
                once, full refund within 7 days.
              </p>
              <button type="button" onClick={() => tryMoreCountries(nextLocked)} className="picker-upsell-cta">
                See the other {lockedCount} countries, $1.99
              </button>
            </div>
          )}
          {home && homeOffer && (
            <div role="note" className="after-trial">
              <p>
                <strong>Try it from {inSentence(homeOffer)}.</strong>{' '}
                {home.from === 'address'
                  ? `${hostName(testedUrl)} looks like a site for ${inSentence(homeOffer)}, so it may open there.`
                  : 'If the site only allows some countries, yours is the likeliest to work.'}{' '}
                {plan === 'free' &&
                  isProCountry(homeOffer.value) &&
                  (homeFree
                    ? "If it's blocked there too, you keep your free test."
                    : 'You get every country for 48 hours, paid once, with a full refund within 7 days.')}
              </p>
              <button
                type="button"
                className="picker-upsell-cta"
                onClick={() => {
                  if (isSubmitting) return;
                  countEvent('home_country_click');
                  if (!homeFree) {
                    tryMoreCountries([homeOffer.value]);
                    return;
                  }
                  setSelected([homeOffer.value]);
                  void startTest(testedUrl, [homeOffer.value], false);
                }}
              >
                See it from {inSentence(homeOffer)}
                {plan === 'free' ? (homeFree ? ', free' : ', $1.99') : ''}
              </button>
            </div>
          )}
          {offerMoreCountries && (
            <NextCountries
              site={hostName(testedUrl)}
              countries={NEXT_COUNTRIES.map(labelOf)}
              onTry={() => tryMoreCountries(NEXT_COUNTRIES)}
              freeCountry={freeTry ? labelOf(NEXT_COUNTRIES[0]) : undefined}
              onTryFree={() => {
                if (isSubmitting) return;
                setSelected([NEXT_COUNTRIES[0]]);
                void startTest(testedUrl, [NEXT_COUNTRIES[0]], false);
              }}
            />
          )}
        </section>
      )}

      {resultRegions.length === 0 && (
        <section aria-labelledby="example-heading" className="relative mx-auto mt-14 w-full max-w-4xl">
          <div className="mb-5 flex flex-col items-center gap-2 text-center">
            <h2 id="example-heading" className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Here’s{' '}
              <span className="site-select-wrap">
                <span className="site-select-sizer" aria-hidden>
                  {shown.name}
                </span>
                <select
                  value={exampleIndex}
                  onChange={(event) => setExampleIndex(Number(event.target.value))}
                  aria-label="Example website"
                  className="site-select"
                >
                  {EXAMPLES.map((item, index) => (
                    <option key={item.url} value={index}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </span>{' '}
              from around the world
            </h2>
            <p className="text-sm text-slate-700">
              Real results for {shown.url} from {shown.date}. Compare the language, the news and the cookie
              banner in each country. Select the page to see it larger.
            </p>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                if (isSubmitting) {
                  return;
                }
                const regions = exampleRuns;
                setUrl(shown.url);
                setUrlError('');
                setSelected(regions);
                startTest(`https://${shown.url}/`, regions, recordVideo && plan === 'pro');
              }}
              className="retry-button"
            >
              {exampleLocked.length > 0 ? `Run this test from ${exampleFree}` : 'Run this test'}
            </button>
            {exampleLocked.length > 0 && (
              <p className="text-xs text-slate-600">
                To see {exampleLocked} for your own site: <a href="/pricing?buy=pass">all countries for 48 hours at $1.99</a>.
              </p>
            )}
          </div>
          <ExampleShowcase key={shown.url} example={shown} hold={zoomed !== null} onZoom={(shot, view) => zoom(shown.shots, shot, view, shown.url)} />
        </section>
      )}

      {liveTest && (
        <LiveDialog
          key={liveTest.key}
          region={liveTest.region}
          site={liveTest.site}
          screenshot={liveShot(results[liveTest.region.value])}
          pro
          onClose={() => setLiveTest(null)}
        />
      )}
      {zoomed && (
        <ScreenshotDialog
          shots={zoomed.shots}
          start={zoomed.index}
          startView={zoomed.view}
          site={zoomed.site}
          onClose={() => setZoomed(null)}
        />
      )}
    </main>
  );
}

// A test reports nothing until it's done, so the steps a running card lists
// are ones every test goes through, in order, timed from real runs: about
// 20 seconds to start a browser in the country, then the page itself.
const SLOW_MS = 60_000;

function runSteps(where: string, place: string, host: string): { at: number; text: string }[] {
  return [
    { at: 0, text: `Starting a fresh Chrome browser ${where}` },
    { at: 7_000, text: `Connecting from a ${place} network` },
    { at: 16_000, text: `Opening ${host}` },
    { at: 24_000, text: `Waiting for ${host} to finish loading` },
    { at: SLOW_MS, text: 'Still loading. Some pages are slow from far away' },
  ];
}

// How many finished steps stay on screen above the current one.
const SHOWN_DONE_STEPS = 2;

function RunningMeter({ region, startedAt, site }: { region: Region; startedAt: number; site: string }) {
  const elapsed = useElapsed(startedAt);
  const percent = Math.round(estimateProgress(elapsed) * 100);

  const where = region.value === '' ? 'on your computer' : `in ${region.city ?? region.label}`;
  const place = region.value === '' ? 'local' : region.label;
  const steps = runSteps(where, place, hostName(site));
  const current = steps.filter((step) => elapsed >= step.at).length - 1;
  const shown = steps.slice(Math.max(0, current - SHOWN_DONE_STEPS), current + 1);

  return (
    <div className="flex size-full flex-col justify-center gap-3 px-5 py-3">
      <ol className="run-steps" aria-live="polite">
        {shown.map((step) => {
          const done = step !== steps[current];
          return (
            <li key={step.text} className={`run-step ${done ? 'is-done' : 'is-current'}`}>
              {done ? <StepCheckIcon /> : <Sparkle className="run-step-spark" />}
              <span className="min-w-0">
                {step.text}
                {!done && <span className="run-dots" aria-hidden />}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-label={`Test progress in ${region.label}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="meter meter-wide"
        >
          <div className="meter-fill" style={{ width: `${percent}%` }} />
        </div>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-700">{Math.floor(elapsed / 1000)}s</span>
      </div>
      <p className="text-xs text-slate-600">Usually takes 30–60s. You can switch tabs; the title shows when it’s done.</p>
    </div>
  );
}

function StepCheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="run-step-icon" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function Sparkle({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor">
      <path d="M12 0Q13 11 24 12Q13 13 12 24Q11 13 0 12Q11 11 12 0Z" />
    </svg>
  );
}

// What the start button says. Free visitors see "free" at the moment they
// act; Pro members don't need telling.
function startLabelFor(selected: string[], plan: ReturnType<typeof usePlan>, freeTry: boolean): string {
  const count = selected.length;
  if (count === 0) return 'Test';
  const label = `Test ${count} ${count === 1 ? 'country' : 'countries'}`;
  if (plan === 'pro') return label;
  return selected.some(isProCountry) && !freeTryCovers(selected, freeTry) ? `${label} · $1.99` : `${label} free`;
}

function ResultCard({
  region,
  result,
  site,
  loadedFrom,
  onRetry,
  onTestAnyway,
  onFixAddress,
  onTestSite,
  onZoom,
}: {
  region: Region;
  result: RegionResult;
  // The address tested, for the name of a saved screenshot.
  site: string;
  // The countries in this test the site did load from.
  loadedFrom: Region[];
  // Whether this country took a free Pro-country try, which a blocked test
  // gives back.
  onRetry: () => void;
  // Runs a test again that the site just blocked twice.
  onTestAnyway: () => void;
  // Goes back to the address box, to correct it.
  onFixAddress: () => void;
  // Tests another address in the same countries.
  onTestSite: (site: string) => void;
  onZoom: (shot: Shot, view: View) => void;
}) {
  const wrongAddress = result.state === 'error' && result.error === WRONG_ADDRESS_MESSAGE;
  const notPublic = result.state === 'error' ? nonPublicSite(site) : undefined;
  const { screenshot, bannerScreenshot, video } = result.state === 'ok' ? result : {};
  // A page still loading has no load time to show.
  const responseTimeMs = result.state === 'ok' && !result.stillLoading ? result.responseTimeMs : undefined;
  const blocked = result.state === 'ok' && Boolean(result.blocked);
  const refused = result.state === 'ok' && Boolean(result.refused);
  const stillLoading = result.state === 'ok' && !blocked && Boolean(result.stillLoading);
  // A result with a cookie banner or a video has tabs to swap between them
  // and the screenshot. The screenshot of the page shows first; the banner
  // or video once its tab is picked.
  const [view, setView] = useState<View>('screenshot');
  const playing = Boolean(video && view === 'video');
  const shot: Shot | undefined = screenshot ? { region, screenshot, bannerScreenshot, responseTimeMs, video } : undefined;

  return (
    <article className="glass-card overflow-hidden rounded-2xl">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2">
        <span aria-hidden>{region.flag}</span>
        <h3 className="min-w-0 flex-1 basis-20 truncate text-sm font-semibold text-slate-900">{region.label}</h3>
        {shot && <ViewToggle shot={shot} view={view} onChange={setView} />}
        {result.state === 'running' && <span className="status bg-amber-100 text-amber-900">Running</span>}
        {screenshot && (
          <button
            type="button"
            onClick={() => downloadScreenshot({ region, screenshot, bannerScreenshot, responseTimeMs, video }, site, view)}
            aria-label={`Download screenshot from ${region.label}`}
            title="Download screenshot"
            className="icon-button"
          >
            <DownloadIcon />
          </button>
        )}
        {blocked && <span className="status bg-amber-100 text-amber-900">{refused ? 'Refused' : 'Blocked'}</span>}
        {stillLoading && <span className="status bg-amber-100 text-amber-900">Over 25s</span>}
        {result.state === 'ok' && !blocked && !stillLoading && (
          <span className="status bg-emerald-100 text-emerald-900">
            {result.responseTimeMs !== undefined ? formatTime(result.responseTimeMs) : 'Loaded'}
          </span>
        )}
        {result.state === 'error' && isDailyLimitMessage(result.error) && (
          <span className="status bg-amber-100 text-amber-900">Limit reached</span>
        )}
        {result.state === 'error' && !isDailyLimitMessage(result.error) && (
          <span className="status bg-rose-100 text-rose-900">Failed</span>
        )}
      </header>
      <div className="result-body bg-white/50">
        {result.state === 'running' && <RunningMeter region={region} startedAt={result.startedAt} site={site} />}
        {refused && (
          <div className="fade-in flex size-full flex-col items-center justify-center gap-2 px-4 py-3 text-center">
            <p className="text-sm font-semibold text-slate-900">
              This site refused our visit from {inSentence(region)} (error 451).
            </p>
            <p className="text-xs text-slate-700">
              The site or its host may be blocking visitors from there.
              {loadedFrom.length > 0 && ` It loaded fine from ${listCountries(loadedFrom)}.`}
            </p>
          </div>
        )}
        {result.state === 'ok' &&
          !refused &&
          (screenshot ? (
            <button
              type="button"
              onClick={() => onZoom({ region, screenshot, bannerScreenshot, responseTimeMs, video }, view)}
              aria-label={playing ? `Watch the scroll video from ${region.label}` : `Enlarge screenshot from ${region.label}`}
              className="screenshot-button relative block size-full"
            >
              {/* The video plays in the card, muted and on a loop, unless the
                  visitor prefers less motion. It is only rendered once its tab
                  is picked, so nothing downloads until then. */}
              {playing && !REDUCE_MOTION ? (
                <video
                  ref={playMuted}
                  src={video}
                  poster={screenshot}
                  loop
                  playsInline
                  className="fade-in block size-full object-cover object-top"
                />
              ) : (
                <img
                  key={view}
                  src={view === 'banner' && bannerScreenshot ? bannerScreenshot : screenshot}
                  alt=""
                  className="fade-in block size-full object-cover object-top"
                />
              )}
            </button>
          ) : (
            <div className="flex size-full items-center justify-center px-4 text-center text-xs text-slate-600">
              No screenshot returned
            </div>
          ))}
        {result.state === 'error' && isDailyLimitMessage(result.error) && <DailyLimitOffer />}
        {result.state === 'error' && !isDailyLimitMessage(result.error) && (
          <div className="fade-in flex size-full flex-col items-center justify-center gap-2 px-4 py-3 text-center">
            <p className="text-xs font-medium text-rose-800">{result.error}</p>
            {/* A staging or internal copy: say why, and offer the public site instead of a retry that fails again. */}
            {notPublic && (
              <p className="text-xs text-slate-700">
                {hostName(site)} looks like a staging or internal site. Those usually open only inside their own
                network, so a browser in another country can't reach them.
              </p>
            )}
            {/* A country or extra that needs the pass: offer it instead of a retry that would fail again. */}
            {result.error.includes('part of Pro') || result.error.includes('day pass') || isPassNeededMessage(result.error) ? (
              <div className="flex flex-wrap justify-center gap-2">
                <PassCta label="Unlock it now, $1.99" />
              </div>
            ) : notPublic?.publicSite ? (
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => onTestSite(notPublic.publicSite!)} className="picker-upsell-cta">
                  Test {notPublic.publicSite} instead
                </button>
                <button type="button" onClick={onRetry} className="retry-button">
                  Retry
                </button>
              </div>
            ) : (
              // An address that doesn't exist fails the same way every time.
              <button type="button" onClick={wrongAddress ? onFixAddress : onRetry} className="retry-button">
                {wrongAddress ? 'Fix the address' : 'Retry'}
              </button>
            )}
          </div>
        )}
      </div>
      {result.state === 'ok' && !blocked && <LiveButton region={region} site={site} screenshot={screenshot} />}
      {bannerScreenshot && !blocked && (
        <p className="cookie-note">
          <CookieIcon />
          <span>
            Visitors in {region.label} see a cookie banner first.{' '}
            {view === 'banner' ? (
              <button type="button" onClick={() => setView('screenshot')} className="cookie-note-link">
                Show the page behind it
              </button>
            ) : (
              <button type="button" onClick={() => setView('banner')} className="cookie-note-link">
                See the banner
              </button>
            )}
          </span>
        </p>
      )}
      {stillLoading && (
        <p className="blocked-note">
          Still loading after 25 s. This is what visitors in {region.label} saw then: something on the page, often a
          script or tracker, is slow to reach them.
        </p>
      )}
      {blocked && !refused && (
        <p className="blocked-note">
          {result.blockReason === 'country' ? (
            <>
              {hostName(site)} doesn't allow visitors from {inSentence(region)}. That's the site's own rule, and real
              visitors there get this page too.
              {loadedFrom.length > 0 && ` It loaded from ${listCountries(loadedFrom)}.`}
            </>
          ) : result.blockReason === 'bot' ? (
            <>
              {hostName(site)} checks for automated browsers, which is how we test, so it turned ours away. This isn't
              a fault with the site: real visitors in {inSentence(region)} most likely see it fine.
            </>
          ) : (
            <>
              {hostName(site)} blocked our visit and didn't say why. It may not allow visitors from {inSentence(region)},
              or it may block automated browsers, which is how we test.
              {loadedFrom.length > 0 && ` It loaded from ${listCountries(loadedFrom)}, so the country may be the reason.`}
            </>
          )}
        </p>
      )}
      {blocked && result.repeat && (
        <p className="blocked-note">
          This is the last answer: the site blocked this same test twice in the past hour, so we didn't run it again.{' '}
          <button type="button" onClick={onTestAnyway} className="cookie-note-link">
            Test anyway
          </button>
        </p>
      )}
    </article>
  );
}

// In place of a result once the day's free tests are used: when they come
// back, and the way to keep testing now. A signed-out visitor can also sign
// up, which gives tests from other countries this month.
// The Pro countries offered after a free US test: big markets whose
// sites often change language, prices and banners, and the country pages
// search visitors pick most.
const NEXT_COUNTRIES = ['germany', 'india', 'japan'];

// A pass bought without an account lives in this browser. Its link opens it
// in another one, so the pass isn't lost to a switch of device.
function PassLinkNote() {
  const [copied, setCopied] = useState(false);
  const link = passLink();
  if (!link) return null;
  return (
    <span className="mt-1 block">
      It's saved in this browser. To use it on another device, open your pass link there:{' '}
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(link).then(() => setCopied(true));
        }}
        className="text-button rounded-full px-2 py-0.5 text-sm font-semibold"
      >
        {copied ? 'Pass link copied' : 'Copy pass link'}
      </button>
    </span>
  );
}

// LockedCard stands beside the results once the free try is used: a country
// they haven't seen. It shows only the flag and a lock, never a made-up page.
function LockedCard({ region, site, onUnlock }: { region: Region; site: string; onUnlock: () => void }) {
  return (
    <article className="glass-card locked-card flex flex-col overflow-hidden rounded-2xl">
      <header className="flex items-center gap-x-2 px-3 py-2">
        <span aria-hidden>{region.flag}</span>
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{region.label}</h3>
        <span className="status bg-slate-100 text-slate-700">Locked</span>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pb-6 pt-3 text-center">
        <p className="text-sm font-medium text-slate-800">
          What do visitors in {region.label} see on {site}?
        </p>
        <button type="button" onClick={onUnlock} className="picker-upsell-cta">
          Unlock every country, $1.99
        </button>
      </div>
    </article>
  );
}

// NextCountries follows a test from the free countries only: the visitor has
// seen their site where it's free, so offer the countries where it may differ.
function NextCountries({
  site,
  countries,
  onTry,
  freeCountry,
  onTryFree,
}: {
  site: string;
  countries: string[];
  onTry: () => void;
  // Offered while the visitor still has their free test from another country.
  freeCountry?: string;
  onTryFree: () => void;
}) {
  const names = joinNames(countries);
  return (
    <div role="note" className="after-trial">
      <p>
        Visitors in <strong>{names}</strong> may see {site} in another language, with other prices or a different
        cookie banner. See it from every country for 48 hours, with scroll videos and the live browser: $1.99, paid once, no subscription.
      </p>
      <div className="flex flex-wrap gap-2">
        {freeCountry && (
          <button type="button" onClick={onTryFree} className="picker-upsell-cta">
            See it from {freeCountry}, free
          </button>
        )}
        <button type="button" onClick={onTry} className={freeCountry ? 'text-button rounded-full px-3 py-1 text-sm font-semibold' : 'picker-upsell-cta'}>
          See it from {names}, $1.99
        </button>
      </div>
    </div>
  );
}

function DailyLimitOffer() {
  return (
    <div className="fade-in flex size-full flex-col items-center justify-center gap-2 px-4 py-3 text-center">
      <p className="text-sm font-semibold text-slate-900">You've used today's free tests</p>
      <p className="text-xs text-slate-600">
        They come back tomorrow. Keep testing now: every country, scroll videos and the live browser for 48 hours, $1.99, paid once.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <PassCta label="Keep testing, $1.99" />
      </div>
    </div>
  );
}

// The tabs of a result that has more than its screenshot: Page and Banner
// when the page first showed a cookie banner, Screenshot and Video when it
// has a scroll video, or all three. Nothing when there is only the screenshot.
function ViewToggle({
  shot,
  view,
  onChange,
  className = '',
}: {
  shot: Shot;
  view: View;
  onChange: (view: View) => void;
  className?: string;
}) {
  if (!shot.bannerScreenshot && !shot.video) {
    return null;
  }
  return (
    <div className={`view-toggle ${className}`} role="group" aria-label={`View for ${shot.region.label}`}>
      <button type="button" aria-pressed={view === 'screenshot'} onClick={() => onChange('screenshot')}>
        <ImageIcon />
        {shot.bannerScreenshot ? 'Page' : 'Screenshot'}
      </button>
      {shot.bannerScreenshot && (
        <button type="button" aria-pressed={view === 'banner'} onClick={() => onChange('banner')}>
          <CookieIcon />
          Banner
        </button>
      )}
      {shot.video && (
        <button type="button" aria-pressed={view === 'video'} onClick={() => onChange('video')}>
          <PlayIcon />
          Video
        </button>
      )}
    </div>
  );
}

function CookieIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <path d="M13.9 8.6A6 6 0 1 1 7.4 2.1a2 2 0 0 0 2.4 2.4 2 2 0 0 0 2.4 2.4 2 2 0 0 0 1.7 1.7Z" />
      <circle cx="5.5" cy="7" r=".9" fill="currentColor" stroke="none" />
      <circle cx="8" cy="10.5" r=".9" fill="currentColor" stroke="none" />
      <circle cx="10.8" cy="9.6" r=".7" fill="currentColor" stroke="none" />
    </svg>
  );
}

const REDUCE_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Starts a video muted. The autoPlay attribute doesn't reliably start a
// React-rendered video, so videos start themselves here.
function playMuted(element: HTMLVideoElement | null) {
  if (element) {
    element.muted = true;
    element.play().catch(() => {});
  }
}

// Marks a Pro feature in the test box; read out as "Pro".
function LockIcon() {
  return (
    <span className="pro-lock" title="Comes with the 48-hour pass, $1.99">
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      <span className="sr-only">48-hour pass, $1.99</span>
    </span>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
      <path d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5Z" />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="3" width="12" height="10" rx="1.5" />
      <path d="m2.5 11.5 3.5-3.5 2.5 2.5 2-2 3 3" />
      <circle cx="10.5" cy="6" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 2.5v7.5M4.8 7 8 10.2 11.2 7M3 13h10" />
    </svg>
  );
}

function ChevronIcon({ flip }: { flip?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={`size-4 ${flip ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m10 3-5 5 5 5" />
    </svg>
  );
}

// The enlarged view of one shot. With several, the arrows (or the arrow keys)
// flip between countries in place, which is the easiest way to spot what
// differs between them.
function ScreenshotDialog({
  shots,
  start,
  startView,
  site,
  onClose,
}: {
  shots: Shot[];
  start: number;
  startView: View;
  site: string;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const { region, screenshot, bannerScreenshot, video } = shots[index];
  const { responseTimeMs } = shots[index];
  const dialogRef = useRef<HTMLDialogElement>(null);
  // The view opens on the tab its card was showing. A country without that
  // tab shows its screenshot.
  const [chosenView, setView] = useState<View>(startView);
  const view: View =
    (chosenView === 'video' && !video) || (chosenView === 'banner' && !bannerScreenshot) ? 'screenshot' : chosenView;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  function step(by: number) {
    setIndex((current) => (current + by + shots.length) % shots.length);
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      // A click that lands on the dialog itself is on the backdrop.
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          dialogRef.current.close();
        }
      }}
      // The video's own controls use the arrow keys to seek.
      onKeyDown={(event) => {
        if (shots.length > 1 && !(event.target instanceof HTMLVideoElement)) {
          if (event.key === 'ArrowLeft') {
            step(-1);
          } else if (event.key === 'ArrowRight') {
            step(1);
          }
        }
      }}
      aria-label={`Screenshot from ${region.label}`}
      className="screenshot-dialog"
    >
      <div className="flex max-h-[inherit] flex-col">
        <header className="flex items-center gap-3 px-4 py-3">
          <span aria-hidden>{region.flag}</span>
          <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-slate-900">{region.label}</h2>
          {responseTimeMs !== undefined && (
            <span className="status bg-emerald-100 text-emerald-900">{formatTime(responseTimeMs)}</span>
          )}
          {shots.length > 1 && (
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => step(-1)} aria-label="Previous country" className="icon-button">
                <ChevronIcon />
              </button>
              <span className="text-xs tabular-nums text-slate-600">
                {index + 1} of {shots.length}
              </span>
              <button type="button" onClick={() => step(1)} aria-label="Next country" className="icon-button">
                <ChevronIcon flip />
              </button>
            </div>
          )}
          <button type="button" onClick={() => downloadScreenshot(shots[index], site, view)} className="retry-button">
            Download
          </button>
          <button type="button" onClick={() => dialogRef.current?.close()} className="retry-button">
            Close
          </button>
        </header>
        <ViewToggle shot={shots[index]} view={view} onChange={setView} className="mx-4 mb-3" />
        <div className="min-h-0 overflow-auto">
          {video && view === 'video' ? (
            // Only rendered once the video view is open, so nothing downloads
            // until someone asks to watch.
            <video
              ref={playMuted}
              src={video}
              poster={screenshot}
              controls
              playsInline
              aria-label={`Video of the page scrolling, from ${region.label}`}
              className="block w-full"
            />
          ) : (
            <img
              src={view === 'banner' && bannerScreenshot ? bannerScreenshot : screenshot}
              alt={view === 'banner' ? `Screenshot with the cookie banner, from ${region.label}` : `Screenshot from ${region.label}`}
              className="block w-full"
            />
          )}
        </div>
      </div>
    </dialog>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AccountProvider>
      <App />
    </AccountProvider>
  </React.StrictMode>,
);
