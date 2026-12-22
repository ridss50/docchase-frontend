'use client';
import type { BulkJob } from '@docchase/types';
import Link from 'next/link';
import { Meter, PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { StatusBadge, Tag } from '@/components/common/status';
import { Button } from '@/components/ui/button';
import { useAction, useApi } from '@/hooks/use-api';
import { api } from '@/lib/api';

export function BulkProgress({ id }: { id: string }) {
  const query = useApi<BulkJob>(`/requests/bulk/${id}`, undefined, { refetchInterval: (d) => (d && d.pending === 0 ? false : 1000) });
  const retry = useAction(() => api.post(`/requests/bulk/${id}/retry`), { success: 'Trying the failed clients again' });
  return (
    <Load query={query}>{(j) => { const done = Math.round(((j.succeeded + j.failed) / Math.max(1, j.total)) * 100); return (
      <>
        <PageHeader crumbs={[{ label: 'Document requests', href: '/requests' }]} title={j.pending ? `Creating ${j.total} requests` : `${j.succeeded} of ${j.total} requests created`} description={j.pending ? 'You can leave this page. The work continues in the background.' : undefined} actions={<>{j.failed > 0 && !j.pending && <Button variant="outline" disabled={retry.isPending} onClick={() => retry.mutate()}>Retry {j.failed} failed</Button>}<Button asChild><Link href="/requests">View requests</Link></Button></>} />
        <Panel><div aria-live="polite"><Meter value={done} label="Bulk progress" /><p className="mt-2 flex gap-2"><Tag tone="success">{j.succeeded} created</Tag><Tag tone={j.failed ? 'danger' : 'neutral'}>{j.failed} failed</Tag><Tag>{j.pending} waiting</Tag></p></div>
          {j.pending > 0 && Date.now() - new Date(j.createdAt).getTime() > 15_000 && !j.succeeded && !j.failed && <p className="mt-3 text-warning">Nothing has been processed yet. Check that the background worker is running (pnpm dev starts it).</p>}
          <ul className="mt-4 divide-y border-t">{j.items.map((i) => <li key={i.clientId} className="flex flex-wrap items-center gap-3 py-2"><span className="min-w-0 flex-1 truncate">{i.requestId ? <Link href={`/requests/${i.requestId}`} className="font-medium hover:underline">{i.clientName}</Link> : i.clientName}</span>{i.error && <span className="text-destructive">{i.error}</span>}<StatusBadge status={i.status} /></li>)}</ul></Panel>
      </>); }}</Load>
  );
}
