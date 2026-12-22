'use client';
import { PRIORITIES, REQUEST_STATUSES } from '@docchase/shared';
import { Send } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/common/page';
import { EmptyState } from '@/components/common/states';
import { MultiPicker, Picker } from '@/components/forms/picker';
import { FilterBar, SearchInput } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { useClientOptions, useMembers } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { label } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RequestTable } from './request-table';

const VIEWS = [{ label: 'All', set: {} }, { label: 'Open', set: { open: 'true' } }, { label: 'Overdue', set: { overdue: 'true' } }, { label: 'Drafts', set: { status: 'draft' } }, { label: 'Completed', set: { status: 'completed' } }, { label: 'Archived', set: { archived: 'true' } }] as const;
export function RequestsPage() {
  const { can } = useSession(); const url = useUrlState(); const router = useRouter(); const members = useMembers(); const clients = useClientOptions();
  const signature = (o: Record<string, string>): string => ['open', 'overdue', 'status', 'archived'].map((k) => o[k] ?? '').join('|');
  const filtered = Object.keys(url.all).some((k) => !['page', 'pageSize', 'sort', 'order'].includes(k));
  return (
    <>
      <PageHeader title="Document requests" actions={can('requests.manage') && <Button asChild><Link href="/requests/new">New request</Link></Button>} />
      <div className="mb-3 flex gap-1 overflow-x-auto border-b" role="group" aria-label="Views">{VIEWS.map((v) => { const active = signature(url.all) === signature(v.set); return <button key={v.label} type="button" aria-pressed={active} onClick={() => url.set({ open: null, overdue: null, status: null, archived: null, ...v.set })} className={cn('-mb-px border-b-2 border-transparent px-3 py-2 whitespace-nowrap text-muted-foreground hover:text-foreground', active && 'border-primary font-medium text-foreground')}>{v.label}</button>; })}</div>
      <FilterBar>
        <SearchInput placeholder="Search requests" />
        <Picker className="w-auto min-w-36" clearable placeholder="Any client" {...clients} value={url.get('clientId')} onChange={(v) => url.set({ clientId: v })} aria-label="Filter by client" />
        <MultiPicker className="w-auto min-w-32" placeholder="Any status" noun="statuses" options={REQUEST_STATUSES.map((s) => ({ value: s, label: label(s) }))} value={url.get('status').split(',').filter(Boolean)} onChange={(v) => url.set({ status: v.join(',') })} aria-label="Filter by status" />
        <Picker className="w-auto min-w-40" clearable placeholder="Any accountant" options={members} value={url.get('assignedUserId')} onChange={(v) => url.set({ assignedUserId: v })} aria-label="Filter by accountant" />
        <MultiPicker className="w-auto min-w-32" placeholder="Any priority" noun="priorities" options={PRIORITIES.map((s) => ({ value: s, label: label(s) }))} value={url.get('priority').split(',').filter(Boolean)} onChange={(v) => url.set({ priority: v.join(',') })} aria-label="Filter by priority" />
      </FilterBar>
      <RequestTable params={url.all} empty={filtered ? <EmptyState title="No requests match these filters" action={<Button size="sm" variant="outline" onClick={() => router.replace('/requests')}>Clear filters</Button>} /> : <EmptyState icon={Send} title="Send your first document request" action={can('requests.manage') && <Button size="sm" asChild><Link href="/requests/new">New request</Link></Button>}>Pick a client and a template. DocChase emails a secure link and follows up for you.</EmptyState>} />
    </>
  );
}
