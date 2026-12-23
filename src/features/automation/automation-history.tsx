'use client';
import { formatPeriod } from '@docchase/shared';
import type { EmailLog, Page } from '@docchase/types';
import type { ColumnDef } from '@tanstack/react-table';
import { CalendarClock, CircleCheck, CircleDashed, CircleX, Clock, History, Loader, RotateCcw, Send, X, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Confirm } from '@/components/common/confirm';
import { Facts } from '@/components/common/page';
import { EmptyState, Loading } from '@/components/common/states';
import { Tag } from '@/components/common/status';
import { DatePicker } from '@/components/forms/date-picker';
import { NativeSelect } from '@/components/forms/field';
import { offsetLabel } from '@/components/forms/reminder-offsets';
import { MultiPicker, Picker } from '@/components/forms/picker';
import { DataTable, FilterBar, HIDE } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { RetryEmailDialog, useEmailPermissions } from '@/features/emails/email-actions';
import { EmailStatusBadge } from '@/features/emails/email-status';
import { useAction, useApi } from '@/hooks/use-api';
import { useClientOptions } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { dateTime, plural } from '@/lib/format';
import { toast } from 'sonner';
import { historyPath, retryRecurringRun, type AutomationEvent, type AutomationEventStatus, type AutomationHistoryFilters } from './automation-api';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';
interface Shown { label: string; tone: Tone; icon: LucideIcon; help: string }
/**
 * Business wording for a history row (contract §4). A reminder that "succeeded" was handed to the email
 * provider; whether it reached the inbox is the email's own delivery status, shown separately.
 */
export const eventStatus = (e: Pick<AutomationEvent, 'type' | 'status' | 'rawStatus' | 'reason' | 'audience'>): Shown => {
  const reminder = e.type === 'reminder';
  switch (e.status) {
    case 'pending': return { label: 'Scheduled', tone: 'info', icon: CalendarClock, help: 'Planned and not processed yet.' };
    case 'processing': return reminder ? { label: 'Email queued', tone: 'info', icon: Loader, help: 'The reminder email is being delivered or waiting for an automatic retry.' } : { label: 'Generating', tone: 'info', icon: Loader, help: 'The request is being created.' };
    case 'succeeded': return reminder
      ? (e.audience === 'accountant' ? { label: 'Accountant notified', tone: 'success', icon: CircleCheck, help: 'The assigned accountant was told in DocChase that documents are still missing.' } : { label: 'Reminder sent', tone: 'success', icon: Send, help: 'The reminder email was accepted for delivery. Its delivery status is shown under Emails.' })
      : { label: 'Request created', tone: 'success', icon: CircleCheck, help: 'The document request was created from the schedule.' };
    case 'failed': return { label: 'Failed', tone: 'danger', icon: CircleX, help: reminder ? 'The reminder email failed for good.' : 'The request could not be created. It can be tried again.' };
    case 'skipped': return e.reason?.startsWith('Missed') ? { label: 'Missed', tone: 'warning', icon: Clock, help: 'Automation was not running when this was due, so it was not sent late.' } : { label: 'Skipped', tone: 'neutral', icon: CircleDashed, help: reminder ? 'Not sent, for the reason shown.' : 'Skipped by a team member.' };
    case 'missed': return { label: 'Missed', tone: 'warning', icon: Clock, help: 'This period fell due while automation was not running, so it was not created automatically. It can be created now.' };
    case 'cancelled': return { label: 'Cancelled', tone: 'neutral', icon: CircleDashed, help: 'Cancelled before it was due.' };
    default: return { label: String(e.status), tone: 'neutral', icon: CircleDashed, help: '' };
  }
};
export function EventStatusBadge({ event }: { event: Pick<AutomationEvent, 'type' | 'status' | 'rawStatus' | 'reason' | 'audience'> }) {
  const s = eventStatus(event); const Icon = s.icon;
  return <span title={s.help || undefined} className="inline-flex"><Tag tone={s.tone}><Icon className="size-3" aria-hidden />{s.label}</Tag></span>;
}
/** What ran: which reminder of the schedule, or which recurring period. */
export const eventTitle = (e: AutomationEvent): string => {
  if (e.type === 'recurring') { const [a, b] = (e.periodKey ?? '').split('_'); return `${e.scheduleName ?? 'Recurring request'}${a && b ? `, ${formatPeriod(a, b)}` : ''}`; }
  if (e.audience === 'accountant') return 'Note to the accountant';
  return e.trigger === 'manual' || e.offsetDays === null ? 'Reminder sent by hand' : `Reminder ${offsetLabel(e.offsetDays).toLowerCase()}`;
};
const STATUS_OPTIONS: { value: AutomationEventStatus; label: string }[] = [
  { value: 'pending', label: 'Scheduled' }, { value: 'processing', label: 'In progress' }, { value: 'succeeded', label: 'Sent or created' },
  { value: 'failed', label: 'Failed' }, { value: 'skipped', label: 'Skipped' }, { value: 'missed', label: 'Missed' }, { value: 'cancelled', label: 'Cancelled' },
];
const PROBLEMS = 'failed,missed';
export const canRetryRun = (e: AutomationEvent): boolean => e.type === 'recurring' && !!e.recurringRequestId && (e.status === 'failed' || e.status === 'missed');

