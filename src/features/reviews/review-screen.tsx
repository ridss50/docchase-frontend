'use client';
import { REJECTION_REASONS, type RejectionReason } from '@docchase/shared';
import type { DocumentDetail } from '@docchase/types';
import { AlertTriangle, CheckCircle2, CircleHelp, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CommentList, StaffCommentForm } from '@/components/common/comments';
import { DocumentPreview } from '@/components/common/document-preview';
import { Facts, PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status';
import { Field, NativeSelect } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { bytes, dateTime, formatPeriod } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Result { requestStatus: string; nextDocumentId: string | null }
const ICONS = { passed: [CheckCircle2, 'text-success'], warning: [AlertTriangle, 'text-warning'], failed: [XCircle, 'text-destructive'], manual_review: [CircleHelp, 'text-warning'], pending: [CircleHelp, 'text-muted-foreground'] } as const;

export function ReviewScreen({ id }: { id: string }) {
  const query = useApi<DocumentDetail>(`/documents/${id}`, undefined, { refetchInterval: (d) => (d?.versions[0]?.validationStatus === 'pending' ? 3000 : false) });
  return <Load query={query}>{(d) => <Screen key={d.id} d={d} />}</Load>;
}
function Screen({ d }: { d: DocumentDetail }) {
  const { can } = useSession(); const router = useRouter(); const [versionId, setVersionId] = useState(d.versionId); const [reject, setReject] = useState<'reject' | 'request-replacement' | null>(null); const [reason, setReason] = useState<RejectionReason>('incorrect_document'); const [instructions, setInstructions] = useState('');
  useEffect(() => setVersionId(d.versionId), [d.versionId]);
  const opened = useRef(false); const mayReview = can('documents.review') && !!d.requestId && !d.deletedAt; const undecided = d.status === 'under_review' || d.status === 'uploaded';
  useEffect(() => { if (mayReview && undecided && !opened.current) { opened.current = true; void api.post(`/reviews/${d.id}/open`).catch(() => undefined); } }, [d.id, mayReview, undecided]);
  const version = d.versions.find((v) => v.id === versionId) ?? d.versions[0]!; const latest = version.id === d.versionId;
  const after = (r: Result, next: boolean, text: string): void => { toast.success(r.requestStatus === 'completed' ? `${text}. The request is complete.` : text); if (next) router.push(r.nextDocumentId ? `/review/${r.nextDocumentId}` : '/review'); };
  const approve = useAction((_next: boolean) => api.post<Result>(`/reviews/${d.id}/approve`), { onSuccess: (r, next) => after(r, next, `${d.displayName} approved`) });
  const refuse = useAction(() => api.post<Result>(`/reviews/${d.id}/${reject}`, { reason, instructions }), { onSuccess: (r) => { setReject(null); after(r, true, 'The client was asked for a replacement'); } });
  const waive = useAction(() => api.post(`/requests/${d.requestId}/items/${d.requestItemId}/waive`, { waived: true }), { success: 'Marked as not applicable', onSuccess: () => router.push('/review') });
  const busy = approve.isPending || refuse.isPending; const wanted = d.expectedPeriodStart ? formatPeriod(d.expectedPeriodStart, d.expectedPeriodEnd) : formatPeriod(d.periodStart, d.periodEnd);
  return (
    <>
      <PageHeader crumbs={[{ label: 'Review queue', href: '/review' }]} title={d.displayName} meta={<StatusBadge status={d.status} />} description={<><Link href={`/clients/${d.clientId}`} className="hover:text-foreground hover:underline">{d.clientName}</Link>{d.requestId && <>, <Link href={`/requests/${d.requestId}`} className="hover:text-foreground hover:underline">{d.requestTitle}</Link></>}</>} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <DocumentPreview path={`/documents/${d.id}/file`} params={{ version: version.id }} mimeType={version.mimeType} filename={version.originalFilename} className="h-[70dvh] lg:sticky lg:top-16 lg:h-[calc(100dvh-10rem)]" />
        <div className="space-y-4">
          {mayReview && undecided && <Panel title="Decision" className="border-primary/30">
            {!latest && <p className="mb-2 text-warning">You are looking at an older version. Decisions apply to the latest one.</p>}{d.status === 'uploaded' && <p className="mb-2 text-muted-foreground">The client has not submitted this file yet. You can still decide on it.</p>}
            <div className="grid gap-2"><Button disabled={busy} onClick={() => approve.mutate(true)}>Approve and open next</Button><div className="grid grid-cols-2 gap-2"><Button variant="outline" disabled={busy} onClick={() => approve.mutate(false)}>Approve</Button><Button variant="outline" className="text-destructive" disabled={busy} onClick={() => setReject('reject')}>Reject</Button></div><div className="grid grid-cols-2 gap-2"><Button variant="ghost" size="sm" disabled={busy} onClick={() => setReject('request-replacement')}>Ask for replacement</Button><Button variant="ghost" size="sm" disabled={busy || waive.isPending} onClick={() => waive.mutate()}>Not applicable</Button></div></div>
          </Panel>}
          {version.review && <Panel title={version.review.decision === 'approved' ? 'Approved' : 'Rejected'}><p>{version.review.reason && <span className="font-medium">{REJECTION_REASONS[version.review.reason as RejectionReason]}. </span>}{version.review.instructions}</p><p className="mt-1 text-xs text-muted-foreground">{version.review.reviewerName}, {dateTime(version.review.createdAt)}</p></Panel>}
          <Panel title="Automatic checks" description="These help you decide. Nothing is approved or rejected automatically."><ul className="space-y-2">{version.validations.map((v) => { const [Icon, color] = ICONS[v.status]; return <li key={v.checkKey} className="flex gap-2"><Icon className={cn('mt-0.5 size-4 shrink-0', color)} aria-label={v.status.replace('_', ' ')} /><span>{v.message}{v.kind === 'heuristic' && v.status !== 'passed' && <span className="text-muted-foreground"> (estimate)</span>}</span></li>; })}{version.validationStatus === 'pending' && <li className="text-muted-foreground">Reading the document in the background…</li>}</ul>
            {(version.extracted.detectedType || version.extracted.detectedPeriods?.length || version.extracted.textPreview) && <details className="mt-3"><summary className="cursor-pointer text-link">Extracted information</summary><Facts className="mt-2" items={[['Looks like', version.extracted.detectedType ?? null], ['Periods found', version.extracted.detectedPeriods?.join(', ')], ['Pages', version.extracted.pageCount], ['Read with', version.extracted.method === 'ocr' ? 'Text recognition' : 'Embedded text']]} />{version.extracted.textPreview && <p className="mt-2 max-h-32 overflow-y-auto rounded bg-muted p-2 text-xs break-words">{version.extracted.textPreview}</p>}</details>}</Panel>
          <Panel title="Details"><Facts items={[['Client', d.contactPerson], ['Requested period', wanted], ['Category', d.categoryName], ['File', `${version.extension.toUpperCase()}, ${bytes(version.sizeBytes)}`], ['Uploaded', dateTime(version.createdAt)], ['By', version.uploadedByName], ['Reviewer', d.reviewerName ?? 'Unassigned'], ['SHA-256', <code key="h" className="text-xs">{version.sha256.slice(0, 16)}…</code>]]} />{d.itemInstructions && <p className="mt-3 rounded bg-muted px-3 py-2">{d.itemInstructions}</p>}</Panel>
          {d.versions.length > 1 && <Panel title="Versions"><ul className="space-y-1">{d.versions.map((v) => <li key={v.id}><button type="button" aria-pressed={v.id === version.id} onClick={() => setVersionId(v.id)} className={cn('flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent', v.id === version.id && 'bg-secondary')}><span className="min-w-0"><span className="block font-medium">Version {v.versionNumber}{v.id === d.versionId && ' (latest)'}</span><span className="block truncate text-xs text-muted-foreground">{v.originalFilename}</span></span>{v.review && <StatusBadge status={v.review.decision} />}</button></li>)}</ul></Panel>}
          {d.requestId && <Panel title="Comments and notes"><CommentList comments={d.comments} /><StaffCommentForm requestId={d.requestId} documentId={d.id} /></Panel>}
        </div>
      </div>
      <Dialog open={!!reject} onOpenChange={(o) => !o && setReject(null)}><DialogContent><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); refuse.mutate(); }}><DialogHeader><DialogTitle>{reject === 'reject' ? 'Reject this document' : 'Ask for a replacement'}</DialogTitle><DialogDescription>The client gets an email with your reason and a link to upload again. This version is kept.</DialogDescription></DialogHeader><Field label="Reason"><NativeSelect value={reason} onChange={(e) => setReason(e.target.value as RejectionReason)} options={Object.entries(REJECTION_REASONS).map(([value, l]) => ({ value, label: l }))} /></Field><Field label="Instructions for the client" optional><Textarea rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder={`For example: please send the statement for ${wanted}.`} /></Field><DialogFooter><Button variant="destructive" disabled={busy}>{refuse.isPending ? 'Sending…' : reject === 'reject' ? 'Reject document' : 'Ask for replacement'}</Button></DialogFooter></form></DialogContent></Dialog>
    </>
  );
}
