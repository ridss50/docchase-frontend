'use client';
import type { ActivityLog, Page } from '@docchase/types';
import { useApi } from '@/hooks/use-api';
import { dateTime } from '@/lib/format';
import { Load } from './states';

export function Timeline({ clientId, requestId }: { clientId?: string; requestId?: string }) {
  const query = useApi<Page<ActivityLog>>('/activity-logs/timeline', { clientId, requestId, pageSize: 100 });
  return <Load query={query}>{(p) => p.data.length ? <ol className="space-y-0">{p.data.map((a) => <li key={a.id} className="relative flex gap-3 pb-4 pl-1 before:absolute before:top-3 before:bottom-0 before:left-[7px] before:w-px before:bg-border last:before:hidden"><span className="relative mt-1.5 size-2 shrink-0 rounded-full bg-primary/60" aria-hidden /><div><p>{a.summary}</p><p className="text-xs text-muted-foreground">{a.actorName}{a.actorType === 'client' ? ' (client)' : ''}, {dateTime(a.createdAt)}</p></div></li>)}</ol> : <p className="py-6 text-center text-muted-foreground">No activity yet</p>}</Load>;
}