/** Creates the request of one failed or missed recurring period. It is sent to the client, so it is confirmed first. */
export function RetryRunDialog({ event, onClose }: { event: AutomationEvent | null; onClose: () => void }) {
  const retry = useAction((e: AutomationEvent) => retryRecurringRun(e.recurringRequestId!, e.id), {
    success: (o) => (o.outcome === 'created' ? 'Request created and sent' : o.outcome === 'exists' ? 'A request for this period already exists, so nothing new was created' : null),
    onSuccess: (o) => { if (o.outcome === 'failed') toast.error('The request still could not be created. The reason is in the history.'); },
  });
  return (
    <Confirm open={!!event} onOpenChange={(o) => !o && onClose()} cancel="Cancel" action="Create request now" busyLabel="Creating…" title="Create this request now?"
      description={event && <>DocChase creates the {eventTitle(event)} request for {event.clientName} now and emails it to their contacts with portal access, as the schedule would have done.</>}
      onConfirm={() => retry.mutateAsync(event!)} />
  );
}

/** The reminder's emails, from the email history of its request, matched by the ids the backend recorded. */
function EventEmails({ event }: { event: AutomationEvent }) {
  const can = useEmailPermissions(); const [retry, setRetry] = useState<EmailLog | null>(null);
  const query = useApi<Page<EmailLog>>(event.emailLogIds.length && event.requestId ? '/email-logs' : null, { requestId: event.requestId ?? undefined, pageSize: 100 });
  if (!event.emailLogIds.length) return <p className="text-sm text-muted-foreground">{event.type === 'reminder' && event.audience === 'client' ? 'No email was recorded for this reminder.' : 'No email is linked to this item.'}</p>;
  const found = (query.data?.data ?? []).filter((m) => event.emailLogIds.includes(m.id));
  return (
    <div className="space-y-2">
      {!query.data ? <Loading rows={2} /> : <ul className="space-y-2">{found.map((m) => <li key={m.id} className="rounded-md border px-3 py-2 text-sm"><div className="flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1 break-all">{m.toEmail}</span><EmailStatusBadge status={m.deliveryStatus} /></div><p className="text-xs text-muted-foreground">{plural(m.attemptCount, 'attempt')}{m.deliveredAt ? `, delivered ${dateTime(m.deliveredAt)}` : m.acceptedAt ? `, accepted ${dateTime(m.acceptedAt)}` : ''}</p>{m.error && <p className="text-xs text-destructive">{m.error}</p>}{m.canRetry && can.retry && <Button size="xs" variant="outline" className="mt-1.5" onClick={() => setRetry(m)}><RotateCcw />Send again</Button>}</li>)}</ul>}
      {query.data && found.length < event.emailLogIds.length && <p className="text-xs text-muted-foreground">Some emails are not shown here.</p>}
      {event.requestId && <Link href={`/emails?requestId=${event.requestId}`} className="text-sm font-medium text-link hover:underline">All emails for this request</Link>}
      <RetryEmailDialog email={retry} onClose={() => setRetry(null)} />
    </div>
  );
}

