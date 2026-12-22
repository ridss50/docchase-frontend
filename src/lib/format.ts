import { formatDate as formatIso, formatPeriod, dateInTimezone, type DateFormat } from '@docchase/shared';
import { format, formatDistanceToNowStrict } from 'date-fns';

export { formatPeriod };
/** The organization's date format and timezone, set once the session or portal is loaded. */
let pattern: DateFormat = 'dd MMM yyyy';
let zone = 'UTC';
export const setDateFormat = (p: DateFormat, tz: string): void => { pattern = p; zone = tz; };
export const formatDate = (d: string | null | undefined): string => formatIso(d, pattern);
export const bytes = (n: number): string => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
export const ago = (d: string | null | undefined): string => (d ? `${formatDistanceToNowStrict(new Date(d))} ago` : '—');
export const dateTime = (d: string | null | undefined): string => (d ? `${dayOf(d)}, ${new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(new Date(d))}` : '—');
export const dayOf = (d: string | null | undefined): string => (d ? formatDate(dateInTimezone(new Date(d), zone)) : '—');
export const toIso = (d: Date): string => format(d, 'yyyy-MM-dd');
export const fromIso = (d: string): Date => new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
export const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const label = (s: string): string => { const t = s.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
export const initials = (name: string): string => name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
