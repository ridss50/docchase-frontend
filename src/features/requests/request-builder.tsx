'use client';
import { PRIORITIES, addDays, dateInTimezone, formatPeriod, makeDate, monthEnd, monthStart, parts, type Priority } from '@docchase/shared';
import type { ClientRow, Contact, Page, RequestDetail, TemplateDetail } from '@docchase/types';
import { Mail } from 'lucide-react';
import { requestUpdateSchema } from '@docchase/validation';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { DatePicker } from '@/components/forms/date-picker';
import { Field, NativeSelect } from '@/components/forms/field';
import { MultiPicker, Picker, type Option } from '@/components/forms/picker';
import { ReminderOffsets } from '@/components/forms/reminder-offsets';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { AUTOMATION_NOTE } from '@/features/emails/automation-note';
import { EmailPreviewDialog } from '@/features/emails/email-preview';
import { PortalPreview } from '@/features/portal/portal-preview';
import { useAction, useApi } from '@/hooks/use-api';
import { useClientOptions, useMembers, useTemplates } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { formatDate, label, plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ChecklistEditor, checklistProblem, fromEditor, newItem, newSection, toEditor, type EditorSection } from './checklist-editor';

interface Draft {
  title: string; assignedUserId: string | null; templateId: string | null; description: string; instructions: string; internalNotes: string; periodStart: string | null; periodEnd: string | null; dueDate: string; priority: Priority;
  reminderOffsets: number[]; escalationOffset: number | null; excludeWeekends: boolean; maxReminders: number;
}
const STEPS = ['Clients', 'Checklist', 'Details', 'Deadline and reminders', 'Preview and send'];