function EventSheet({ event, onClose, onRetry }: { event: AutomationEvent | null; onClose: () => void; onRetry: (e: AutomationEvent) => void }) {
  const { can } = useSession();
  return (
    <Sheet open={!!event} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {event && <>
          <SheetHeader><SheetTitle className="pr-6">{eventTitle(event)}</SheetTitle><SheetDescription>{event.type === 'reminder' ? 'Reminder' : 'Recurring request'} for {event.clientName}</SheetDescription></SheetHeader>
          <div className="space-y-5 px-4 pb-6">
            <div className="flex flex-wrap items-center gap-2"><EventStatusBadge event={event} /><p className="text-sm text-muted-foreground">{eventStatus(event).help}</p></div>
            {event.reason && <p className="rounded-md bg-muted px-3 py-2 text-sm"><span className="block text-xs font-medium text-muted-foreground">Reason</span>{event.reason}</p>}
            {canRetryRun(event) && can('automation.manage') && <Button onClick={() => onRetry(event)}><RotateCcw />Create request now</Button>}
            <Facts items={[
              ['Client', <Link key="c" href={`/clients/${event.clientId}`} className="font-medium text-link hover:underline">{event.clientName}</Link>],
              ['Request', event.requestId ? <Link key="r" href={`/requests/${event.requestId}`} className="font-medium text-link hover:underline">{event.requestTitle ?? 'Open request'}</Link> : null],
              ['Schedule', event.recurringRequestId ? <Link key="s" href={`/recurring?open=${event.recurringRequestId}`} className="font-medium text-link hover:underline">{event.scheduleName ?? 'Open schedule'}</Link> : null],
              ['Started by', { auto: 'Schedule', schedule: 'Schedule', manual: 'A team member', retry: 'A retry' }[event.trigger] ?? event.trigger],
              ['Planned for', dateTime(event.scheduledFor)],
              ['Processed', event.executedAt ? dateTime(event.executedAt) : 'Not yet'],
              ['Attempts', String(event.attempts)],
              ['Next automatic retry', event.nextRetryAt ? dateTime(event.nextRetryAt) : null],
            ]} />
            <p className="text-xs text-muted-foreground">The scheduler runs about once an hour, so “Processed” can be up to an hour after “Planned for”, or later during quiet hours.</p>
            {event.type === 'reminder' && <section aria-label="Emails"><h3 className="mb-2 text-sm font-semibold">Emails</h3><EventEmails event={event} /></section>}
          </div>
        </>}
      </SheetContent>
    </Sheet>
  );
}

