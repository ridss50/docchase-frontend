'use client';
import type { ClientDetail, Contact, EmailLog, Note, Page, Recurring, RequestRow } from '@docchase/types';
import { zodResolver } from '@hookform/resolvers/zod';
import { contactSchema } from '@docchase/validation';
import { MONTH_NAMES, type Frequency } from '@docchase/shared';
import { MoreHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Confirm } from '@/components/common/confirm';
import { Facts, Meter, PageHeader, Panel } from '@/components/common/page';
import { EmptyState, Load } from '@/components/common/states';
import { StatusBadge, Tag } from '@/components/common/status';
import { Timeline } from '@/components/common/timeline';
import { Field } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { DocumentsBrowser } from '@/features/documents/documents-page';
import { AutomationHistory } from '@/features/automation/automation-history';
import { EmailHistory } from '@/features/emails/email-history';
import { EmailStatusBadge } from '@/features/emails/email-status';
import { RequestTable } from '@/features/requests/request-table';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { ago, dateTime, dayOf, formatDate, label } from '@/lib/format';
import { ClientSheet } from './client-form';

function ContactDialog({ clientId, contact, onClose }: { clientId: string; contact: Contact | null; onClose: () => void }) {
  const form = useForm<z.input<typeof contactSchema>, unknown, z.output<typeof contactSchema>>({ resolver: zodResolver(contactSchema), defaultValues: contact ?? { name: '', email: '', phone: '', title: '', isPrimary: false, canAccessPortal: true } });
  const save = useAction((v: z.output<typeof contactSchema>) => (contact ? api.patch(`/clients/${clientId}/contacts/${contact.id}`, v) : api.post(`/clients/${clientId}/contacts`, v)), { success: 'Contact saved', onSuccess: onClose });
  const e = form.formState.errors; const blank = { setValueAs: (v: string | null) => v ?? '' };
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><form noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-4"><DialogHeader><DialogTitle>{contact ? 'Edit contact' : 'Add contact'}</DialogTitle><DialogDescription>Every contact gets a separate secure link.</DialogDescription></DialogHeader><Field label="Name" error={e.name?.message}><Input {...form.register('name')} /></Field><Field label="Email" error={e.email?.message}><Input type="email" {...form.register('email')} /></Field><div className="grid gap-4 sm:grid-cols-2"><Field label="Phone" optional><Input {...form.register('phone', blank)} /></Field><Field label="Role" optional><Input {...form.register('title', blank)} /></Field></div><label className="flex items-center gap-2"><Checkbox defaultChecked={contact?.canAccessPortal ?? true} onCheckedChange={(c) => form.setValue('canAccessPortal', c === true)} />Receives requests and can use the portal</label><label className="flex items-center gap-2"><Checkbox defaultChecked={contact?.isPrimary ?? false} disabled={!!contact?.isPrimary} onCheckedChange={(c) => form.setValue('isPrimary', c === true)} />Primary contact</label><DialogFooter><Button disabled={save.isPending}>Save contact</Button></DialogFooter></form></DialogContent></Dialog>;
}
function Contacts({ clientId }: { clientId: string }) {
  const query = useApi<Contact[]>(`/clients/${clientId}/contacts`); const { can } = useSession(); const [edit, setEdit] = useState<Contact | null | 'new'>(null); const [remove, setRemove] = useState<Contact | null>(null); const del = useAction((id: string) => api.delete(`/clients/${clientId}/contacts/${id}`), { success: 'Contact removed' });
  return <Panel title="Contacts" action={can('clients.manage', 'requests.manage') && <Button size="sm" variant="outline" onClick={() => setEdit('new')}>Add contact</Button>}><Load query={query}>{(list) => <ul className="divide-y">{list.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5"><div className="min-w-0 flex-1"><p className="font-medium">{c.name}{c.title && <span className="font-normal text-muted-foreground">, {c.title}</span>}</p><p className="text-muted-foreground">{c.email}{c.phone && `, ${c.phone}`}</p></div>{c.isPrimary && <Tag tone="accent">Primary</Tag>}<Tag tone={c.canAccessPortal ? 'success' : 'neutral'}>{c.canAccessPortal ? 'Portal access' : 'No portal access'}</Tag>{can('clients.manage', 'requests.manage') && <Button size="sm" variant="ghost" onClick={() => setEdit(c)}>Edit</Button>}{can('clients.manage') && !c.isPrimary && <Button size="sm" variant="ghost" onClick={() => setRemove(c)}>Remove</Button>}</li>)}</ul>}</Load>{edit && <ContactDialog clientId={clientId} contact={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}<Confirm open={!!remove} onOpenChange={(o) => !o && setRemove(null)} title={`Remove ${remove?.name}?`} description="Their secure links stop working immediately. Documents they uploaded stay in place." action="Remove contact" destructive onConfirm={() => del.mutateAsync(remove!.id)} /></Panel>;
}
function Notes({ clientId }: { clientId: string }) {
  const { user } = useSession(); const query = useApi<Note[]>(`/clients/${clientId}/notes`); const [body, setBody] = useState(''); const [edit, setEdit] = useState<{ id: string; body: string } | null>(null);
  const add = useAction(() => api.post(`/clients/${clientId}/notes`, { body }), { onSuccess: () => setBody('') }); const save = useAction(() => api.patch(`/clients/${clientId}/notes/${edit!.id}`, { body: edit!.body }), { onSuccess: () => setEdit(null) }); const del = useAction((id: string) => api.delete(`/clients/${clientId}/notes/${id}`), { success: 'Note deleted' });
  return <Panel title="Internal notes" description="Only your team can see these"><form className="mb-4 space-y-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) add.mutate(); }}><Textarea aria-label="New note" rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a note" /><Button size="sm" disabled={!body.trim() || add.isPending}>Add note</Button></form><Load query={query}>{(list) => list.length ? <ul className="divide-y">{list.map((n) => <li key={n.id} className="py-3">{edit?.id === n.id ? <div className="space-y-2"><Textarea aria-label="Edit note" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /><Button size="sm" onClick={() => save.mutate()}>Save</Button> <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Discard</Button></div> : <><p className="whitespace-pre-line">{n.body}</p><p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">{n.authorName}, {ago(n.createdAt)}{n.authorId === user.id && <><button type="button" className="hover:text-foreground" onClick={() => setEdit({ id: n.id, body: n.body })}>Edit</button><button type="button" className="hover:text-foreground" onClick={() => del.mutate(n.id)}>Delete</button></>}</p></>}</li>)}</ul> : <p className="text-muted-foreground">No notes yet</p>}</Load></Panel>;
}
export const FREQUENCY: Record<Frequency, string> = { weekly: 'Weekly', monthly: 'Monthly', quarterly: 'Quarterly', half_yearly: 'Half-yearly', annually: 'Annually' };
function ClientRecurring({ clientId }: { clientId: string }) {
  const query = useApi<Page<Recurring>>('/recurring-requests', { clientId, pageSize: 100 });
  return <Panel title="Recurring requests" action={<Button size="sm" variant="outline" asChild><Link href={`/recurring?new=1&clientId=${clientId}`}>Add schedule</Link></Button>}><Load query={query}>{(p) => p.data.length ? <ul className="divide-y">{p.data.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-3 py-2.5"><Link href={`/recurring?open=${r.id}`} className="min-w-0 flex-1 font-medium hover:underline">{r.name}<span className="block text-xs font-normal text-muted-foreground">{r.templateName}, {FREQUENCY[r.frequency].toLowerCase()}</span></Link><span className="text-muted-foreground">{r.nextRunOn ? `Next ${formatDate(r.nextRunOn)}` : 'No upcoming run'}</span><StatusBadge status={r.status} /></li>)}</ul> : <p className="py-4 text-center text-muted-foreground">This client is not part of a schedule</p>}</Load></Panel>;
}
export function ClientDetailPage({ id }: { id: string }) {
  const query = useApi<ClientDetail>(`/clients/${id}`); return <Load query={query}>{(c) => <Detail c={c} />}</Load>;
}
function Detail({ c }: { c: ClientDetail }) {
  const { can } = useSession(); const url = useUrlState(); const [edit, setEdit] = useState(false); const [archive, setArchive] = useState(false); const archived = c.status === 'archived'; const tab = url.get('tab') || 'overview';
  const open = useApi<Page<RequestRow>>(tab === 'overview' ? '/requests' : null, { clientId: c.id, open: true, sort: 'dueDate', pageSize: 5 }); const mails = useApi<Page<EmailLog>>(tab === 'overview' ? '/email-logs' : null, { clientId: c.id, pageSize: 5 });
  const toggle = useAction(() => api.post(`/clients/bulk/${archived ? 'restore' : 'archive'}`, { ids: [c.id] }), { success: archived ? 'Client restored' : 'Client archived' });
  const { sort, order, page, pageSize } = url.all; const listing = { sort, order, page, pageSize };
  return (
    <>
      <PageHeader crumbs={[{ label: 'Clients', href: '/clients' }]} title={c.companyName} meta={<><StatusBadge status={c.status} />{c.tags.map((t) => <Tag key={t}>{t}</Tag>)}</>} description={`${c.clientCode}, ${c.contactPerson}`} actions={<>
        {can('requests.manage') && !archived && <Button asChild><Link href={`/requests/new?clientId=${c.id}`}>New request</Link></Button>}
        {can('clients.manage') && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{!archived && <DropdownMenuItem onSelect={() => setEdit(true)}>Edit client</DropdownMenuItem>}<DropdownMenuItem onSelect={() => (archived ? toggle.mutate() : setArchive(true))}>{archived ? 'Restore client' : 'Archive client'}</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
      </>} />
      <Tabs value={tab} onValueChange={(t) => url.set({ tab: t === 'overview' ? null : t, sort: null, order: null, pageSize: null, search: null, deliveryStatus: null, type: null, status: null, from: null, to: null })}>
        <TabsList className="max-w-full justify-start overflow-x-auto">{[['overview', 'Overview'], ['requests', 'Document requests'], ['documents', 'Documents'], ['recurring', 'Recurring requests'], ['contacts', 'Contacts'], ['emails', 'Emails'], ...(can('reminders.manage', 'automation.manage') ? [['automation', 'Automation']] : []), ['notes', 'Notes'], ['activity', 'Activity'], ['settings', 'Settings']].map(([v, l]) => <TabsTrigger key={v} value={v!}>{l}</TabsTrigger>)}</TabsList>
        <TabsContent value="overview" className="mt-3 space-y-4">
          <section aria-label="Key figures" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4">{([['Outstanding requests', c.openRequests, c.overdueRequests ? `${c.overdueRequests} overdue` : 'None overdue'], ['Missing documents', c.missingDocuments, c.rejectedDocuments ? `${c.rejectedDocuments} rejected` : 'None rejected'], ['Next deadline', formatDate(c.nextDeadline), c.nextDeadline ? '' : 'Nothing is due'], ['Last submission', c.lastSubmissionAt ? dayOf(c.lastSubmissionAt) : '—', c.lastSubmissionAt ? ago(c.lastSubmissionAt) : 'No uploads yet']] as const).map(([k, v, s]) => <div key={k} className="bg-card px-4 py-3"><p className="text-muted-foreground">{k}</p><p className="mt-0.5 text-xl font-semibold tracking-tight">{v}</p><p className="text-xs text-muted-foreground">{s}</p></div>)}</section>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="space-y-4">
              <Panel title="Open requests" action={<button type="button" className="text-xs font-medium text-link hover:underline" onClick={() => url.set({ tab: 'requests' })}>View all</button>}><div className="mb-3"><Meter value={c.submissionPercent} label="Completion of open requests" /></div><Load query={open}>{(p) => p.data.length ? <ul className="divide-y">{p.data.map((r) => <li key={r.id}><Link href={`/requests/${r.id}`} className="flex flex-wrap items-center gap-3 py-2.5 hover:underline"><span className="min-w-0 flex-1 truncate font-medium">{r.title}</span><span className="text-xs text-muted-foreground">{r.missingCount} missing, due {formatDate(r.dueDate)}</span><StatusBadge status={r.status} /></Link></li>)}</ul> : <EmptyState className="py-6" title="Nothing is outstanding">{c.completedRequests} requests completed so far.</EmptyState>}</Load></Panel>
              <Panel title="Recent communication" action={<button type="button" className="text-xs font-medium text-link hover:underline" onClick={() => url.set({ tab: 'emails' })}>View all</button>}><Load query={mails}>{(p) => p.data.length ? <ul className="divide-y">{p.data.map((m) => <li key={m.id} className="flex items-center gap-3 py-2"><span className="min-w-0 flex-1 truncate">{m.subject}</span><span className="text-xs text-muted-foreground">{dateTime(m.createdAt)}</span><EmailStatusBadge status={m.deliveryStatus} /></li>)}</ul> : <p className="py-3 text-muted-foreground">No emails sent yet</p>}</Load></Panel>
            </div>
            <Panel title="Client information"><Facts items={[['Contact', c.contactPerson], ['Email', c.email], ['Phone', c.phone], ['Accountant', c.assignedUserName ?? 'Unassigned'], ['Business type', c.businessType], ['Industry', c.industry], ['Country', c.country], ['Currency', c.currency], ['Address', c.address], ['Tax ID', c.taxId], ['Financial year', `Starts in ${MONTH_NAMES[c.financialYearStartMonth - 1]}`], ['Client since', dayOf(c.createdAt)]]} /></Panel>
          </div>
        </TabsContent>
        <TabsContent value="requests" className="mt-3"><RequestTable withClient={false} params={{ clientId: c.id, ...listing }} empty={<EmptyState title="No requests for this client yet" />} /></TabsContent>
        <TabsContent value="documents" className="mt-3"><DocumentsBrowser clientId={c.id} /></TabsContent>
        <TabsContent value="recurring" className="mt-3"><ClientRecurring clientId={c.id} /></TabsContent>
        <TabsContent value="contacts" className="mt-3"><Contacts clientId={c.id} /></TabsContent>
        <TabsContent value="emails" className="mt-3">{tab === 'emails' && <EmailHistory scope={{ clientId: c.id }} empty={<EmptyState title="No emails to this client yet" />} />}</TabsContent>
        <TabsContent value="automation" className="mt-3">{tab === 'automation' && can('reminders.manage', 'automation.manage') && <><p className="mb-3 text-sm text-muted-foreground">Reminders and recurring requests for this client. Schedules are under Recurring requests; failed emails under Emails.</p><AutomationHistory scope={{ clientId: c.id }} /></>}</TabsContent>
        <TabsContent value="notes" className="mt-3"><Notes clientId={c.id} /></TabsContent>
        <TabsContent value="activity" className="mt-3"><Panel><Timeline clientId={c.id} /></Panel></TabsContent>
        <TabsContent value="settings" className="mt-3"><Panel title="Client settings"><Facts items={[['Status', label(c.status)], ['Accountant', c.assignedUserName ?? 'Unassigned'], ['Currency', c.currency], ['Tags', c.tags.join(', ')]]} />{can('clients.manage') ? <div className="mt-4 flex gap-2">{!archived && <Button variant="outline" onClick={() => setEdit(true)}>Edit settings</Button>}<Button variant="outline" onClick={() => (archived ? toggle.mutate() : setArchive(true))}>{archived ? 'Restore client' : 'Archive client'}</Button></div> : <p className="mt-4 text-muted-foreground">Ask an admin to change these settings.</p>}</Panel></TabsContent>
      </Tabs>
      <ClientSheet open={edit} onOpenChange={setEdit} client={c} />
      <Confirm open={archive} onOpenChange={setArchive} title={`Archive ${c.companyName}?`} description="All documents and history are kept. Recurring requests skip this client until you restore it." action="Archive" onConfirm={() => toggle.mutateAsync()} />
    </>
  );
}
