import type { Frequency } from '@docchase/shared';
import { formatDate } from '@/lib/format';
import { hourLabel, timezoneName } from '@/lib/timezone';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EVERY: Record<Frequency, string> = { weekly: 'every week', monthly: 'every month', quarterly: 'every quarter', half_yearly: 'every six months', annually: 'every year' };
const UNIT: Record<Frequency, string> = { weekly: 'week', monthly: 'month', quarterly: 'quarter', half_yearly: 'half-year', annually: 'year' };
export const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

export interface SummaryInput { frequency?: Frequency | undefined; generationDay?: unknown; periodRule?: string | undefined; dueRule?: string | undefined; dueValue?: unknown; startDate?: string | null | undefined; endDate?: string | null | undefined; timezone?: string | undefined }

/**
 * The schedule in one paragraph, for checking before saving. Exact dates (month ends, February, leap years,
 * year changes) come from the backend preview, which this text points to rather than recalculating.
 */
export const scheduleSummary = (v: SummaryInput, sendHour: number): string => {
  const f = v.frequency ?? 'monthly'; const day = Number(v.generationDay); const due = Number(v.dueValue); const tz = v.timezone || 'UTC';
  if (!Number.isInteger(day) || day < 1 || (f === 'weekly' ? day > 7 : day > 31)) return f === 'weekly' ? 'Choose the weekday to send on.' : 'Choose a day of the month from 1 to 31.';
  const when = f === 'weekly' ? `every ${WEEKDAYS[day - 1]}` : `${EVERY[f]}, on the ${ordinal(day)}${day > 28 ? ' (the last day in shorter months)' : ''}`;
  const period = { previous: `the previous ${UNIT[f]}`, current: `the current ${UNIT[f]}`, next: `the next ${UNIT[f]}` }[v.periodRule ?? 'previous'] ?? `the previous ${UNIT[f]}`;
  const deadline = !Number.isInteger(due) ? 'Choose when documents are due.'
    : v.dueRule === 'days_after' ? (due === 0 ? 'Documents are due the day the request is sent.' : `Documents are due ${due} day${due === 1 ? '' : 's'} after the request is sent.`)
      : due < 1 || due > 31 ? 'Choose a due day from 1 to 31.' : `Documents are due on the ${ordinal(due)}${due > 28 ? ' (or the last day of a shorter month)' : ''}; the preview shows each exact date.`;
  const range = `${v.startDate ? `Starts ${formatDate(v.startDate)}` : 'Starts today'}${v.endDate ? `, ends ${formatDate(v.endDate)}` : ', with no end date'}.`;
  return `Creates a document request ${when} for ${period}'s documents. ${deadline} Sent at about ${hourLabel(sendHour)} ${timezoneName(tz)} (${tz}), at the first scheduler run after that hour. ${range}`;
};
