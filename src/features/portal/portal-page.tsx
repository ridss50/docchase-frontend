'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { OPEN_REQUEST_STATUSES, REJECTION_REASONS, type RejectionReason } from '@docchase/shared';
import type { ItemDocument, PortalItem, PortalRequest } from '@docchase/types';
import { Camera, CheckCircle2, Clock, FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { CommentList } from '@/components/common/comments';
import { DocumentPreview } from '@/components/common/document-preview';
import { ErrorState, Loading } from '@/components/common/states';
import { Tag } from '@/components/common/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-api';
import { api, buildUrl, setCsrf, type ApiError } from '@/lib/api';
import { canRetry, checkFile, saveFile } from '@/lib/files';
import { bytes, dateTime, formatDate, formatPeriod, plural, setDateFormat } from '@/lib/format';
import { cn } from '@/lib/utils';

type Doc = Omit<ItemDocument, 'validationStatus'>;
interface Pending { key: number; name: string; percent: number; error?: string | undefined; retry?: (() => void) | undefined }
const STATUS: Record<PortalItem['status'], [string, 'neutral' | 'info' | 'warning' | 'success' | 'danger']> = { pending: ['Needed', 'neutral'], uploaded: ['Ready to submit', 'info'], under_review: ['Being reviewed', 'warning'], approved: ['Accepted', 'success'], rejected: ['Needs replacing', 'danger'], not_applicable: ['Not needed', 'neutral'] };
let uploadKey = 0;

function ItemCard({ item, open, onPreview, onUnavailable }: { item: PortalItem; open: boolean; onPreview: (d: Doc) => void; onUnavailable: (i: PortalItem) => void }) {
  const client = useQueryClient(); const [pending, setPending] = useState<Pending[]>([]); const camera = useRef<HTMLInputElement>(null); const replaceRef = useRef<HTMLInputElement>(null); const replaceId = useRef<string | undefined>(undefined);
  const patch = (key: number, p: Partial<Pending>): void => setPending((l) => l.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const sendOne = async (file: File, replace: string | undefined, key: number): Promise<void> => {
    try {
      const invalid = checkFile(file, { formats: item.acceptedFormats, maxMb: item.maxFileSizeMb }); if (invalid) throw new Error(invalid);
      await api.upload(`/portal/items/${item.id}/upload`, file, { replaceDocumentId: replace }, (percent) => patch(key, { percent }));
      setPending((l) => l.filter((x) => x.key !== key)); await client.invalidateQueries({ queryKey: ['portal'] });
    } catch (e) {
      // A dropped connection or a busy server is worth another try; a rejected file is not.
      const retry = canRetry(e) ? () => { patch(key, { percent: 0, error: undefined, retry: undefined }); void sendOne(file, replace, key); } : undefined;
      patch(key, { error: (e as Error).message, retry });
    }
  };
  const send = async (files: File[], replace?: string): Promise<void> => {
    for (const file of files) { const key = ++uploadKey; setPending((l) => [...l, { key, name: file.name, percent: 0 }]); await sendOne(file, replace, key); }
  };
  const accept = item.acceptedFormats.map((f) => `.${f}`).join(','); const photos = item.acceptedFormats.some((f) => ['jpg', 'jpeg', 'png'].includes(f));
  const canAdd = open && item.status !== 'not_applicable' && item.status !== 'approved' && (item.allowMultiple || !item.documents.length || item.status === 'rejected');
  const drop = useDropzone({ noClick: true, noKeyboard: true, disabled: !canAdd, multiple: item.allowMultiple, onDrop: (f) => void send(f) });
  const remove = useAction((id: string) => api.delete(`/portal/documents/${id}`), { success: 'File removed' }); const undo = useAction(() => api.delete(`/portal/items/${item.id}/unavailable`));
  const [text, tone] = STATUS[item.status]; const files = item.documents.length;
  return (
    <li {...drop.getRootProps()} className={cn('relative rounded-lg border bg-card p-4', item.status === 'rejected' && 'border-destructive/50', drop.isDragActive && 'border-primary ring-2 ring-primary/30')}>
      <input {...drop.getInputProps({ accept })} aria-label={`Upload ${item.name}`} /><input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void send([...(e.target.files ?? [])]); e.target.value = ''; }} /><input ref={replaceRef} type="file" accept={accept} hidden onChange={(e) => { void send([...(e.target.files ?? [])], replaceId.current); e.target.value = ''; }} />
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="text-base font-semibold">{item.name}{!item.isRequired && <span className="font-normal text-muted-foreground"> (optional)</span>}</h3>{item.description && <p className="mt-0.5 text-muted-foreground">{item.description}</p>}{item.instructions && <p className="mt-1 whitespace-pre-line">{item.instructions}</p>}</div><Tag tone={tone} className="mt-0.5">{item.status === 'approved' && <CheckCircle2 className="size-3" />}{text}</Tag></div>
      {item.expectedPeriodStart && item.status !== 'approved' && <p className="mt-1 text-muted-foreground">For {formatPeriod(item.expectedPeriodStart, item.expectedPeriodEnd)}{item.minFiles > 1 && `, at least ${item.minFiles} files (${files} so far)`}</p>}
      {item.exampleFilename && open && <button type="button" className="mt-1.5 inline-flex items-center gap-1 font-medium text-link hover:underline" onClick={() => void saveFile(`/portal/items/${item.id}/example`)}><Paperclip className="size-3.5" />See an example</button>}
      {files > 0 && <ul className="mt-3 space-y-2">{item.documents.map((d) => (
        <li key={d.id} className="rounded-md border bg-background">
          <div className="flex items-center gap-2 px-3 py-2"><FileText className="size-4 shrink-0 text-muted-foreground" /><button type="button" className="min-w-0 flex-1 truncate text-left font-medium hover:underline" onClick={() => onPreview(d)}>{d.originalFilename}</button><span className="hidden text-xs text-muted-foreground sm:inline">{bytes(d.sizeBytes)}</span>
            {open && d.status !== 'approved' && <Button size="sm" variant={d.status === 'rejected' ? 'default' : 'ghost'} onClick={() => { replaceId.current = d.id; replaceRef.current?.click(); }}>Replace</Button>}{open && d.status === 'uploaded' && <Button size="icon-sm" variant="ghost" aria-label={`Remove ${d.originalFilename}`} onClick={() => remove.mutate(d.id)}><Trash2 /></Button>}</div>
          {d.status === 'rejected' && <p className="border-t border-destructive/30 bg-destructive/5 px-3 py-2"><span className="font-medium text-destructive">{REJECTION_REASONS[d.rejectionReason as RejectionReason] ?? 'Please send this again'}</span>{d.rejectionInstructions && <span className="block">{d.rejectionInstructions}</span>}</p>}
        </li>))}</ul>}
      {pending.length > 0 && <ul className="mt-3 space-y-2" aria-live="polite">{pending.map((p) => <li key={p.key} className="rounded-md border px-3 py-2"><div className="flex justify-between gap-2"><span className="truncate">{p.name}</span>{p.error ? <span className="flex shrink-0 gap-3">{p.retry && <button type="button" className="font-medium text-link hover:underline" onClick={p.retry}>Try again</button>}<button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setPending((l) => l.filter((x) => x.key !== p.key))}>Dismiss</button></span> : <span className="tabular-nums">{p.percent}%</span>}</div>{p.error ? <p className="text-destructive">{p.error}</p> : <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${p.name}`}><div className="h-full bg-primary transition-[width]" style={{ width: `${p.percent}%` }} /></div>}</li>)}</ul>}
      {item.unavailableAt && item.status !== 'not_applicable' && item.status !== 'approved' ? <div className="mt-3 flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-2"><span>You told us this is unavailable: “{item.unavailableReason}”</span>{open && <Button size="sm" variant="ghost" onClick={() => undo.mutate()}>Undo</Button>}</div>
        : canAdd && item.status !== 'rejected' && <div className="mt-3 flex flex-wrap items-center gap-2"><Button variant={files ? 'outline' : 'default'} className="h-10 grow sm:grow-0" onClick={drop.open}><Upload />{files ? 'Add another file' : 'Choose file'}</Button>{photos && <Button variant="outline" className="h-10 grow sm:hidden" onClick={() => camera.current?.click()}><Camera />Take photo</Button>}<span className="hidden text-muted-foreground sm:inline">or drop it here</span>{!files && <Button variant="ghost" className="h-10 sm:ml-auto" onClick={() => onUnavailable(item)}>I don&apos;t have this</Button>}</div>}
      {canAdd && !files && <p className="mt-2 text-xs text-muted-foreground"><span className="uppercase">{item.acceptedFormats.join(', ')}</span>, up to {item.maxFileSizeMb} MB</p>}
    </li>
  );
}
export function PortalPage() {
  const client = useQueryClient(); const query = useQuery<PortalRequest, ApiError>({ queryKey: ['portal'], retry: false, refetchInterval: 30_000, queryFn: async () => { const r = await api.get<PortalRequest>('/portal/request'); setCsrf(r.csrfToken); setDateFormat(r.firm.dateFormat, r.firm.timezone); return r; } });
  const [preview, setPreview] = useState<Doc | null>(null); const [unavailable, setUnavailable] = useState<PortalItem | null>(null); const [reason, setReason] = useState(''); const [comment, setComment] = useState(''); const [done, setDone] = useState(false);
  const refresh = (): Promise<void> => client.invalidateQueries({ queryKey: ['portal'] });
  const submit = useAction(() => api.post('/portal/submit'), { onSuccess: () => { setDone(true); void refresh(); scrollTo({ top: 0 }); } });
  const mark = useAction(() => api.post(`/portal/items/${unavailable!.id}/unavailable`, { reason }), { onSuccess: () => { setUnavailable(null); setReason(''); } }); const say = useAction(() => api.post('/portal/comments', { body: comment }), { success: 'Message sent', onSuccess: () => setComment('') });
  const name = query.data?.firm.name; useEffect(() => { if (name) document.title = `Documents for ${name}`; }, [name]);
  if (query.error && !query.data) return query.error.status === 401 ? <div className="mx-auto max-w-sm py-20 text-center"><h1 className="text-xl font-semibold">Open your email link again</h1><p className="mt-2 text-muted-foreground">Your session has ended to keep your documents safe. Everything you uploaded is saved. Use the link in your most recent email to continue.</p></div> : <ErrorState error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <div className="mx-auto max-w-2xl px-4 py-10"><Loading rows={6} /></div>;
  const { firm, accountant, request: r, sections, contactName, comments, history } = query.data; const items = sections.flatMap((s) => s.items); const open = OPEN_REQUEST_STATUSES.includes(r.status);
  const ready = items.reduce((n, i) => n + i.documents.filter((d) => d.status === 'uploaded').length, 0); const rejected = items.filter((i) => i.status === 'rejected').length;
  return (
    <div className="pb-28">
      <header className="border-b bg-card" style={{ borderTop: `4px solid ${firm.brandColor}` }}><div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
        {firm.hasLogo ? <img src={buildUrl('/portal/logo')} crossOrigin="use-credentials" alt={firm.name} className="h-9 max-w-40 object-contain" /> : <span className="text-lg font-semibold">{firm.name}</span>}</div></header>
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
        {done && <section role="status" className="rounded-lg border border-success/40 bg-success/5 p-5"><CheckCircle2 className="mb-2 size-6 text-success" /><h1 className="text-lg font-semibold">Thank you, your documents are in</h1><p className="mt-1">{r.missingCount ? `We still need ${plural(r.missingCount, 'more document')}. You can add ${r.missingCount === 1 ? 'it' : 'them'} here at any time.` : `${firm.name} will review them and email you if anything needs changing.`} A confirmation is on its way to your inbox.</p></section>}
        <section><p className="text-muted-foreground">Hello {contactName}</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">{r.title}</h2>{firm.welcomeMessage && !done && <p className="mt-2">{firm.welcomeMessage}</p>}{r.description && <p className="mt-2">{r.description}</p>}{r.instructions && <p className="mt-2 whitespace-pre-line">{r.instructions}</p>}
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2"><div><dt className="text-xs text-muted-foreground">Period</dt><dd className="font-medium">{formatPeriod(r.periodStart, r.periodEnd)}</dd></div><div><dt className="text-xs text-muted-foreground">Due</dt><dd className="font-medium">{formatDate(r.dueDate)}</dd></div>{open && <div><dt className="text-xs text-muted-foreground">Time left</dt><dd className={cn('font-medium', r.daysRemaining < 0 && 'text-destructive', r.daysRemaining >= 0 && r.daysRemaining <= 2 && 'text-warning')}>{r.daysRemaining < 0 ? `${plural(-r.daysRemaining, 'day')} late` : r.daysRemaining === 0 ? 'Due today' : plural(r.daysRemaining, 'day')}</dd></div>}</dl>
          <div className="mt-4"><p className="mb-1.5 flex justify-between"><span className="font-medium">{r.status === 'completed' ? 'All done' : `${r.submittedCount} of ${r.requiredTotal} received`}</span><span className="text-muted-foreground tabular-nums">{r.submissionPercent}%</span></p><div role="progressbar" aria-label="Your progress" aria-valuenow={r.submissionPercent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-primary/15"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${r.submissionPercent}%` }} /></div></div>
        </section>
        {r.status === 'completed' && <p className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/5 p-4"><CheckCircle2 className="size-5 text-success" />Everything has been accepted. Nothing else is needed from you.</p>}
        {rejected > 0 && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4"><span className="font-medium">{plural(rejected, 'document')} {rejected === 1 ? 'needs' : 'need'} replacing.</span> The reason is shown below.</p>}
        {sections.filter((s) => s.items.length).map((s) => <section key={s.id}><h2 className="mb-2 font-semibold">{s.name}</h2><ul className="space-y-3">{s.items.map((i) => <ItemCard key={i.id} item={i} open={open} onPreview={setPreview} onUnavailable={setUnavailable} />)}</ul></section>)}
        <section><h2 className="mb-2 font-semibold">Questions and messages</h2><CommentList comments={comments} staff={false} /><form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) say.mutate(); }}><Textarea aria-label="Your message" rows={2} className="bg-card" placeholder={`Write to ${accountant?.name ?? firm.name}`} value={comment} onChange={(e) => setComment(e.target.value)} /><Button variant="outline" disabled={!comment.trim() || say.isPending}>Send message</Button></form></section>
        {history.length > 0 && <details><summary className="cursor-pointer font-semibold">Submission history</summary><ul className="mt-2 space-y-1.5">{history.map((h) => <li key={h.id} className="flex gap-2 text-muted-foreground"><Clock className="mt-0.5 size-4 shrink-0" /><span><span className="text-foreground">{h.summary}</span> by {h.actorName}, {dateTime(h.createdAt)}</span></li>)}</ul></details>}
        <footer className="border-t pt-4 text-muted-foreground">{accountant && <p>Your accountant is <span className="font-medium text-foreground">{accountant.name}</span>, <a className="text-link hover:underline" href={`mailto:${accountant.email}`}>{accountant.email}</a></p>}<p>{[firm.name, firm.phone, firm.email].filter(Boolean).join(', ')}</p></footer>
      </main>
      {open && <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-card"><div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3"><p className="text-sm text-muted-foreground">{ready ? `${plural(ready, 'file')} ready. ${r.missingCount ? 'You can send the rest later.' : ''}` : r.missingCount ? `${plural(r.missingCount, 'document')} still needed. Your progress is saved.` : 'Waiting for your accountant to review.'}</p><Button className="h-10" disabled={!ready || submit.isPending} onClick={() => submit.mutate()}>{submit.isPending ? 'Submitting…' : 'Submit for review'}</Button></div></div>}
      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}><DialogContent className="flex h-[85dvh] flex-col sm:max-w-3xl"><DialogHeader><DialogTitle className="truncate pr-6">{preview?.originalFilename}</DialogTitle><DialogDescription>{preview && `${bytes(preview.sizeBytes)}, uploaded ${dateTime(preview.uploadedAt)}`}</DialogDescription></DialogHeader>{preview && <DocumentPreview className="flex-1" path={`/portal/documents/${preview.id}/file`} mimeType={preview.mimeType} filename={preview.originalFilename} />}</DialogContent></Dialog>
      <Dialog open={!!unavailable} onOpenChange={(o) => !o && setUnavailable(null)}><DialogContent><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); mark.mutate(); }}><DialogHeader><DialogTitle>{unavailable?.name} is unavailable</DialogTitle><DialogDescription>Tell your accountant why. They decide whether it is still needed.</DialogDescription></DialogHeader><Textarea aria-label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: we do not have a loan this year." /><DialogFooter><Button disabled={!reason.trim() || mark.isPending}>Send explanation</Button></DialogFooter></form></DialogContent></Dialog>
    </div>
  );
}