function periodPresets(today: string): Option[] {
  const p = parts(today); const out: Option[] = [];
  const add = (start: string, end: string): void => { out.push({ value: `${start}_${end}`, label: formatPeriod(start, end) }); };
  for (let i = -1; i <= 4; i++) { const s = makeDate(p.year, p.month - i, 1); add(s, monthEnd(s)); }
  const q = Math.floor((p.month - 1) / 3) * 3 + 1;
  for (let i = 0; i <= 2; i++) { const s = makeDate(p.year, q - i * 3, 1); const e = parts(s); add(s, monthEnd(makeDate(e.year, e.month + 2, 1))); }
  for (let i = 0; i <= 1; i++) add(`${p.year - i}-01-01`, `${p.year - i}-12-31`);
  return out;
}
/** One builder for new, bulk and edited requests. */
export function RequestBuilder({ existing }: { existing?: RequestDetail }) {
  const { settings, can } = useSession(); const router = useRouter(); const query = useSearchParams(); const tz = settings?.timezone ?? 'UTC'; const today = dateInTimezone(new Date(), tz);
  const editing = !!existing; const [step, setStep] = useState(editing ? 1 : 0); const [error, setError] = useState<string | null>(null);
  const [clientIds, setClientIds] = useState<string[]>(existing ? [existing.clientId] : query.get('clientId') ? [query.get('clientId')!] : []);
  const last = monthStart(addDays(monthStart(today), -1));
  const [draft, setDraft] = useState<Draft>(() => existing ? { ...existing, periodStart: existing.periodStart, periodEnd: existing.periodEnd } : { title: '', assignedUserId: null, templateId: null, description: '', instructions: '', internalNotes: '', periodStart: last, periodEnd: monthEnd(last), dueDate: addDays(today, 7), priority: 'normal', reminderOffsets: [-3, -1, 0, 2, 5, 10], escalationOffset: 10, excludeWeekends: settings?.excludeWeekends ?? false, maxReminders: settings?.maxReminders ?? 10 });
  const [sections, setSections] = useState<EditorSection[]>(() => (existing ? toEditor(existing.sections, true) : [])); const [titleTouched, setTitleTouched] = useState(editing);
  const set = (p: Partial<Draft>): void => setDraft((d) => ({ ...d, ...p }));
  const members = useMembers(); const templates = useTemplates(); const clients = useClientOptions(); const [known, setKnown] = useState<Option[]>([]);
  useEffect(() => { if (clients.options.length) setKnown((k) => [...k, ...clients.options.filter((o) => !k.some((x) => x.value === o.value))]); }, [clients.options]);
  const rules = useApi<{ clientOffsets: number[]; escalationOffset: number | null }>(editing ? null : '/settings/reminder-rules').data; const ruled = useRef(false);
  useEffect(() => { if (rules && !ruled.current) { ruled.current = true; setDraft((d) => ({ ...d, reminderOffsets: rules.clientOffsets, escalationOffset: rules.escalationOffset })); } }, [rules]);
  useEffect(() => { if (query.get('selection')) { try { const ids = JSON.parse(sessionStorage.getItem('docchase-bulk-clients') ?? '[]') as string[]; setClientIds(ids); } catch { /* nothing selected */ } } }, [query]);
  const pickAll = useAction(async () => { const out: Option[] = []; for (let page = 1; page <= 3; page++) { const r = await api.get<Page<ClientRow>>('/clients', { status: 'active,onboarding', pageSize: 200, page }); out.push(...r.data.map((c) => ({ value: c.id, label: c.companyName, hint: c.clientCode }))); if (page >= r.meta.totalPages) break; } return out.slice(0, 500); }, { onSuccess: (o) => { setKnown((k) => [...k, ...o.filter((x) => !k.some((y) => y.value === x.value))]); setClientIds(o.map((x) => x.value)); } });

  const apply = useAction(async (id: string) => api.get<TemplateDetail>(`/request-templates/${id}`), { onSuccess: (t) => { setSections(toEditor(t.sections, false)); set({ templateId: t.id, description: t.description, instructions: t.instructions, dueDate: addDays(today, Math.max(1, t.defaultDueDays)), reminderOffsets: t.isDefault && rules ? rules.clientOffsets : t.reminderOffsets, ...(titleTouched ? {} : { title: `${formatPeriod(draft.periodStart, draft.periodEnd)} ${t.name}` }) }); } });
  const fromTemplate = query.get('templateId'); const applied = useRef(false);
  useEffect(() => { if (fromTemplate && !applied.current) { applied.current = true; apply.mutate(fromTemplate); } }, [fromTemplate, apply]);

  const setPeriod = (periodStart: string | null, periodEnd: string | null): void => { const t = templates.find((x) => x.value === draft.templateId); set({ periodStart, periodEnd, ...(titleTouched || !t ? {} : { title: `${formatPeriod(periodStart, periodEnd)} ${t.label}` }) }); };
  const payload = () => ({ ...draft, sections: fromEditor(sections) });
  const problem = (s: number): string | null => {
    if (s === 0) return clientIds.length ? null : 'Choose at least one client';
    if (s === 1) return checklistProblem(sections);
    if (s === 2 || s === 3) { const r = requestUpdateSchema.safeParse(payload()); const issue = r.success ? null : r.error.issues.find((i) => (s === 2 ? ['title', 'description', 'instructions', 'internalNotes', 'periodEnd', 'periodStart'] : ['dueDate', 'maxReminders', 'reminderOffsets']).includes(String(i.path[0]))); return issue?.message ?? null; }
    return null;
  };
  const go = (to: number): void => { for (let s = editing ? 1 : 0; s < to; s++) { const p = problem(s); if (p) { setStep(s); setError(p); return; } } setError(null); setStep(to); scrollTo({ top: 0 }); };
  const save = useAction(async (send: boolean) => {
    // After sending one request, its page shows what happened to the email (?emailed=1).
    if (existing) { await api.put(`/requests/${existing.id}`, payload()); if (send) await api.post(`/requests/${existing.id}/send`); return `/requests/${existing.id}${send ? '?emailed=1' : ''}`; }
    if (clientIds.length === 1) return `/requests/${(await api.post<{ id: string }>('/requests', { ...payload(), clientId: clientIds[0], send })).id}${send ? '?emailed=1' : ''}`;
    return `/requests/bulk/${(await api.post<{ id: string }>('/requests/bulk', { ...payload(), clientIds, send })).id}`;
  }, { success: (_o, send) => (send ? 'Request created and sent' : editing ? 'Request saved' : 'Draft saved. No email was sent.'), onSuccess: (href) => router.push(href), onError: (e) => { setError(e.details[0] ? `${e.details[0].path}: ${e.details[0].message}` : e.message); return true; } });
  const isDraft = !existing || existing.status === 'draft'; const count = sections.reduce((n, s) => n + s.items.length, 0);
  const presets = periodPresets(today); const periodKey = draft.periodStart && draft.periodEnd ? `${draft.periodStart}_${draft.periodEnd}` : ''; const custom = !!periodKey && !presets.some((p) => p.value === periodKey);
  if (!can('requests.manage')) return <p>You do not have permission to create requests.</p>;
  return (
    <>
      <PageHeader crumbs={[{ label: 'Document requests', href: '/requests' }, ...(existing ? [{ label: existing.clientName, href: `/requests/${existing.id}` }] : [])]} title={editing ? 'Edit request' : clientIds.length > 1 ? `New request for ${clientIds.length} clients` : 'New document request'} />
      <ol className="mb-5 flex gap-1 overflow-x-auto" aria-label="Steps">{STEPS.map((s, i) => <li key={s} className="flex-1"><button type="button" disabled={editing && i === 0} aria-current={step === i ? 'step' : undefined} onClick={() => go(i)} className={cn('w-full border-t-2 pt-2 text-left text-xs whitespace-nowrap text-muted-foreground sm:text-sm', i <= step ? 'border-primary' : 'border-border', step === i && 'font-medium text-foreground')}>{s}</button></li>)}</ol>
      {error && <p role="alert" className="mb-4 rounded-md bg-destructive/10 px-3 py-2 text-destructive">{error}</p>}
      <div className="max-w-4xl">
        {step === 0 && <Panel title="Who should receive this?" description="Each client gets a separate request with their own link, reminders and progress."><div className="flex flex-wrap items-end gap-2"><Field label="Clients" className="min-w-64 flex-1"><MultiPicker placeholder="Search and select clients" noun="clients" options={[...known.filter((k) => clientIds.includes(k.value) && !clients.options.some((o) => o.value === k.value)), ...clients.options]} onSearch={clients.onSearch} value={clientIds} onChange={setClientIds} /></Field><Button type="button" variant="outline" disabled={pickAll.isPending} onClick={() => pickAll.mutate()}>Select all active clients</Button></div>{clientIds.length > 0 && <ul className="mt-4 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto">{clientIds.map((id) => <li key={id} className="rounded bg-muted px-2 py-1 text-xs">{known.find((k) => k.value === id)?.label ?? 'Selected client'}</li>)}</ul>}</Panel>}
        {step === 1 && (
          <Panel title="Which documents do you need?" description={editing && !isDraft ? 'The client already has this request. Documents with uploads cannot be removed.' : 'Start from a template, then adjust anything. Changes here never affect the template.'}>
            <div className="mb-5 flex flex-wrap items-end gap-2">{!(editing && !isDraft) && <Field label="Template" className="min-w-64 flex-1 sm:max-w-sm"><Picker options={templates} placeholder="Choose a template" value={draft.templateId} onChange={(v) => v && apply.mutate(v)} /></Field>}{!sections.length && <Button type="button" variant="outline" onClick={() => setSections([{ ...newSection(), items: [newItem(settings?.defaultMaxFileSizeMb)] }])}>Start from scratch</Button>}</div>
            <ChecklistEditor value={sections} onChange={setSections} showPeriod maxMb={settings?.defaultMaxFileSizeMb ?? 25} />
          </Panel>
        )}
        {step === 2 && (
          <Panel title="Details"><div className="grid gap-4 sm:grid-cols-2">
            <Field label="Accounting period"><NativeSelect value={custom ? 'custom' : periodKey} onChange={(e) => { if (e.target.value === 'custom') return; const [a, b] = e.target.value.split('_'); setPeriod(a || null, b || null); }} placeholder="No period" options={[...presets, ...(custom ? [{ value: 'custom', label: `Custom: ${formatPeriod(draft.periodStart, draft.periodEnd)}` }] : [])]} /></Field>
            <Field label="Assigned accountant" hint="Uses the client's accountant when empty"><Picker clearable options={members} placeholder="Client's accountant" value={draft.assignedUserId} onChange={(v) => set({ assignedUserId: v })} /></Field>
            <Field label="Period starts"><DatePicker clearable value={draft.periodStart} onChange={(v) => setPeriod(v, v && draft.periodEnd && draft.periodEnd < v ? monthEnd(v) : draft.periodEnd)} /></Field><Field label="Period ends"><DatePicker clearable value={draft.periodEnd} onChange={(v) => setPeriod(draft.periodStart, v)} /></Field>
            <Field label="Request title" className="sm:col-span-2"><Input value={draft.title} onChange={(e) => { setTitleTouched(true); set({ title: e.target.value }); }} /></Field>
            <Field label="Description" optional className="sm:col-span-2"><Input value={draft.description} onChange={(e) => set({ description: e.target.value })} /></Field>
            <Field label="Instructions for the client" optional className="sm:col-span-2"><Textarea rows={3} value={draft.instructions} onChange={(e) => set({ instructions: e.target.value })} /></Field>
            <Field label="Internal notes" optional hint="Only your team sees these" className="sm:col-span-2"><Textarea rows={2} value={draft.internalNotes} onChange={(e) => set({ internalNotes: e.target.value })} /></Field>
          </div></Panel>
        )}
        {step === 3 && (
          <Panel title="Deadline and reminders" description={`Reminders go out at ${settings?.reminderHour ?? 9}:00 (${tz}) and only mention documents that are still missing.`}><div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Due date"><DatePicker value={draft.dueDate} onChange={(v) => v && set({ dueDate: v })} /></Field><Field label="Priority"><NativeSelect value={draft.priority} onChange={(e) => set({ priority: e.target.value as Priority })} options={PRIORITIES.map((p) => ({ value: p, label: label(p) }))} /></Field></div>
            {draft.dueDate < today && <p className="text-warning">This date is in the past, so the request will be overdue as soon as it is sent.</p>}
            <div><p className="mb-1.5 font-medium">Automatic reminders</p><p className="mb-2 text-xs text-muted-foreground">{AUTOMATION_NOTE}</p><ReminderOffsets value={draft.reminderOffsets} onChange={(reminderOffsets) => set({ reminderOffsets })} /></div>
            <div className="grid gap-4 sm:grid-cols-2"><Field label="Tell the accountant when still missing" hint="Days after the deadline. Leave empty to turn off."><Input type="number" min={0} max={120} value={draft.escalationOffset ?? ''} onChange={(e) => set({ escalationOffset: e.target.value === '' ? null : Number(e.target.value) })} /></Field><Field label="Most reminders per request"><Input type="number" min={0} max={50} value={draft.maxReminders} onChange={(e) => set({ maxReminders: Number(e.target.value) })} /></Field></div>
            <label className="flex items-center gap-2"><Switch checked={draft.excludeWeekends} onCheckedChange={(excludeWeekends) => set({ excludeWeekends })} />Move weekend reminders to a working day</label>
          </div></Panel>
        )}
        {step === 4 && <div className="grid gap-4 lg:grid-cols-[1fr_20rem]"><PortalPreview title={draft.title} instructions={draft.instructions} description={draft.description} dueDate={draft.dueDate} periodStart={draft.periodStart} periodEnd={draft.periodEnd} sections={sections} /><Panel title="Summary" className="self-start"><dl className="space-y-2.5">{([['Clients', editing ? existing.clientName : plural(clientIds.length, 'client')], ['Documents', `${plural(count, 'document')}, ${sections.reduce((n, s) => n + s.items.filter((i) => i.isRequired).length, 0)} required`], ['Period', formatPeriod(draft.periodStart, draft.periodEnd)], ['Due', formatDate(draft.dueDate)], ['Reminders', plural(draft.reminderOffsets.length, 'reminder')]] as const).map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}</dl>{isDraft && <EmailRecipients clientIds={clientIds} />}</Panel></div>}
        <div className="mt-5 flex flex-wrap justify-between gap-2">
          <Button type="button" variant="ghost" onClick={() => (step > (editing ? 1 : 0) ? go(step - 1) : router.back())}>{step > (editing ? 1 : 0) ? 'Back' : 'Cancel'}</Button>
          <div className="flex gap-2">
            {(step === 4 || editing) && <Button type="button" variant={isDraft ? 'outline' : 'default'} disabled={save.isPending} onClick={() => { const p = [1, 2, 3].map(problem).find(Boolean); if (p) setError(p); else save.mutate(false); }}>{isDraft ? 'Save as draft' : 'Save changes'}</Button>}
            {step < 4 ? <Button type="button" variant={editing && !isDraft ? 'outline' : 'default'} onClick={() => go(step + 1)}>Continue</Button> : isDraft && <Button type="button" disabled={save.isPending} onClick={() => save.mutate(true)}>{save.isPending ? 'Sending…' : clientIds.length > 1 ? `Send to ${clientIds.length} clients` : 'Send request'}</Button>}
          </div>
        </div>
      </div>
    </>
  );
}
/** Who the document request email goes to: every contact with portal access (contract §13). */
function EmailRecipients({ clientIds }: { clientIds: string[] }) {
  const one = clientIds.length === 1 ? clientIds[0]! : null; const [preview, setPreview] = useState(false);
  const contacts = useApi<Contact[]>(one ? `/clients/${one}/contacts` : null); const to = (Array.isArray(contacts.data) ? contacts.data : []).filter((c) => c.canAccessPortal);
  const list = to.map((c) => `${c.name} <${c.email}>`).join(', ');
  return (
    <div className="mt-4 border-t pt-3">
      <p className="text-xs text-muted-foreground">Email on sending</p>
      {!one ? <p className="text-sm">Each client&apos;s contacts with portal access</p> : !contacts.data ? <p className="text-sm text-muted-foreground">Loading contacts…</p> : to.length ? <ul className="text-sm">{to.map((c) => <li key={c.id} className="break-all">{c.name} &lt;{c.email}&gt;</li>)}</ul> : <p className="text-sm text-warning">No contact has portal access, so no email will be sent. The request can still be created.</p>}
      <Button type="button" size="xs" variant="outline" className="mt-2" onClick={() => setPreview(true)}><Mail />Preview email</Button>
      <EmailPreviewDialog type="document_request" open={preview} onOpenChange={setPreview} recipients={one ? (list || 'No contact with portal access') : 'Each client’s contacts with portal access'} />
    </div>
  );
}
export function EditRequest({ id }: { id: string }) { const q = useApi<RequestDetail>(`/requests/${id}`); return <Load query={q}>{(r) => <RequestBuilder key={r.id} existing={r} />}</Load>; }
