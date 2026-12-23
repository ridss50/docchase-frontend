'use client';
import { EMAIL_TYPES } from '@docchase/shared';
import type { EmailDeliveryStatus, EmailLog, Page } from '@docchase/types';
import type { ColumnDef } from '@tanstack/react-table';
import { Mail, RotateCcw, X } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Facts } from '@/components/common/page';
import { EmptyState } from '@/components/common/states';
import { NativeSelect } from '@/components/forms/field';
import { MultiPicker, Picker } from '@/components/forms/picker';
import { DataTable, FilterBar, HIDE, SearchInput } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useApi } from '@/hooks/use-api';
import { useClientOptions } from '@/hooks/use-options';
import { useUrlState } from '@/hooks/use-url-state';
import { dateTime, label } from '@/lib/format';
import { cn } from '@/lib/utils';
import { COUNT_GROUPS, cleanFilters, emailsPath, type EmailCounts, type EmailFilters } from './email-api';
import { RetryEmailDialog, useEmailPermissions } from './email-actions';
import { EMAIL_STATUS, EmailStatusBadge, IN_FLIGHT, statusInfo } from './email-status';

export const typeLabel = (type: string): string => EMAIL_TYPES[type as keyof typeof EMAIL_TYPES] ?? label(type);
/** "processing" is reserved and never written by the backend, so it is not offered as a filter. */
const STATUS_OPTIONS = (Object.keys(EMAIL_STATUS) as EmailDeliveryStatus[]).filter((s) => s !== 'processing').map((s) => ({ value: s, label: EMAIL_STATUS[s].label }));
const PROBLEMS = COUNT_GROUPS.problems.join(',');
const TYPE_OPTIONS = Object.entries(EMAIL_TYPES).map(([value, l]) => ({ value, label: l }));
/** Delivery events arrive by webhook, so a page with an unfinished email is refreshed now and then; a settled page never is. */
const POLL_MS = 45_000;

/** Events that really happened, from the timestamps the backend recorded. Nothing is inferred. */
export const deliveryTimeline = (e: EmailLog): { at: string; text: string; tone: 'neutral' | 'success' | 'danger' }[] => {
  const events: { at: string; text: string; tone: 'neutral' | 'success' | 'danger' }[] = [{ at: e.createdAt, text: 'First delivery attempt', tone: 'neutral' }];
  if (e.attemptCount > 1 && e.lastAttemptAt && e.lastAttemptAt !== e.createdAt) events.push({ at: e.lastAttemptAt, text: `Latest attempt (${e.attemptCount} in total)`, tone: 'neutral' });
  if (e.acceptedAt) events.push({ at: e.acceptedAt, text: 'Accepted by the email provider', tone: 'neutral' });
  if (e.deliveredAt) events.push({ at: e.deliveredAt, text: 'Delivered to the receiving mail server', tone: 'success' });
  if (e.failedAt) events.push({ at: e.failedAt, text: { bounced: 'Bounced', complained: 'Reported as spam', suppressed: 'Not sent: blocked address', cancelled: 'Not sent' }[e.deliveryStatus as string] ?? 'Delivery failed', tone: 'danger' });
  return events.sort((a, b) => a.at.localeCompare(b.at));
};

