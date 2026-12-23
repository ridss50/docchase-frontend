/**
 * Timezone helpers. Times are always formatted with an explicit IANA zone (the firm's or a schedule's),
 * never the browser's, and never with a fixed offset, so daylight saving is handled by Intl.
 */

/** Names that mean the same zone. Browsers list only one of each pair, which differs between engines. */
const ALIASES: Record<string, string> = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Kolkata': 'Asia/Calcutta' };

/**
 * Every zone the browser knows, plus the saved value and its alias. Without this a firm saved as
 * "Asia/Kolkata" shows a different zone in a browser that lists only "Asia/Calcutta", and saving the
 * form would quietly change it.
 */
export const timezoneOptions = (...keep: (string | null | undefined)[]): string[] => {
  const known = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  const extra = keep.flatMap((z) => (z ? [z, ALIASES[z]].filter((x): x is string => !!x) : []));
  return ['UTC', ...[...new Set([...known, ...extra])].filter((z) => z !== 'UTC').sort()];
};

/** "India Standard Time" for Asia/Kolkata or Asia/Calcutta; the zone id itself when Intl has no name. */
export const timezoneName = (tz: string, at = new Date()): string => {
  try { return new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'long' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? tz; } catch { return tz; }
};
/** "India Standard Time (Asia/Kolkata)". */
export const timezoneLabel = (tz: string): string => { const name = timezoneName(tz); return name === tz ? tz : `${name} (${tz})`; };

/** A local hour as "09:00". */
export const hourLabel = (hour: number): string => `${String(hour).padStart(2, '0')}:00`;
/** Quiet hours as text; they may wrap past midnight (20 → 7). */
export const quietHoursLabel = (start: number | null, end: number | null): string => (start === null || end === null ? 'None' : `${hourLabel(start)} to ${hourLabel(end)}${end < start ? ' (overnight)' : ''}`);

/** A moment in time on the wall clock of `tz`, e.g. "4 Jan 2027, 09:00". */
export const formatInZone = (iso: string | null | undefined, tz: string): string => {
  if (!iso) return '—';
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso)); } catch { return iso; }
};