/** Automation history from GET /automation/history; `scope` pins it to one client or request. Filters live in the URL. */
export function AutomationHistory({ scope }: { scope?: { clientId?: string; requestId?: string } }) {
  const url = useUrlState(); const { can } = useSession(); const clients = useClientOptions();
  const [open, setOpen] = useState<AutomationEvent | null>(null); const [retry, setRetry] = useState<AutomationEvent | null>(null);
  const filters: AutomationHistoryFilters = {
    type: url.get('type') as AutomationHistoryFilters['type'], status: url.get('status'), from: url.get('from'), to: url.get('to'),
    clientId: scope?.clientId ?? (scope ? '' : url.get('clientId')), requestId: scope?.requestId ?? (scope ? '' : url.get('requestId')), recurringRequestId: scope ? '' : url.get('recurringRequestId'),
    page: url.get('page'), pageSize: url.get('pageSize'), sort: url.get('sort') as AutomationHistoryFilters['sort'], order: url.get('order') as AutomationHistoryFilters['order'],
  };
  const query = useApi<Page<AutomationEvent>>(historyPath, Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), { keep: true });
  const keys = ['type', 'status', 'from', 'to', ...(scope ? [] : ['clientId', 'requestId', 'recurringRequestId'])];
  const active = keys.filter((k) => url.get(k)); const clear = (): void => url.set(Object.fromEntries(keys.map((k) => [k, null])));
  const badRange = !!filters.from && !!filters.to && filters.from > filters.to;
  const columns: ColumnDef<AutomationEvent, unknown>[] = [
    { id: 'what', header: 'What', cell: ({ row: { original: e } }) => <div className="min-w-0 max-w-64"><p className="truncate font-medium">{eventTitle(e)}</p><p className="truncate text-xs text-muted-foreground">{e.type === 'reminder' ? 'Reminder' : 'Recurring request'}{!scope?.clientId && <> · {e.clientName}</>}</p></div> },
    ...(scope?.requestId ? [] : [{ id: 'request', header: 'Request', meta: { className: HIDE.lg }, cell: ({ row: { original: e } }: { row: { original: AutomationEvent } }) => (e.requestId ? <Link href={`/requests/${e.requestId}`} className="block max-w-48 truncate hover:underline">{e.requestTitle ?? 'Open request'}</Link> : <span className="text-muted-foreground">—</span>) }]),
    { id: 'planned', header: 'Planned for', meta: { sort: 'scheduledFor', className: HIDE.md }, cell: ({ row }) => <span className="whitespace-nowrap">{dateTime(row.original.scheduledFor)}</span> },
    { id: 'done', header: 'Processed', meta: { sort: 'executedAt', className: HIDE.xl }, cell: ({ row }) => <span className="whitespace-nowrap">{row.original.executedAt ? dateTime(row.original.executedAt) : '—'}</span> },
    { id: 'status', header: 'Status', meta: { sort: 'status' }, cell: ({ row: { original: e } }) => <div className="min-w-0 max-w-56"><EventStatusBadge event={e} />{e.reason && <p className="mt-0.5 truncate text-xs text-muted-foreground" title={e.reason}>{e.reason}</p>}</div> },
    { id: 'attempts', header: 'Attempts', meta: { className: HIDE.xl }, cell: ({ row }) => <span className="tabular-nums">{row.original.attempts}</span> },
    { id: 'emails', header: 'Emails', meta: { className: HIDE.lg }, cell: ({ row: { original: e } }) => (e.emailLogIds.length ? plural(e.emailLogIds.length, 'email') : <span className="text-muted-foreground">—</span>) },
    { id: 'actions', header: () => <span className="sr-only">Actions</span>, cell: ({ row: { original: e } }) => (canRetryRun(e) && can('automation.manage') ? <div className="flex justify-end"><Button size="xs" variant="outline" aria-label={`Create the ${eventTitle(e)} request for ${e.clientName} now`} onClick={() => setRetry(e)}><RotateCcw />Create now</Button></div> : null) },
  ];
  return (
    <>
      <FilterBar>
        <NativeSelect aria-label="Filter by type" className="w-auto bg-card" placeholder="Reminders and recurring" options={[{ value: 'reminder', label: 'Reminders' }, { value: 'recurring', label: 'Recurring requests' }]} value={url.get('type')} onChange={(e) => url.set({ type: e.target.value })} />
        <MultiPicker className="w-auto min-w-36" placeholder="Any status" noun="statuses" options={STATUS_OPTIONS} value={url.get('status').split(',').filter(Boolean)} onChange={(v) => url.set({ status: v.join(',') })} aria-label="Filter by status" />
        {!scope && <Picker className="w-auto min-w-40" clearable placeholder={url.get('clientId') && !clients.options.some((o) => o.value === url.get('clientId')) ? 'Chosen client' : 'Any client'} options={clients.options} onSearch={clients.onSearch} value={url.get('clientId') || null} onChange={(v) => url.set({ clientId: v })} aria-label="Filter by client" />}
        <DatePicker className="w-auto" clearable placeholder="Planned from" value={url.get('from') || null} onChange={(v) => url.set({ from: v })} aria-label="Planned from" />
        <DatePicker className="w-auto" clearable placeholder="Planned until" value={url.get('to') || null} onChange={(v) => url.set({ to: v })} aria-label="Planned until" />
        <Button variant={url.get('status') === PROBLEMS ? 'secondary' : 'outline'} aria-pressed={url.get('status') === PROBLEMS} onClick={() => url.set({ status: url.get('status') === PROBLEMS ? null : PROBLEMS })}>Problems only</Button>
        {!scope && (['requestId', 'recurringRequestId'] as const).filter((k) => url.get(k)).map((k) => <span key={k} className="inline-flex h-9 items-center gap-1 rounded-md border bg-secondary px-2.5 text-sm">{k === 'requestId' ? 'One request' : 'One schedule'}<button type="button" aria-label={k === 'requestId' ? 'Show every request' : 'Show every schedule'} className="rounded p-0.5 hover:bg-accent" onClick={() => url.set({ [k]: null })}><X className="size-3.5" /></button></span>)}
        {active.length > 0 && <Button variant="ghost" onClick={clear}>Clear filters ({active.length})</Button>}
      </FilterBar>
      {badRange && <p role="alert" className="mb-3 text-sm text-destructive">The start date is after the end date, so nothing can match.</p>}
      <DataTable query={query} columns={columns} rowId={(e) => `${e.type}:${e.id}`} rowLabel={(e) => `${eventTitle(e)}, ${e.clientName}, ${eventStatus(e).label}`} onRowClick={setOpen}
        empty={active.length ? <EmptyState icon={History} title="Nothing matches these filters" action={<Button variant="outline" size="sm" onClick={clear}>Clear filters</Button>} /> : <EmptyState icon={History} title="No automation yet">Reminders and recurring requests appear here once they are planned or run.</EmptyState>} />
      <EventSheet event={open} onClose={() => setOpen(null)} onRetry={(e) => { setOpen(null); setRetry(e); }} />
      <RetryRunDialog event={retry} onClose={() => setRetry(null)} />
    </>
  );
}
