// A blocked site's likely home: the country to try it from next. The address
// says it for most national sites; for a .com it's where the visitor is, which
// is usually where their own site is for.

// Country endings of the countries tests run in. Only the last part of the
// address is looked at, so "example.com.sg" and "example.sg" are the same.
const ENDINGS: Record<string, string> = {
  uk: 'uk', us: 'us', gov: 'us', mil: 'us', de: 'germany', au: 'australia', ie: 'ireland', in: 'india', br: 'brazil',
  ca: 'canada', fr: 'france', se: 'sweden', jp: 'japan', kr: 'southkorea', sg: 'singapore', hk: 'hongkong',
  id: 'indonesia', it: 'italy', my: 'malaysia', cl: 'chile', mx: 'mexico', nz: 'newzealand', za: 'southafrica',
  es: 'spain', ch: 'switzerland', tw: 'taiwan', th: 'thailand',
};

// Time zones that lie in one of those countries. The US is left out: it is
// where a free test already ran from.
const ZONES: Record<string, string> = {
  'Europe/London': 'uk', 'Europe/Belfast': 'uk', 'Europe/Berlin': 'germany', 'Europe/Dublin': 'ireland',
  'Asia/Kolkata': 'india', 'Asia/Calcutta': 'india', 'Europe/Paris': 'france', 'Europe/Stockholm': 'sweden',
  'Asia/Tokyo': 'japan', 'Asia/Seoul': 'southkorea', 'Asia/Singapore': 'singapore', 'Asia/Hong_Kong': 'hongkong',
  'Asia/Jakarta': 'indonesia', 'Asia/Makassar': 'indonesia', 'Europe/Rome': 'italy', 'Asia/Kuala_Lumpur': 'malaysia',
  'America/Santiago': 'chile', 'America/Mexico_City': 'mexico', 'America/Monterrey': 'mexico',
  'America/Tijuana': 'mexico', 'Pacific/Auckland': 'newzealand', 'Africa/Johannesburg': 'southafrica',
  'Europe/Madrid': 'spain', 'Europe/Zurich': 'switzerland', 'Asia/Taipei': 'taiwan', 'Asia/Bangkok': 'thailand',
  'America/Sao_Paulo': 'brazil', 'America/Bahia': 'brazil', 'America/Fortaleza': 'brazil', 'America/Recife': 'brazil',
  'America/Manaus': 'brazil', 'America/Toronto': 'canada', 'America/Montreal': 'canada', 'America/Vancouver': 'canada',
  'America/Edmonton': 'canada', 'America/Winnipeg': 'canada', 'America/Halifax': 'canada', 'America/Regina': 'canada',
};

export type HomeCountry = { value: string; from: 'address' | 'visitor' };

export function homeCountry(host: string, timeZone = visitorZone()): HomeCountry | undefined {
  const ending = host.toLowerCase().replace(/\.$/, '').split('.').pop() ?? '';
  if (ENDINGS[ending]) return { value: ENDINGS[ending], from: 'address' };
  // Another country's own ending (two letters): a visitor's country says
  // nothing about that site. Some two-letter endings are used worldwide.
  if (ending.length === 2 && !['io', 'co', 'ai', 'me', 'tv', 'eu'].includes(ending)) return undefined;
  const zone = timeZone.startsWith('Australia/') ? 'australia' : ZONES[timeZone];
  return zone ? { value: zone, from: 'visitor' } : undefined;
}

function visitorZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
}
