'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { FREQUENCIES, dateInTimezone, formatPeriod, type Occurrence } from '@docchase/shared';
import type { Page, RecurrenceRun, Recurring } from '@docchase/types';
import { recurringSchema, type RecurringInput } from '@docchase/validation';
import { MoreHorizontal, Repeat } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { Confirm } from '@/components/common/confirm';
import { Facts, PageHeader } from '@/components/common/page';
import { EmptyState, Load } from '@/components/common/states';
import { StatusBadge, Tag } from '@/components/common/status';
import { DatePicker } from '@/components/forms/date-picker';
import { Field, NativeSelect, applyServerErrors } from '@/components/forms/field';
import { MultiPicker, Picker } from '@/components/forms/picker';
import { ReminderOffsets } from '@/components/forms/reminder-offsets';
import { FilterBar, SearchInput } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { FREQUENCY } from '@/features/clients/client-detail';
import { useAction, useApi } from '@/hooks/use-api';
import { useClientOptions, useMembers, useTemplates } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { formatDate, plural } from '@/lib/format';
import { hourLabel, timezoneLabel, timezoneOptions } from '@/lib/timezone';
import { toast } from 'sonner';
import { offsetLabel } from '@/components/forms/reminder-offsets';
import { retryRecurringRun } from './automation-api';
import { AutomationNotice } from './automation-status';
import { ordinal, scheduleSummary } from './schedule-summary';
import { SimulateButton } from './simulate';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const describe = (r: Recurring): string => `${FREQUENCY[r.frequency]} on ${r.frequency === 'weekly' ? WEEKDAYS[r.generationDay - 1] : `the ${ordinal(r.generationDay)}`}`;

