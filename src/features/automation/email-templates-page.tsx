'use client';
import { EMAIL_VARIABLES } from '@docchase/shared';
import type { EmailTemplate } from '@docchase/types';
import { MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { Field } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { useDebounced, useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

function Editor({ t }: { t: EmailTemplate }) {
  const { can } = useSession(); const manage = can('automation.manage'); const [subject, setSubject] = useState(t.subject); const [body, setBody] = useState(t.body); const area = useRef<HTMLTextAreaElement>(null); const draft = useDebounced(JSON.stringify({ subject, body }), 400); const [html, setHtml] = useState(''); const [error, setError] = useState<string | null>(null);
  useEffect(() => { let live = true; const v = JSON.parse(draft) as { subject: string; body: string }; if (v.subject.trim() && v.body.trim()) api.post<{ html: string }>(`/email-templates/${t.type}/preview`, v).then((r) => { if (live) setHtml(r.html); }).catch(() => undefined); return () => { live = false; }; }, [draft, t.type]);
  const fail = (e: { message: string }): true => { setError(e.message); return true; };
  const save = useAction(() => api.put(`/email-templates/${t.type}`, { subject, body }), { success: 'Email saved', onSuccess: () => setError(null), onError: fail }); const test = useAction(() => api.post<{ sentTo: string }>(`/email-templates/${t.type}/test`, { subject, body }), { success: (o) => `Test email sent to ${o.sentTo}`, onSuccess: () => setError(null), onError: fail }); const reset = useAction(() => api.delete(`/email-templates/${t.type}`), { success: 'Default restored' });
  const insert = (v: string): void => { const el = area.current; const at = el?.selectionStart ?? body.length; const token = `{{${v}}}`; setBody(body.slice(0, at) + token + body.slice(el?.selectionEnd ?? at)); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + token.length, at + token.length); }); };
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel title={t.label} action={t.isCustomized && manage && <Button size="xs" variant="ghost" onClick={() => reset.mutate()}>Restore default</Button>}><fieldset disabled={!manage} className="space-y-4"><Field label="Subject"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field><Field label="Body" hint="Leave an empty line between paragraphs"><Textarea ref={area} rows={14} value={body} onChange={(e) => setBody(e.target.value)} /></Field><div><p className="mb-1.5 text-xs text-muted-foreground">Insert at the cursor</p><div className="flex flex-wrap gap-1.5">{Object.entries(EMAIL_VARIABLES).map(([v, l]) => <button key={v} type="button" title={`{{${v}}}`} onClick={() => insert(v)} className="rounded border bg-background px-2 py-1 text-xs hover:bg-accent">{l}</button>)}</div></div>{error && <p role="alert" className="text-destructive">{error}</p>}{manage && <div className="flex gap-2"><Button disabled={save.isPending} onClick={() => save.mutate()}>Save email</Button><Button variant="outline" disabled={test.isPending} onClick={() => test.mutate()}>Send test</Button></div>}</fieldset></Panel>
      <Panel title="Preview" description="With example values"><iframe title="Email preview" sandbox="" srcDoc={html} className="h-[34rem] w-full rounded-md border bg-white" /></Panel>
    </div>
  );
}
export function EmailTemplatesPage() {
  const url = useUrlState(); const router = useRouter(); const query = useApi<EmailTemplate[]>('/email-templates'); const active = url.get('type') || 'document_request';
  // Email failure notifications from the backend link to ?tab=history; history now has its own page.
  const toHistory = url.get('tab') === 'history';
  useEffect(() => { if (toHistory) router.replace('/emails'); }, [toHistory, router]);
  if (toHistory) return null;
  return <><PageHeader title="Email templates" description="The wording of every email DocChase sends. Changes apply to emails sent from now on." actions={<Button variant="outline" asChild><Link href="/emails"><MailCheck />Email history</Link></Button>} /><Load query={query}>{(list) => { const t = list.find((x) => x.type === active) ?? list[0]!; return <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]"><ul className="flex gap-1 overflow-x-auto lg:flex-col">{list.map((x) => <li key={x.type}><button type="button" aria-pressed={x.type === t.type} onClick={() => url.set({ type: x.type })} className={cn('w-full rounded-md px-3 py-1.5 text-left whitespace-nowrap hover:bg-accent', x.type === t.type && 'bg-secondary font-medium')}>{x.label}{x.isCustomized && <span className="ml-1.5 text-xs font-normal text-muted-foreground">Edited</span>}</button></li>)}</ul><Editor key={`${t.type}${t.updatedAt}`} t={t} /></div>; }}</Load></>;
}
