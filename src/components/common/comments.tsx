'use client';
import type { Comment } from '@docchase/types';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { ago } from '@/lib/format';
import { cn } from '@/lib/utils';

export const CommentList = ({ comments, staff = true }: { comments: Comment[]; staff?: boolean }) => comments.length ? (
  <ul className="space-y-2">{comments.map((c) => <li key={c.id} className={cn('rounded-md border px-3 py-2', c.visibility === 'internal' && 'border-warning/30 bg-warning/5')}><p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground"><span className="font-medium text-foreground">{c.authorName}</span>{staff && c.fromClient && 'Client'}{c.visibility === 'internal' && <span className="inline-flex items-center gap-1 text-warning"><Lock className="size-3" />Internal</span>}<span>{ago(c.createdAt)}</span></p>{c.itemName && <p className="text-xs text-muted-foreground">About {c.itemName}</p>}<p className="mt-1 break-words whitespace-pre-line">{c.body}</p></li>)}</ul>
) : <p className="py-3 text-muted-foreground">No comments yet</p>;

export function StaffCommentForm({ requestId, documentId }: { requestId: string; documentId?: string }) {
  const [body, setBody] = useState(''); const [visibility, setVisibility] = useState<'internal' | 'client'>('internal');
  const add = useAction(() => api.post(`/requests/${requestId}/comments`, { body, visibility, documentId }), { onSuccess: () => setBody('') });
  return (
    <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) add.mutate(); }}>
      <Textarea aria-label="Comment" rows={2} placeholder={visibility === 'internal' ? 'Add a note for your team' : 'Write a message the client can see'} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="flex items-center justify-between gap-2"><div role="radiogroup" aria-label="Who can see this" className="inline-flex rounded-md border p-0.5 text-xs">{(['internal', 'client'] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={visibility === v} onClick={() => setVisibility(v)} className={cn('rounded px-2 py-1 text-muted-foreground', visibility === v && 'bg-secondary font-medium text-foreground')}>{v === 'internal' ? 'Internal note' : 'Visible to client'}</button>)}</div><Button size="sm" disabled={!body.trim() || add.isPending}>Add</Button></div>
    </form>
  );
}