function Occurrences({ list }: { list: (Occurrence & { title: string })[] }) { return <ol className="divide-y rounded-md border">{list.map((o) => <li key={o.runOn} className="flex justify-between gap-3 px-3 py-2"><span><span className="font-medium">{formatDate(o.runOn)}</span><span className="block text-xs text-muted-foreground">Covers {o.title}</span></span><span className="text-xs text-muted-foreground">Due {formatDate(o.dueDate)}</span></li>)}</ol>; }
function RecurringForm({ existing, clientId, onClose }: { existing?: Recurring; clientId?: string; onClose: () => void }) {
  const { settings } = useSession(); const tz = settings?.timezone ?? 'UTC'; const clients = useClientOptions(); const templates = useTemplates(); const members = useMembers();
  const form = useForm<RecurringInput, unknown, z.output<typeof recurringSchema>>({ resolver: zodResolver(recurringSchema), defaultValues: existing ? { ...existing, clientIds: existing.clients.map((c) => c.id) } : { name: '', templateId: '', assignedUserId: null, clientIds: clientId ? [clientId] : [], frequency: 'monthly', generationDay: 1, periodRule: 'previous', dueRule: 'day_of_month', dueValue: 7, startDate: dateInTimezone(new Date(), tz), endDate: null, timezone: tz, reminderOffsets: [-3, -1, 0, 2, 5, 10] } });
  const values = useWatch({ control: form.control }); const parsed = recurringSchema.safeParse({ ...values, name: values.name || 'x', templateId: values.templateId || '00000000-0000-4000-8000-000000000000', clientIds: values.clientIds?.length ? values.clientIds : ['00000000-0000-4000-8000-000000000000'] });
  const [preview, setPreview] = useState<(Occurrence & { title: string })[] | null>(null); const show = useAction(() => api.post<(Occurrence & { title: string })[]>('/recurring-requests/preview', parsed.data), { onSuccess: setPreview });
  const save = useAction((v: z.output<typeof recurringSchema>) => (existing ? api.put(`/recurring-requests/${existing.id}`, v) : api.post('/recurring-requests', v)), { success: 'Schedule saved', onSuccess: onClose, onError: (e) => applyServerErrors(form, e) });
  const e = form.formState.errors; const weekly = values.frequency === 'weekly';
  return (
    <form noValidate className="flex min-h-0 flex-1 flex-col" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
        <Field label="Name" error={e.name?.message}><Input placeholder="Monthly bookkeeping" {...form.register('name')} /></Field>
        <Field label="Clients" error={e.clientIds?.message}><Controller control={form.control} name="clientIds" render={({ field }) => <MultiPicker options={[...(existing?.clients.map((c) => ({ value: c.id, label: c.name })) ?? []).filter((c) => !clients.options.some((o) => o.value === c.value)), ...clients.options]} onSearch={clients.onSearch} placeholder="Select clients" noun="clients" value={field.value} onChange={field.onChange} aria-label="Clients" />} /></Field>
        <Field label="Template" error={e.templateId?.message && 'Choose a template'}><Controller control={form.control} name="templateId" render={({ field }) => <Picker options={templates} placeholder="Choose a template" value={field.value} onChange={(v) => field.onChange(v ?? '')} aria-label="Template" />} /></Field>
        <Field label="Accountant" optional hint="Uses each client's accountant when empty"><Controller control={form.control} name="assignedUserId" render={({ field }) => <Picker clearable options={members} placeholder="Client's accountant" value={field.value} onChange={field.onChange} aria-label="Accountant" />} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Repeats"><NativeSelect options={FREQUENCIES.map((f) => ({ value: f, label: FREQUENCY[f] }))} {...form.register('frequency')} /></Field>
          <Field label={weekly ? 'Send on' : 'Send on day of the month'} error={e.generationDay?.message} hint={weekly ? undefined : 'Day 31 becomes the last day in shorter months'}>{weekly ? <NativeSelect options={WEEKDAYS.map((d, i) => ({ value: String(i + 1), label: d }))} {...form.register('generationDay')} /> : <Input type="number" min={1} max={31} {...form.register('generationDay')} />}</Field>
          <Field label="Ask for documents from"><NativeSelect options={[{ value: 'previous', label: `The previous ${weekly ? 'week' : 'period'}` }, { value: 'current', label: `The current ${weekly ? 'week' : 'period'}` }, { value: 'next', label: `The next ${weekly ? 'week' : 'period'}` }]} {...form.register('periodRule')} /></Field>
          <Field label="Deadline"><NativeSelect options={[{ value: 'day_of_month', label: 'On a day of the month' }, { value: 'days_after', label: 'Days after sending' }]} {...form.register('dueRule')} /></Field>
          <Field label={values.dueRule === 'days_after' ? 'Number of days' : 'Day of the month'} error={e.dueValue?.message}><Input type="number" min={0} max={365} {...form.register('dueValue')} /></Field>
          <Field label="Timezone" error={e.timezone?.message}><NativeSelect options={timezoneOptions(existing?.timezone, tz)} {...form.register('timezone')} /></Field>
          <Field label="Starts"><Controller control={form.control} name="startDate" render={({ field }) => <DatePicker value={field.value} onChange={(v) => v && field.onChange(v)} aria-label="Start date" />} /></Field>
          <Field label="Ends" optional error={e.endDate?.message}><Controller control={form.control} name="endDate" render={({ field }) => <DatePicker clearable placeholder="Never" value={field.value} onChange={field.onChange} aria-label="End date" />} /></Field>
        </div>
        <div><p className="mb-1.5 font-medium">Reminders</p><Controller control={form.control} name="reminderOffsets" render={({ field }) => <ReminderOffsets value={field.value ?? []} onChange={field.onChange} />} /></div>
        <section aria-label="Schedule summary" className="rounded-md border bg-muted/40 p-3 text-sm"><p className="mb-1 font-medium">Summary</p><p>{scheduleSummary(values, settings?.reminderHour ?? 9)}</p><ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground"><li>Editing never creates past requests. The next date is worked out again from today.</li><li>If automation was not running, only the latest period is created, and only when it is at most 7 days late. Older periods are recorded as missed and can be created by hand.</li></ul><AutomationNotice className="mt-2" /></section>
        <div><Button type="button" size="sm" variant="outline" disabled={!parsed.success || show.isPending} onClick={() => show.mutate()}>Preview the next five</Button>{preview && <div className="mt-2">{preview.length ? <Occurrences list={preview} /> : <p className="text-warning">This schedule has no future dates.</p>}</div>}</div>
      </div>
      <SheetFooter className="border-t"><Button disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save schedule'}</Button></SheetFooter>
    </form>
  );
}
function RecurringDetail({ id }: { id: string }) {
  const { can, settings } = useSession(); const query = useApi<Recurring>(`/recurring-requests/${id}`); const next = useApi<(Occurrence & { title: string })[]>(`/recurring-requests/${id}/preview`); const runs = useApi<RecurrenceRun[]>(`/recurring-requests/${id}/runs`); const [again, setAgain] = useState<RecurrenceRun | null>(null);
  const retry = useAction((run: string) => retryRecurringRun(id, run), { success: (o) => (o.outcome === 'created' ? 'Request created and sent' : o.outcome === 'exists' ? 'A request for this period already exists' : null), onSuccess: (o) => { if (o.outcome === 'failed') toast.error('The request still could not be created. See the reason in the history.'); } });
  return <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-6"><Load query={query}>{(r) => <><SheetTitle>{r.name}</SheetTitle><Facts items={[['Status', <StatusBadge key="s" status={r.status} />], ['Schedule', describe(r)], ['Template', r.templateName], ['Accountant', r.assignedUserName ?? "Client's accountant"], ['Timezone', timezoneLabel(r.timezone)], ['Sent at', `About ${hourLabel(settings?.reminderHour ?? 9)}, at the first scheduler run after that hour`], ['Reminders', r.reminderOffsets.length ? r.reminderOffsets.map(offsetLabel).join(', ') : 'None'], ['Clients', r.clients.map((c) => c.name).join(', ')]]} />{can('reminders.manage', 'automation.manage') && <Link href={`/automation?recurringRequestId=${r.id}`} className="text-sm font-medium text-link hover:underline">Automation history for this schedule</Link>}{r.status === 'active' && <section><h3 className="mb-2 font-semibold">Next five</h3><Load query={next}>{(l) => <Occurrences list={l} />}</Load></section>}</>}</Load>
    <section><h3 className="mb-2 font-semibold">History</h3><Load query={runs}>{(l) => l.length ? <ul className="divide-y rounded-md border">{l.map((r) => { const [a, b] = r.periodKey.split('_'); return <li key={r.id} className="px-3 py-2"><div className="flex items-center gap-2"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{r.requestId ? <Link href={`/requests/${r.requestId}`} className="hover:underline">{r.clientName}</Link> : r.clientName}</span><span className="text-xs text-muted-foreground">{formatPeriod(a, b)}, {formatDate(r.scheduledFor)}</span></span><StatusBadge status={r.status} />{(r.status === 'failed' || r.status === 'missed') && can('automation.manage') && <Button size="xs" variant="outline" onClick={() => setAgain(r)}>Create now</Button>}</div>{r.error && <p className="text-xs text-destructive">{r.error}</p>}</li>; })}</ul> : <p className="text-muted-foreground">This schedule has not run yet</p>}</Load></section>
    <Confirm open={!!again} onOpenChange={(o) => !o && setAgain(null)} title="Create this request now?" cancel="Cancel" action="Create request now" busyLabel="Creating…" description={again && <>DocChase creates the request for {again.clientName}, {formatPeriod(...(again.periodKey.split('_') as [string, string]))}, and emails it to their contacts with portal access.</>} onConfirm={() => retry.mutateAsync(again!.id)} /></div>;
}
export function RecurringPage() {
  const { can } = useSession(); const url = useUrlState(); const manage = can('automation.manage'); const query = useApi<Page<Recurring>>('/recurring-requests', { search: url.get('search'), pageSize: 200 }, { keep: true }); const [edit, setEdit] = useState<Recurring | null>(null); const [stop, setStop] = useState<Recurring | null>(null); const [confirm, setConfirm] = useState<{ r: Recurring; path: 'run' | 'skip' } | null>(null);
  const act = useAction(({ id, path }: { id: string; path: string; message: string }) => api.post<{ created: number; failed: number } | undefined>(`/recurring-requests/${id}/${path}`), { success: (o, i) => (o ? `${plural(o.created, 'request')} created${o.failed ? `, ${o.failed} failed` : ''}` : i.message) });
  const isNew = url.get('new') === '1'; const openId = url.get('open'); const closeForm = (): void => { setEdit(null); url.set({ new: null, clientId: null }); };
  return (
    <>
      <PageHeader title="Recurring requests" description={<>DocChase creates and sends these on schedule, one separate request per client. <AutomationNotice className="mt-1" /></>} actions={<><SimulateButton job="recurring" />{manage && <Button onClick={() => url.set({ new: 1 })}>New schedule</Button>}</>} />
      <FilterBar><SearchInput placeholder="Search schedules" /></FilterBar>
      <Load query={query}>{(p) => p.data.length ? <ul className="divide-y rounded-lg border bg-card">{p.data.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"><div className="min-w-0 flex-1 basis-60"><button type="button" className="text-left font-medium hover:underline" onClick={() => url.set({ open: r.id })}>{r.name}</button><p className="text-muted-foreground">{r.templateName}, {describe(r)}</p></div><p className="w-32 text-muted-foreground">{plural(r.clients.length, 'client')}</p><p className="w-36 text-muted-foreground">{r.nextRunOn && r.status === 'active' ? `Next ${formatDate(r.nextRunOn)}` : 'No upcoming run'}</p>{r.failedRuns > 0 && <Tag tone="danger">{r.failedRuns} failed</Tag>}<StatusBadge status={r.status} />
        {manage && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${r.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => url.set({ open: r.id })}>View history</DropdownMenuItem>{r.status !== 'stopped' && <><DropdownMenuItem onSelect={() => setEdit(r)}>Edit schedule</DropdownMenuItem>{r.status === 'active' ? <><DropdownMenuItem onSelect={() => setConfirm({ r, path: 'run' })}>Run the next one now</DropdownMenuItem><DropdownMenuItem onSelect={() => setConfirm({ r, path: 'skip' })}>Skip the next one</DropdownMenuItem><DropdownMenuItem onSelect={() => act.mutate({ id: r.id, path: 'pause', message: 'Schedule paused' })}>Pause</DropdownMenuItem></> : <DropdownMenuItem onSelect={() => act.mutate({ id: r.id, path: 'resume', message: 'Schedule resumed' })}>Resume</DropdownMenuItem>}<DropdownMenuItem variant="destructive" onSelect={() => setStop(r)}>Stop for good</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu>}</li>)}</ul> : <div className="rounded-lg border bg-card"><EmptyState icon={Repeat} title="Stop sending the same request every month" action={manage && <Button size="sm" onClick={() => url.set({ new: 1 })}>New schedule</Button>}>Choose clients, a template and a day. DocChase does the rest.</EmptyState></div>}</Load>
      <Sheet open={(isNew && manage) || !!edit} onOpenChange={(o) => !o && closeForm()}><SheetContent className="w-full gap-0 sm:max-w-xl"><SheetHeader><SheetTitle>{edit ? 'Edit schedule' : 'New recurring request'}</SheetTitle><SheetDescription>{edit ? 'Changes apply from the next run. Requests already sent stay as they are.' : 'Every client gets a separate request.'}</SheetDescription></SheetHeader>{(isNew || edit) && <RecurringForm {...(edit ? { existing: edit } : {})} {...(url.get('clientId') ? { clientId: url.get('clientId') } : {})} onClose={closeForm} />}</SheetContent></Sheet>
      <Sheet open={!!openId} onOpenChange={(o) => !o && url.set({ open: null })}><SheetContent className="w-full gap-4 pt-4 sm:max-w-lg" aria-describedby={undefined}>{openId && <RecurringDetail id={openId} />}</SheetContent></Sheet>
      <Confirm open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)} cancel="Cancel" busyLabel={confirm?.path === 'run' ? 'Creating…' : 'Skipping…'}
        title={confirm?.path === 'run' ? `Create the next ${confirm.r.name} request now?` : `Skip the next ${confirm?.r.name} request?`} action={confirm?.path === 'run' ? 'Create and send now' : 'Skip it'}
        description={confirm?.path === 'run' ? `DocChase creates the next request for ${plural(confirm.r.clients.length, 'client')} now and emails it to their contacts, instead of waiting for ${confirm.r.nextRunOn ? formatDate(confirm.r.nextRunOn) : 'the next date'}. The schedule then moves on to the following date.` : `The request planned for ${confirm?.r.nextRunOn ? formatDate(confirm.r.nextRunOn) : 'the next date'} is not created, and the schedule moves on to the date after.`}
        onConfirm={() => act.mutateAsync({ id: confirm!.r.id, path: confirm!.path, message: confirm!.path === 'skip' ? 'Next request skipped' : '' })} />
      <Confirm open={!!stop} onOpenChange={(o) => !o && setStop(null)} title={`Stop ${stop?.name}?`} description="No more requests will be created, and the schedule cannot be started again. To take a break, pause it instead." action="Stop schedule" destructive onConfirm={() => act.mutateAsync({ id: stop!.id, path: 'stop', message: 'Schedule stopped' })} />
    </>
  );
}
