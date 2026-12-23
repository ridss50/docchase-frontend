'use client';
import { AlertTriangle, Building2, CircleCheck, CircleSlash, ServerCog } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Panel } from '@/components/common/page';
import { ErrorState } from '@/components/common/states';
import { Tag } from '@/components/common/status';
import { Skeleton } from '@/components/ui/skeleton';
import { useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { dateTime, formatDate, plural } from '@/lib/format';
import { hourLabel, quietHoursLabel, timezoneLabel } from '@/lib/timezone';
import { cn } from '@/lib/utils';
import { statusPath, type AutomationStatus } from './automation-api';

/** The scheduler runs about hourly; a gap of two hours means it has stopped (contract §1). */
export const STALE_AFTER_MS = 2 * 60 * 60 * 1000;
/** Status changes at most once per scheduler run, so it is read on page load and on focus, never polled (contract §8). */
export const useAutomationStatus = () => useApi<AutomationStatus>(statusPath);
/** Status is extra information on most pages: an answer of an unexpected shape hides it instead of breaking the page. */
export const isStatus = (d: unknown): d is AutomationStatus => !!d && typeof d === 'object' && typeof (d as AutomationStatus).server === 'object' && typeof (d as AutomationStatus).organization === 'object' && typeof (d as AutomationStatus).attention === 'object';

export type AutomationState = 'active' | 'stale' | 'org_off' | 'server_off' | 'no_scheduler';
/** One state for headlines. The organization switch and the server are still shown separately everywhere. */
export const automationState = (s: AutomationStatus, now = Date.now()): AutomationState => {
  if (!s.server.enabled) return 'server_off';
  if (!s.server.schedulerConfigured) return 'no_scheduler';
  if (!s.organization.enabled) return 'org_off';
  if (!s.server.lastRun || now - new Date(s.server.lastRun.startedAt).getTime() > STALE_AFTER_MS) return 'stale';
  return 'active';
};
const HEADLINE: Record<AutomationState, { text: string; tone: 'success' | 'warning' | 'neutral' | 'danger' }> = {
  active: { text: 'Active', tone: 'success' }, stale: { text: 'Delayed', tone: 'warning' }, org_off: { text: 'Off for your firm', tone: 'neutral' },
  server_off: { text: 'Not running on the server', tone: 'neutral' }, no_scheduler: { text: 'Not running on the server', tone: 'neutral' },
};
export const notice = (state: AutomationState): string => ({
  active: 'Automation is on. Automatic reminders and recurring requests go out at the first scheduler run after their planned time, which runs about once an hour.',
  stale: 'The scheduler has not run in the last two hours, so automatic reminders and recurring requests may be late.',
  org_off: 'Automation is off for your firm, so automatic reminders and recurring requests are not sent. Manual reminders still work.',
  server_off: 'Automatic reminders and recurring requests are not running on the DocChase server right now. Manual reminders still work.',
  no_scheduler: 'Automatic reminders and recurring requests are not running on the DocChase server right now. Manual reminders still work.',
})[state];

export const AutomationBadge = ({ state }: { state: AutomationState }) => <Tag tone={HEADLINE[state].tone}>{HEADLINE[state].text}</Tag>;

/** One sentence about whether automatic sending is happening, for forms and pages that plan reminders. */
export function AutomationNotice({ className }: { className?: string }) {
  const query = useAutomationStatus(); if (!isStatus(query.data)) return null;
  const state = automationState(query.data);
  return <span className={cn('block text-xs text-muted-foreground', state !== 'active' && 'text-warning', className)} role={state === 'active' ? undefined : 'status'}>{notice(state)}</span>;
}

const Indicator = ({ icon: Icon, label, on, children }: { icon: typeof Building2; label: string; on: boolean; children: ReactNode }) => (
  <div className="flex items-start gap-2.5 rounded-md border px-3 py-2.5">
    <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
    <div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="flex items-center gap-1.5 font-medium">{on ? <CircleCheck className="size-4 text-success" aria-hidden /> : <CircleSlash className="size-4 text-muted-foreground" aria-hidden />}{children}</p></div>
  </div>
);

/** Full status: both switches, the last scheduler run, what is next and what needs attention. */
export function AutomationStatusPanel({ action }: { action?: ReactNode }) {
  const query = useAutomationStatus(); const { can } = useSession(); const history = can('reminders.manage', 'automation.manage');
  if (query.error && !query.data) return <Panel title="Automation status"><ErrorState error={query.error} retry={() => void query.refetch()} /></Panel>;
  const s = isStatus(query.data) ? query.data : undefined;
  if (!s) return <Panel title="Automation status"><div className="space-y-3" aria-label="Loading" role="status"><Skeleton className="h-14" /><Skeleton className="h-20" /></div></Panel>;
  const state = automationState(s); const o = s.organization; const run = s.server.lastRun;
  const attention: [number, string, string, string][] = [
    [s.attention.dueReminders, 'reminder is waiting to be processed', 'reminders are waiting to be processed', 'type=reminder&status=pending'],
    [s.attention.failedReminders, 'reminder failed in the last 30 days', 'reminders failed in the last 30 days', 'type=reminder&status=failed'],
    [s.attention.failedRecurringRuns, 'recurring request failed', 'recurring requests failed', 'type=recurring&status=failed'],
    [s.attention.missedRecurringRuns, 'recurring request was missed in the last 30 days', 'recurring requests were missed in the last 30 days', 'type=recurring&status=missed'],
  ];
  const open = attention.filter(([n]) => n > 0);
  return (
    <Panel title={<span className="flex items-center gap-2">Automation status <AutomationBadge state={state} /></span>} action={action}>
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <Indicator icon={Building2} label="Your firm" on={o.enabled}>{o.enabled ? 'Turned on' : 'Turned off'}{!o.enabled && can('settings.manage') && <Link href="/settings/organization#automation" className="ml-1 text-sm font-normal text-link hover:underline">Turn on</Link>}</Indicator>
          <Indicator icon={ServerCog} label="DocChase server" on={s.server.enabled && s.server.schedulerConfigured}>{!s.server.enabled ? 'Not running' : !s.server.schedulerConfigured ? 'Scheduler not set up' : 'Running'}</Indicator>
        </div>
        {state !== 'active' && <p role="status" className="flex items-start gap-2 rounded-md bg-warning/10 px-3 py-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />{notice(state)}</p>}
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Last scheduler run</dt><dd>{run ? <>{dateTime(run.startedAt)}{run.status !== 'succeeded' && <span className="ml-1.5 text-muted-foreground">({run.status === 'partial' ? 'partly completed' : run.status})</span>}</> : 'Never'}</dd></div>
          <div><dt className="text-muted-foreground">{s.active ? 'Next reminder' : 'Next reminder planned for'}</dt><dd>{s.upcoming.nextReminderAt ? dateTime(s.upcoming.nextReminderAt) : 'None planned'}</dd></div>
          <div><dt className="text-muted-foreground">Next recurring request</dt><dd>{s.upcoming.nextRecurringRunOn ? formatDate(s.upcoming.nextRecurringRunOn) : 'None scheduled'}</dd></div>
          <div><dt className="text-muted-foreground">Sending hours</dt><dd>Planned for {hourLabel(o.reminderHour)}{o.excludeWeekends ? ', weekdays only' : ''}. Quiet hours: {quietHoursLabel(o.quietHoursStart, o.quietHoursEnd)}</dd></div>
        </dl>
        <p className="text-xs text-muted-foreground">Times are in {timezoneLabel(o.timezone)}. The scheduler runs about once an hour, so emails go out at the first run after their planned time, not at the exact minute.</p>
        {open.length > 0 && <ul className="space-y-1 text-sm">{open.map(([n, one, many, q]) => <li key={q} className="flex items-center gap-2"><AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden />{history ? <Link href={`/automation?${q}`} className="text-link hover:underline">{plural(n, one, many)}</Link> : plural(n, one, many)}</li>)}</ul>}
      </div>
    </Panel>
  );
}

/** A single line for the dashboard: the state, what is next and anything that needs attention. */
export function AutomationStrip() {
  const query = useAutomationStatus(); const { can } = useSession(); const s = query.data; if (!isStatus(s)) return null;
  const state = automationState(s); const problems = s.attention.failedReminders + s.attention.failedRecurringRuns + s.attention.missedRecurringRuns; const history = can('reminders.manage', 'automation.manage');
  return (
    <section aria-label="Automation" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border bg-card px-4 py-2.5 text-sm">
      <span className="flex items-center gap-2 font-medium">Automation <AutomationBadge state={state} /></span>
      {s.upcoming.nextReminderAt && <span className="text-muted-foreground">Next reminder {dateTime(s.upcoming.nextReminderAt)}</span>}
      {s.upcoming.nextRecurringRunOn && <span className="text-muted-foreground">Next recurring request {formatDate(s.upcoming.nextRecurringRunOn)}</span>}
      {problems > 0 && (history ? <Link href="/automation?status=failed,missed" className="font-medium text-destructive hover:underline">{plural(problems, 'item needs', 'items need')} attention</Link> : <span className="text-destructive">{plural(problems, 'item needs', 'items need')} attention</span>)}
      {history && <Link href="/automation" className="ml-auto text-xs font-medium text-link hover:underline">Automation history</Link>}
    </section>
  );
}
