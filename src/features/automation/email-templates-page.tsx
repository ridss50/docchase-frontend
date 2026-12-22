'use client';
import { EMAIL_VARIABLES } from '@docchase/shared';
import type { EmailLog, EmailTemplate, Page } from '@docchase/types';
import type { ColumnDef } from '@tanstack/react-table';
import { useEffect, useRef, useState } from 'react';
import { PageHeader, Panel } from '@/components/common/page';
import { EmptyState, Load } from '@/components/common/states';
import { Tag } from '@/components/common/status';
import { Field } from '@/components/forms/field';
import { DataTable, FilterBar, HIDE, SearchInput } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { useDebounced, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { dateTime, label } from '@/lib/format';
import { cn } from '@/lib/utils';

function Editor({ t }: { t: EmailTemplate }) {
  const { can } = useSession(); const manage = can('automation.manage'); const [subject, setSubject] = useState(t.subject); const [body, setBody] = useState(t.body); const area = useRef<HTMLTextAreaElement>(null); const draft = useDebounced(JSON.stringify({ subject, body }), 400); const [html, setHtml] = useState(''); const [error, setError] = useState<string | null>(null);
  useEffect(() => { let live = true; const v = JSON.parse(draft) as { subject: string; body: string }; if (v.subject.trim() && v.body.trim()) api.post<{ html: string }>(`/email-templates/${t.type}/preview`, v).then((r) => { if (live) setHtml(r.html); }).catch(() => undefined); return () => { live = false; }; }, [draft, t.type]);
  const fail = (e: { message: string }): true => { setError(e.message); return true; };
  const save = useAction(() => api.put(`/email-templates/${t.type}`, { subject, body }), { success: 'Email saved', onSuccess: () => setError(null), onError: fail }); const test = useAction(() => api.post<{ sentTo: string }>(`/email-templates/${t.type}/test`, { subject, body }), { success: (o) => `Test sent to ${o.sentTo} in Mailpit`, onSuccess: () => setError(null), onError: fail }); const reset = useAction(() => api.delete(`/email-templates/${t.type}`), { success: 'Default restored' });
  const insert = (v: string): void => { const el = area.current; const at = el?.selectionStart ?? body.length; const token = `{{${v}}}`; setBody(body.slice(0, at) + token + body.slice(el?.selectionEnd ?? at)); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + token.length, at + token.length); }); };
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel title={t.label} action={t.isCustomized && manage && <Button size="xs" variant="ghost" onClick={() => reset.mutate()}>Restore default</Button>}><fieldset disabled={!manage} className="space-y-4"><Field label="Subject"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field><Field label="Body" hint="Leave an empty line between paragraphs"><Textarea ref={area} rows={14} value={body} onChange={(e) => setBody(e.target.value)} /></Field><div><p className="mb-1.5 text-xs text-muted-foreground">Insert at the cursor</p><div className="flex flex-wrap gap-1.5">{Object.entries(EMAIL_VARIABLES).map(([v, l]) => <button key={v} type="button" title={`{{${v}}}`} onClick={() => insert(v)} className="rounded border bg-background px-2 py-1 text-xs hover:bg-accent">{l}</button>)}</div></div>{error && <p role="alert" className="text-destructive">{error}</p>}{manage && <div className="flex gap-2"><Button disabled={save.isPending} onClick={() => save.mutate()}>Save email</Button><Button variant="outline" disabled={test.isPending} onClick={() => test.mutate()}>Send test</Button></div>}</fieldset></Panel>
      <Panel title="Preview" description="With example values"><iframe title="Email preview" sandbox="" srcDoc={html} className="h-[34rem] w-full rounded-md border bg-white" /></Panel>
    </div>
  );
}
function History() {
  const url = useUrlState(); const [open, setOpen] = useState<EmailLog | null>(null); const query = useApi<Page<EmailLog>>('/email-logs', { search: url.get('search'), status: url.get('status'), page: url.get('page'), pageSize: url.get('pageSize'), sort: url.get('sort'), order: url.get('order') }, { keep: true });
  const columns: ColumnDef<EmailLog, unknown>[] = [{ id: 'subject', header: 'Email', cell: ({ row: { original: e } }) => <div><p className="max-w-96 truncate font-medium">{e.subject}</p><p className="text-xs text-muted-foreground">{e.toEmail}</p></div> }, { id: 'type', header: 'Type', meta: { className: HIDE.lg }, cell: ({ row }) => label(row.original.type) }, { id: 'client', header: 'Client', meta: { className: HIDE.md }, cell: ({ row }) => row.original.clientName ?? '—' }, { id: 'at', header: 'Time', meta: { sort: 'createdAt', className: HIDE.md }, cell: ({ row }) => dateTime(row.original.createdAt) }, { id: 'status', header: 'Delivery', meta: { sort: 'status' }, cell: ({ row }) => <Tag tone={row.original.status === 'sent' ? 'success' : 'danger'}>{row.original.status === 'sent' ? 'Delivered' : 'Failed'}</Tag> }];
  return <><FilterBar><SearchInput placeholder="Search emails" /><Button variant={url.get('status') ? 'secondary' : 'outline'} aria-pressed={!!url.get('status')} onClick={() => url.set({ status: url.get('status') ? null : 'failed' })}>Failed only</Button></FilterBar><DataTable query={query} columns={columns} rowId={(e) => e.id} rowLabel={(e) => e.subject} onRowClick={setOpen} empty={<EmptyState title="No emails yet" />} /><Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>{open?.subject}</DialogTitle><DialogDescription>{open && `To ${open.toName ?? ''} <${open.toEmail}>, ${dateTime(open.createdAt)}`}</DialogDescription></DialogHeader>{open?.error && <p className="rounded bg-destructive/10 px-3 py-2 text-destructive">{open.error}</p>}{open?.body && <p className="whitespace-pre-line">{open.body}</p>}</DialogContent></Dialog></>;
}
export function EmailTemplatesPage() {
  const url = useUrlState(); const query = useApi<EmailTemplate[]>('/email-templates'); const active = url.get('type') || 'document_request';
  return <><PageHeader title="Email templates" description="All mail is delivered to your local Mailpit inbox. Nothing leaves this computer." /><Tabs value={url.get('tab') || 'templates'} onValueChange={(t) => url.set({ tab: t === 'templates' ? null : t, search: null, status: null })}><TabsList><TabsTrigger value="templates">Templates</TabsTrigger><TabsTrigger value="history">Email history</TabsTrigger></TabsList><TabsContent value="templates" className="mt-3"><Load query={query}>{(list) => { const t = list.find((x) => x.type === active) ?? list[0]!; return <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]"><ul className="flex gap-1 overflow-x-auto lg:flex-col">{list.map((x) => <li key={x.type}><button type="button" aria-pressed={x.type === t.type} onClick={() => url.set({ type: x.type })} className={cn('w-full rounded-md px-3 py-1.5 text-left whitespace-nowrap hover:bg-accent', x.type === t.type && 'bg-secondary font-medium')}>{x.label}{x.isCustomized && <span className="ml-1.5 text-xs font-normal text-muted-foreground">Edited</span>}</button></li>)}</ul><Editor key={`${t.type}${t.updatedAt}`} t={t} /></div>; }}</Load></TabsContent><TabsContent value="history" className="mt-3"><History /></TabsContent></Tabs></>;
}