export function EmailDetailSheet({ email, onClose, onRetry }: { email: EmailLog | null; onClose: () => void; onRetry: (e: EmailLog) => void }) {
  const can = useEmailPermissions(); const info = email ? statusInfo(email.deliveryStatus) : null;
  return (
    <Sheet open={!!email} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {email && info && <>
          <SheetHeader><SheetTitle className="pr-6">{email.subject}</SheetTitle><SheetDescription>{typeLabel(email.type)}</SheetDescription></SheetHeader>
          <div className="space-y-5 px-4 pb-6">
            <div className="flex flex-wrap items-center gap-2"><EmailStatusBadge status={email.deliveryStatus} />{info.help && <p className="text-sm text-muted-foreground">{info.help}</p>}</div>
            {email.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"><span className="block text-xs font-medium">Reason</span>{email.error}</p>}
            {email.canRetry && can.retry && <Button onClick={() => onRetry(email)}><RotateCcw />Send again</Button>}
            <Facts items={[
              ['To', email.toName ? `${email.toName} <${email.toEmail}>` : email.toEmail],
              ['Client', email.clientName],
              ['Request', email.requestId ? <Link key="r" href={`/requests/${email.requestId}`} className="font-medium text-link hover:underline">{email.requestTitle ?? 'Open request'}</Link> : null],
              ['Attempts', String(email.attemptCount)],
              ['Created', dateTime(email.createdAt)],
              ['Accepted', email.acceptedAt ? dateTime(email.acceptedAt) : null],
              ['Delivered', email.deliveredAt ? dateTime(email.deliveredAt) : null],
              ['Failed', email.failedAt ? dateTime(email.failedAt) : null],
            ]} />
            <section aria-label="Delivery timeline"><h3 className="mb-2 text-sm font-semibold">Delivery timeline</h3>
              <ol>{deliveryTimeline(email).map((ev, i) => <li key={`${ev.at}${i}`} className="relative flex gap-3 pb-3 pl-1 before:absolute before:top-3 before:bottom-0 before:left-[7px] before:w-px before:bg-border last:before:hidden"><span className={cn('relative mt-1.5 size-2 shrink-0 rounded-full', ev.tone === 'success' ? 'bg-success' : ev.tone === 'danger' ? 'bg-destructive' : 'bg-primary/60')} aria-hidden /><div><p className="text-sm">{ev.text}</p><p className="text-xs text-muted-foreground">{dateTime(ev.at)}</p></div></li>)}</ol>
            </section>
            <section aria-label="Message"><h3 className="mb-1 text-sm font-semibold">Message</h3><p className="mb-2 text-xs text-muted-foreground">Plain text as sent. Secure links are hidden.</p>
              {email.body ? <p className="max-h-80 overflow-y-auto rounded-md border bg-muted/40 p-3 text-sm whitespace-pre-line">{email.body}</p> : <p className="text-sm text-muted-foreground">No content is stored, because the email was never accepted for delivery.</p>}
            </section>
          </div>
        </>}
      </SheetContent>
    </Sheet>
  );
}

/**
 * Email history from GET /email-logs, filtered and paged by the server. `scope` pins the list to one
 * client or one request; the remaining filters live in the URL so a view can be shared.
 */
export function EmailHistory({ scope, empty }: { scope?: { clientId?: string; requestId?: string }; empty?: ReactNode }) {
  const url = useUrlState(); const can = useEmailPermissions(); const clients = useClientOptions();
  const [open, setOpen] = useState<EmailLog | null>(null); const [retry, setRetry] = useState<EmailLog | null>(null);
  const filters: EmailFilters = {
    search: url.get('search'), deliveryStatus: url.get('deliveryStatus'), type: url.get('type'),
    clientId: scope?.clientId ?? (scope ? '' : url.get('clientId')), requestId: scope?.requestId ?? (scope ? '' : url.get('requestId')),
    page: url.get('page'), pageSize: url.get('pageSize'), sort: url.get('sort') as EmailFilters['sort'], order: url.get('order') as EmailFilters['order'],
  };
  const query = useApi<Page<EmailLog>>(emailsPath, cleanFilters(filters), { keep: true, refetchInterval: (d) => (d?.data.some((e) => IN_FLIGHT.includes(e.deliveryStatus)) ? POLL_MS : false) });
  const statuses = url.get('deliveryStatus').split(',').filter(Boolean);
  const active = (['search', 'deliveryStatus', 'type', ...(scope ? [] : ['clientId', 'requestId'])] as const).filter((k) => url.get(k));
  const clear = (): void => url.set({ search: null, deliveryStatus: null, type: null, ...(scope ? {} : { clientId: null, requestId: null }) });
  const chosenClient = clients.options.find((o) => o.value === url.get('clientId'));
  const columns: ColumnDef<EmailLog, unknown>[] = [
    { id: 'recipient', header: 'Recipient', meta: { sort: 'toEmail' }, cell: ({ row: { original: e } }) => <div className="min-w-0 max-w-56"><p className="truncate font-medium">{e.toName ?? e.toEmail}</p>{e.toName && <p className="truncate text-xs text-muted-foreground">{e.toEmail}</p>}<p className="truncate text-xs text-muted-foreground md:hidden">{e.subject}</p></div> },
    ...(scope?.clientId ? [] : [{ id: 'client', header: 'Client', meta: { className: HIDE.xl }, cell: ({ row: { original: e } }: { row: { original: EmailLog } }) => e.clientName ?? <span className="text-muted-foreground">—</span> }]),
    { id: 'subject', header: 'Email', meta: { className: HIDE.md }, cell: ({ row: { original: e } }) => <div className="min-w-0 max-w-80"><p className="truncate">{e.subject}</p><p className="truncate text-xs text-muted-foreground">{typeLabel(e.type)}{!scope?.requestId && e.requestTitle && <>{' · '}{e.requestId ? <Link href={`/requests/${e.requestId}`} className="hover:underline">{e.requestTitle}</Link> : e.requestTitle}</>}</p></div> },
    { id: 'status', header: 'Delivery', meta: { sort: 'deliveryStatus' }, cell: ({ row: { original: e } }) => <EmailStatusBadge status={e.deliveryStatus} /> },
    { id: 'attempts', header: 'Attempts', meta: { className: HIDE.xl }, cell: ({ row }) => <span className="tabular-nums">{row.original.attemptCount}</span> },
    { id: 'created', header: 'Created', meta: { sort: 'createdAt', className: HIDE.lg }, cell: ({ row }) => <span className="whitespace-nowrap">{dateTime(row.original.createdAt)}</span> },
    { id: 'delivered', header: 'Delivered', meta: { className: HIDE.xl }, cell: ({ row }) => <span className="whitespace-nowrap">{row.original.deliveredAt ? dateTime(row.original.deliveredAt) : '—'}</span> },
    { id: 'actions', header: () => <span className="sr-only">Actions</span>, cell: ({ row: { original: e } }) => (e.canRetry && can.retry ? <div className="flex justify-end"><Button size="xs" variant="outline" onClick={() => setRetry(e)} aria-label={`Send again: ${e.subject} to ${e.toEmail}`}><RotateCcw />Send again</Button></div> : null) },
  ];
  return (
    <>
      <FilterBar>
        <SearchInput placeholder="Search email address or subject" />
        <MultiPicker className="w-auto min-w-36" placeholder="Any status" noun="statuses" options={STATUS_OPTIONS} value={statuses} onChange={(v) => url.set({ deliveryStatus: v.join(',') })} aria-label="Filter by delivery status" />
        <NativeSelect aria-label="Filter by email type" className="w-auto bg-card" placeholder="Any type" options={TYPE_OPTIONS} value={url.get('type')} onChange={(e) => url.set({ type: e.target.value })} />
        {!scope && <Picker className="w-auto min-w-40" clearable placeholder={url.get('clientId') && !chosenClient ? 'Chosen client' : 'Any client'} options={clients.options} onSearch={clients.onSearch} value={url.get('clientId') || null} onChange={(v) => url.set({ clientId: v })} aria-label="Filter by client" />}
        <Button variant={url.get('deliveryStatus') === PROBLEMS ? 'secondary' : 'outline'} aria-pressed={url.get('deliveryStatus') === PROBLEMS} onClick={() => url.set({ deliveryStatus: url.get('deliveryStatus') === PROBLEMS ? null : PROBLEMS })}>Problems only</Button>
        {!scope && url.get('requestId') && <span className="inline-flex h-9 items-center gap-1 rounded-md border bg-secondary px-2.5 text-sm">One request<button type="button" aria-label="Show emails of every request" className="rounded p-0.5 hover:bg-accent" onClick={() => url.set({ requestId: null })}><X className="size-3.5" /></button></span>}
        {active.length > 0 && <Button variant="ghost" onClick={clear}>Clear filters ({active.length})</Button>}
      </FilterBar>
      <DataTable query={query} columns={columns} rowId={(e) => e.id} rowLabel={(e) => `${e.subject}, to ${e.toEmail}, ${statusInfo(e.deliveryStatus).label}`} onRowClick={setOpen}
        empty={active.length ? <EmptyState icon={Mail} title="No emails match these filters" action={<Button variant="outline" size="sm" onClick={clear}>Clear filters</Button>} /> : (empty ?? <EmptyState icon={Mail} title="No emails yet">Emails appear here after DocChase first tries to send them.</EmptyState>)} />
      <EmailDetailSheet email={open} onClose={() => setOpen(null)} onRetry={(e) => { setOpen(null); setRetry(e); }} />
      <RetryEmailDialog email={retry} onClose={() => setRetry(null)} />
    </>
  );
}

/** All-time totals, each read from the backend's count for that status filter. Respects the member's client scope. */
export const useEmailCounts = (): { data: EmailCounts | undefined; error: Error | null; isFetching: boolean } => {
  const of = (group: readonly string[]) => ({ pageSize: 1, deliveryStatus: group.join(',') });
  const queries = [
    useApi<Page<EmailLog>>(emailsPath, { pageSize: 1 }), useApi<Page<EmailLog>>(emailsPath, of(COUNT_GROUPS.delivered)), useApi<Page<EmailLog>>(emailsPath, of(COUNT_GROUPS.inProgress)),
    useApi<Page<EmailLog>>(emailsPath, of(COUNT_GROUPS.problems)), useApi<Page<EmailLog>>(emailsPath, of(COUNT_GROUPS.notSent)),
  ];
  const [total, delivered, inProgress, problems, notSent] = queries.map((q) => q.data?.meta.total);
  const ready = [total, delivered, inProgress, problems, notSent].every((n) => n !== undefined);
  return { data: ready ? { total: total!, delivered: delivered!, inProgress: inProgress!, problems: problems!, notSent: notSent! } : undefined, error: queries.find((q) => q.error)?.error ?? null, isFetching: queries.some((q) => q.isFetching) };
};

export function EmailSummary() {
  const counts = useEmailCounts(); const url = useUrlState(); const c = counts.data;
  const rate = c && c.total > 0 ? Math.round((c.delivered / c.total) * 1000) / 10 : null;
  const cards: { key: string; label: string; value: string; hint: string; filter?: string }[] = c ? [
    { key: 'total', label: 'Total emails', value: c.total.toLocaleString(), hint: 'All time' },
    { key: 'delivered', label: 'Delivered', value: c.delivered.toLocaleString(), hint: 'Confirmed by the receiving server', filter: COUNT_GROUPS.delivered.join(',') },
    { key: 'pending', label: 'Pending', value: c.inProgress.toLocaleString(), hint: 'Sent, delayed or retrying', filter: COUNT_GROUPS.inProgress.join(',') },
    { key: 'failed', label: 'Failed', value: c.problems.toLocaleString(), hint: 'Failed, bounced, spam or blocked', filter: PROBLEMS },
    { key: 'rate', label: 'Delivery rate', value: rate === null ? '—' : `${rate}%`, hint: c.notSent ? `Delivered of all emails, ${c.notSent.toLocaleString()} not sent` : 'Delivered of all emails' },
  ] : [];
  if (counts.error && !c) return <p role="alert" className="mb-4 rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">Totals could not be loaded: {counts.error.message}</p>;
  return (
    <section aria-label="Email totals" className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3 lg:grid-cols-5">
      {c ? cards.map((k) => {
        const body = <><p className="text-muted-foreground">{k.label}</p><p className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{k.value}</p><p className="mt-0.5 text-xs text-muted-foreground">{k.hint}</p></>;
        return k.filter ? <button key={k.key} type="button" aria-label={`${k.label}: ${k.value}. Show these emails`} onClick={() => url.set({ deliveryStatus: k.filter })} className="bg-card px-4 py-3 text-left hover:bg-accent/50">{body}</button> : <div key={k.key} className="bg-card px-4 py-3">{body}</div>;
      }) : Array.from({ length: 5 }, (_, i) => <div key={i} className="bg-card px-4 py-3" aria-hidden><Skeleton className="h-4 w-20" /><Skeleton className="mt-2 h-7 w-14" /><Skeleton className="mt-2 h-3 w-28" /></div>)}
    </section>
  );
}
