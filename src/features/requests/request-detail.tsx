'use client';
import { OPEN_REQUEST_STATUSES, REJECTION_REASONS, addDays, type RejectionReason } from '@docchase/shared';
import type { Comment, RequestDetail, RequestItem } from '@docchase/types';
import { AlertTriangle, Bell, Copy, Download, FileText, Link2, Mail, MoreHorizontal, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { CommentList, StaffCommentForm } from '@/components/common/comments';
import { Confirm, type ConfirmProps } from '@/components/common/confirm';
import { Facts, Meter, PageHeader, Panel } from '@/components/common/page';
import { EmptyState, Load } from '@/components/common/states';
import { Overdue, StatusBadge, Tag } from '@/components/common/status';
import { Timeline } from '@/components/common/timeline';
import { DatePicker } from '@/components/forms/date-picker';
import { offsetLabel } from '@/components/forms/reminder-offsets';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { checkFile, saveFile } from '@/lib/files';
import { ago, bytes, dateTime, formatDate, formatPeriod, label, plural } from '@/lib/format';
import { AutomationNotice } from '@/features/automation/automation-status';
import { ReminderDialog, ResendLinkDialog, useBlockedAddresses } from '@/features/emails/email-actions';
import type { ReminderHistoryItem } from '@/features/emails/email-api';
import { EmailHistory } from '@/features/emails/email-history';
import { EmailOutcome } from '@/features/emails/email-outcome';
import { PortalPreview } from '@/features/portal/portal-preview';

function Item({ item, request, open }: { item: RequestItem; request: RequestDetail; open: boolean }) {
  const { can } = useSession(); const file = useRef<HTMLInputElement>(null);
  const upload = useAction((f: File) => api.upload(`/documents/requests/${request.id}/items/${item.id}`, f), { success: 'Document uploaded' });
  const waive = useAction((waived: boolean) => api.post(`/requests/${request.id}/items/${item.id}/waive`, { waived }), { success: (_o, w) => (w ? `${item.name} is no longer needed` : `${item.name} is required again`) });
  const missing = item.status === 'pending' || item.status === 'rejected';
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="min-w-0 flex-1 basis-36"><p className="font-medium">{item.name}{!item.isRequired && <span className="font-normal text-muted-foreground"> (optional)</span>}</p>{item.categoryName && <p className="text-xs text-muted-foreground">{item.categoryName}{item.minFiles > 1 && `, at least ${item.minFiles} files`}</p>}</div>
        <StatusBadge status={item.status} />
        {open && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{can('documents.manage') && item.status !== 'not_applicable' && item.status !== 'approved' && <DropdownMenuItem onSelect={() => file.current?.click()}><Upload />Upload for the client</DropdownMenuItem>}{can('documents.review') && <DropdownMenuItem onSelect={() => waive.mutate(item.status !== 'not_applicable')}>{item.status === 'not_applicable' ? 'Make required again' : 'Mark as not applicable'}</DropdownMenuItem>}{item.exampleFilename && <DropdownMenuItem onSelect={() => void saveFile(`/uploads/examples/request-items/${item.id}`)}>Download example</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu>}
        <input ref={file} type="file" hidden accept={item.acceptedFormats.map((f) => `.${f}`).join(',')} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const invalid = checkFile(f, { formats: item.acceptedFormats, maxMb: item.maxFileSizeMb }); if (invalid) toast.error(invalid); else upload.mutate(f); }} />
      </div>
      {item.unavailableAt && missing && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-warning/10 px-3 py-2"><AlertTriangle className="size-4 text-warning" /><span className="flex-1">The client says this is unavailable: “{item.unavailableReason}”</span>{can('documents.review') && open && <Button size="xs" variant="outline" disabled={waive.isPending} onClick={() => waive.mutate(true)}>Waive</Button>}</div>}
      {item.documents.length > 0 && <ul className="mt-2 space-y-1">{item.documents.map((d) => <li key={d.id}><Link href={`/review/${d.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-3 py-2 hover:bg-accent"><FileText className="size-4 text-muted-foreground" /><span className="min-w-0 flex-1 basis-40 truncate">{d.originalFilename}</span>{d.currentVersion > 1 && <Tag>Version {d.currentVersion}</Tag>}{['warning', 'failed', 'manual_review'].includes(d.validationStatus) && <StatusBadge status={d.validationStatus} />}<span className="text-xs text-muted-foreground">{bytes(d.sizeBytes)}, {ago(d.uploadedAt)}</span>{d.status !== item.status && <StatusBadge status={d.status} />}{d.rejectionReason && <span className="w-full text-xs text-destructive">{REJECTION_REASONS[d.rejectionReason as RejectionReason]}{d.rejectionInstructions && `: ${d.rejectionInstructions}`}</span>}</Link></li>)}</ul>}
    </li>
  );
}
function Access({ request, open }: { request: RequestDetail; open: boolean }) {
  const { can } = useSession(); const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null); const [confirm, setConfirm] = useState(false);
  const create = useAction((recipientId: string) => api.post<{ url: string; expiresAt: string }>(`/requests/${request.id}/links`, { recipientId }), { onSuccess: setLink });
  const [resend, setResend] = useState<RequestDetail['recipients'][number] | null>(null); const blocked = useBlockedAddresses(request.id);
  const revoke = useAction(() => api.post(`/requests/${request.id}/links/revoke`), { success: 'All links are turned off' });
  return (
    <Panel title="Client access" action={open && can('requests.manage') && request.recipients.some((r) => r.activeLinks) && <Button size="xs" variant="ghost" onClick={() => setConfirm(true)}>Revoke links</Button>}>
      {!request.recipients.length && <p className="text-warning">No contact of this client can use the portal.</p>}
      <ul className="space-y-3">{request.recipients.map((r) => <li key={r.id}><p className="font-medium">{r.name}</p><p className="truncate text-xs text-muted-foreground">{r.email}</p>{blocked.has(r.email.toLowerCase()) && <p className="text-xs text-destructive">Blocked address: emails to it bounced or were marked as spam</p>}<p className="text-xs text-muted-foreground">{r.activeLinks ? 'Link active' : 'No active link'}{r.lastAccessAt && `, last opened ${ago(r.lastAccessAt)}`}</p>{open && can('requests.manage') && <div className="mt-1.5 flex gap-1.5"><Button size="xs" variant="outline" disabled={create.isPending} onClick={() => create.mutate(r.id)}><Link2 />Get link</Button><Button size="xs" variant="outline" onClick={() => setResend(r)}><Mail />Email new link</Button></div>}</li>)}</ul>
      <Dialog open={!!link} onOpenChange={(o) => !o && setLink(null)}><DialogContent><DialogHeader><DialogTitle>Secure link</DialogTitle><DialogDescription>Anyone with this link can open this request until {link && dateTime(link.expiresAt)}. It is shown only once.</DialogDescription></DialogHeader><div className="flex gap-2"><Input readOnly aria-label="Secure link" value={link?.url ?? ''} onFocus={(e) => e.target.select()} /><Button onClick={() => void navigator.clipboard.writeText(link!.url).then(() => toast.success('Link copied'))}><Copy />Copy</Button></div></DialogContent></Dialog>
      <ResendLinkDialog request={request} recipient={resend} onClose={() => setResend(null)} />
      <Confirm open={confirm} onOpenChange={setConfirm} title="Revoke all links?" description="Every link and open portal session for this request stops working immediately. You can send a new link later." action="Revoke links" destructive onConfirm={() => revoke.mutateAsync()} />
    </Panel>
  );
}
function Reminders({ request, open }: { request: RequestDetail; open: boolean }) {
  const query = useApi<ReminderHistoryItem[]>(`/reminders/${request.id}/history`); const { can } = useSession();
  const pause = useAction(() => api.post(`/reminders/${request.id}/${request.remindersPaused ? 'resume' : 'pause'}`), { success: request.remindersPaused ? 'Reminders resumed' : 'Reminders paused' });
  const list = query.data ?? []; const client = list.filter((h) => h.audience === 'client');
  const nextAt = client.find((h) => h.status === 'scheduled')?.scheduledFor; const done = client.filter((h) => h.status === 'sent' || h.status === 'queued'); const last = done.at(-1);
  return <Panel title="Reminders" action={open && can('reminders.manage') && <Button size="xs" variant="ghost" disabled={pause.isPending} onClick={() => pause.mutate()}>{request.remindersPaused ? 'Resume' : 'Pause'}</Button>}>
    {request.remindersPaused ? <p className="mb-2 text-warning">Automatic reminders are paused for this request. Manual reminders still work.</p> : open && <AutomationNotice className="mb-2" />}
    {query.data && <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm"><dt className="text-muted-foreground">Next</dt><dd>{open && nextAt ? dateTime(nextAt) : 'None planned'}</dd><dt className="text-muted-foreground">Last sent</dt><dd>{last ? dateTime(last.processedAt ?? last.scheduledFor) : 'None yet'}</dd><dt className="text-muted-foreground">Sent</dt><dd>{plural(done.length, 'reminder')}, automatic ones limited to {request.maxReminders}</dd></dl>}
    {(request.recurringRequestId || can('reminders.manage', 'automation.manage')) && <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">{request.recurringRequestId && <Link href={`/recurring?open=${request.recurringRequestId}`} className="font-medium text-link hover:underline">Recurring schedule</Link>}{can('reminders.manage', 'automation.manage') && <Link href={`/automation?requestId=${request.id}`} className="font-medium text-link hover:underline">Automation history</Link>}<Link href={`/emails?requestId=${request.id}`} className="font-medium text-link hover:underline">Email history</Link></div>}
    <Load query={query}>{(list) => list.length ? <ul className="space-y-2">{list.map((r) => <li key={r.id} className="flex items-start justify-between gap-2"><span><span className="block">{r.kind === 'manual' ? 'Sent by hand' : r.audience === 'accountant' ? 'Escalation to accountant' : offsetLabel(r.offsetDays ?? 0)}</span><span className="text-xs text-muted-foreground">{r.note ?? dateTime(r.processedAt ?? r.scheduledFor)}</span></span><StatusBadge status={r.status} /></li>)}</ul> : <p className="text-muted-foreground">Nothing scheduled</p>}</Load></Panel>;
}
export function RequestDetailPage({ id }: { id: string }) {
  const query = useApi<RequestDetail>(`/requests/${id}`, undefined, { refetchInterval: 15_000 });
  return <Load query={query}>{(r) => <Detail r={r} />}</Load>;
}
function Detail({ r }: { r: RequestDetail }) {
  const { can } = useSession(); const router = useRouter(); const url = useUrlState(); const open = OPEN_REQUEST_STATUSES.includes(r.status); const draft = r.status === 'draft'; const manage = can('requests.manage');
  const comments = useApi<Comment[]>(`/requests/${r.id}/comments`); const [dialog, setDialog] = useState<Omit<ConfirmProps, 'open' | 'onOpenChange'> | null>(null); const [extend, setExtend] = useState<string | null>(null); const [preview, setPreview] = useState(false);
  const post = useAction(({ path, body }: { path: string; body?: object; message: string }) => api.post(`/requests/${r.id}/${path}`, body), { success: (_o, i) => i.message });
  const [remind, setRemind] = useState(false);
  const duplicate = useAction(() => api.post<{ id: string }>(`/requests/${r.id}/duplicate`), { success: 'Draft copy created', onSuccess: (o) => router.push(`/requests/${o.id}`) });
  const act = (path: string, message: string) => (reason: string): Promise<unknown> => post.mutateAsync({ path, message, body: { reason } });
  const hasDocs = r.sections.some((s) => s.items.some((i) => i.documents.length)); const ready = open && r.missingCount === 0 && r.approvedCount === r.requiredTotal;
  return (
    <>
      <PageHeader crumbs={[{ label: 'Document requests', href: '/requests' }, { label: r.clientName, href: `/clients/${r.clientId}` }]} title={r.title} meta={<><StatusBadge status={r.status} />{r.isOverdue && <Overdue />}{r.archivedAt && <Tag>Archived</Tag>}</>} actions={<>
        {draft && manage && <><Button variant="outline" asChild><Link href={`/requests/${r.id}/edit`}>Edit</Link></Button><Button disabled={post.isPending} onClick={() => void post.mutateAsync({ path: 'send', message: 'Request sent to the client' }).then(() => url.set({ emailed: 1 }, true)).catch(() => undefined)}>Send to client</Button></>}
        {open && can('reminders.manage') && r.missingCount > 0 && <Button variant="outline" onClick={() => setRemind(true)}><Bell />Send reminder</Button>}
        {ready && can('documents.review') && <Button onClick={() => post.mutate({ path: 'complete', message: 'Request completed' })}>Mark complete</Button>}
        {r.status === 'completed' && can('requests.reopen') && <Button variant="outline" onClick={() => setDialog({ title: 'Reopen this request?', description: 'The client can upload again and reminders restart. The reason is recorded in the activity log.', action: 'Reopen', reasonLabel: 'Reason', onConfirm: act('reopen', 'Request reopened') })}>Reopen</Button>}
        {hasDocs && <Button variant="outline" onClick={() => void saveFile(`/requests/${r.id}/download`)}><Download />Download all</Button>}
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setPreview(true)}>Preview client portal</DropdownMenuItem>
          {manage && <>{open && <DropdownMenuItem onSelect={() => router.push(`/requests/${r.id}/edit`)}>Edit request</DropdownMenuItem>}{open && <DropdownMenuItem onSelect={() => setExtend(addDays(r.dueDate, 7))}>Change deadline</DropdownMenuItem>}<DropdownMenuItem onSelect={() => duplicate.mutate()}>Duplicate</DropdownMenuItem><DropdownMenuSeparator />
            {(open || draft) && <DropdownMenuItem variant="destructive" onSelect={() => setDialog({ title: 'Cancel this request?', description: 'The client loses access immediately and all reminders stop. Uploaded documents are kept.', action: 'Cancel request', destructive: true, reasonLabel: 'Reason', onConfirm: act('cancel', 'Request cancelled') })}>Cancel request</DropdownMenuItem>}
            {!open && <DropdownMenuItem onSelect={() => post.mutate(r.archivedAt ? { path: 'restore', message: 'Request restored' } : { path: 'archive', message: 'Request archived' })}>{r.archivedAt ? 'Restore from archive' : 'Archive'}</DropdownMenuItem>}</>}
        </DropdownMenuContent></DropdownMenu>
      </>} />
      {url.get('emailed') && !draft && <EmailOutcome request={r} onDismiss={() => url.set({ emailed: null }, true)} />}
      <Tabs value={url.get('tab') || 'documents'} onValueChange={(tab) => url.set({ tab: tab === 'documents' ? null : tab, search: null, deliveryStatus: null, type: null, sort: null, order: null, pageSize: null })}>
        <TabsList><TabsTrigger value="documents">Documents</TabsTrigger><TabsTrigger value="comments">Comments{comments.data?.length ? ` (${comments.data.length})` : ''}</TabsTrigger><TabsTrigger value="emails">Emails</TabsTrigger><TabsTrigger value="activity">Activity</TabsTrigger></TabsList>
        <div className="mt-3 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0">
            <TabsContent value="documents" className="space-y-4">
              <Panel><div className="grid gap-4 sm:grid-cols-2"><div><p className="mb-1 flex justify-between"><span>Submitted</span><span className="text-muted-foreground">{r.submittedCount} of {r.requiredTotal} required</span></p><Meter value={r.submissionPercent} label="Submission progress" /></div><div><p className="mb-1 flex justify-between"><span>Approved</span><span className="text-muted-foreground">{r.approvedCount} of {r.requiredTotal} required</span></p><Meter value={r.approvalPercent} label="Approval progress" /></div></div>{r.requiredTotal === 0 && <p className="mt-3 text-muted-foreground">Nothing in this request is required, so it completes only when you mark it complete.</p>}</Panel>
              {r.sections.map((s) => <section key={s.id} className="rounded-lg border bg-card"><h2 className="border-b px-4 py-2.5 font-semibold">{s.name}</h2>{s.items.length ? <ul className="divide-y">{s.items.map((i) => <Item key={i.id} item={i} request={r} open={open} />)}</ul> : <p className="px-4 py-3 text-muted-foreground">No documents in this section</p>}</section>)}
              {!r.sections.length && <Panel><p className="py-4 text-center text-muted-foreground">This draft has no documents yet. <Link href={`/requests/${r.id}/edit`} className="font-medium text-link hover:underline">Add some</Link></p></Panel>}
            </TabsContent>
            <TabsContent value="comments"><Panel><Load query={comments}>{(c) => <CommentList comments={c} />}</Load><StaffCommentForm requestId={r.id} /></Panel></TabsContent>
            <TabsContent value="emails"><h2 className="sr-only">Communication history</h2><p className="mb-3 text-sm text-muted-foreground">Every email about this request, newest first, with its delivery status. Reminder runs are listed under Reminders.</p><EmailHistory scope={{ requestId: r.id }} empty={<EmptyState title={draft ? 'Nothing is emailed until the request is sent' : 'No emails for this request yet'} />} /></TabsContent>
            <TabsContent value="activity"><Panel><Timeline requestId={r.id} /></Panel></TabsContent>
          </div>
          <aside className="space-y-4">
            <Panel title="Details"><Facts items={[['Period', formatPeriod(r.periodStart, r.periodEnd)], ['Due', formatDate(r.dueDate)], ['Accountant', r.assignedUserName ?? 'Unassigned'], ['Priority', label(r.priority)], ['Sent', dateTime(r.sentAt)], ['First opened', dateTime(r.viewedAt)], ['Submitted', dateTime(r.submittedAt)], ...(r.completedAt ? [['Completed', dateTime(r.completedAt)] as [string, string]] : [])]} />{r.internalNotes && <p className="mt-3 rounded-md bg-warning/5 px-3 py-2 whitespace-pre-line"><span className="block text-xs font-medium text-warning">Internal note</span>{r.internalNotes}</p>}</Panel>
            {!draft && <Access request={r} open={open} />}{!draft && <Reminders request={r} open={open} />}
          </aside>
        </div>
      </Tabs>
      {dialog && <Confirm open onOpenChange={(o) => !o && setDialog(null)} {...dialog} />}
      <ReminderDialog requestId={r.id} open={remind} onOpenChange={setRemind} />
      <Dialog open={extend !== null} onOpenChange={(o) => !o && setExtend(null)}><DialogContent><DialogHeader><DialogTitle>Change deadline</DialogTitle><DialogDescription>Upcoming reminders move with the new date.</DialogDescription></DialogHeader><DatePicker value={extend} onChange={setExtend} aria-label="New due date" /><DialogFooter><Button onClick={() => void post.mutateAsync({ path: 'extend', body: { dueDate: extend }, message: 'Deadline changed' }).then(() => setExtend(null)).catch(() => undefined)}>Save deadline</Button></DialogFooter></DialogContent></Dialog>
      <Dialog open={preview} onOpenChange={setPreview}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>What the client sees</DialogTitle><DialogDescription>Internal notes never appear in the portal.</DialogDescription></DialogHeader><PortalPreview {...r} /></DialogContent></Dialog>
    </>
  );
}
