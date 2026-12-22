'use client';
import type { ClientRow, Page } from '@docchase/types';
import type { ColumnDef } from '@tanstack/react-table';
import { Download, Upload, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Confirm } from '@/components/common/confirm';
import { PageHeader } from '@/components/common/page';
import { EmptyState } from '@/components/common/states';
import { StatusBadge, Tag } from '@/components/common/status';
import { MultiPicker, Picker } from '@/components/forms/picker';
import { DataTable, FilterBar, HIDE, SearchInput } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { useAction, useApi } from '@/hooks/use-api';
import { useMembers } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { saveFile } from '@/lib/files';
import { formatDate, plural } from '@/lib/format';
import { ClientSheet } from './client-form';
import { ImportDialog } from './import-dialog';

const columns: ColumnDef<ClientRow, unknown>[] = [
  { id: 'company', header: 'Client', meta: { sort: 'companyName' }, cell: ({ row: { original: c } }) => <div className="min-w-0"><Link href={`/clients/${c.id}`} className="font-medium hover:underline">{c.companyName}</Link><p className="text-xs text-muted-foreground">{c.clientCode}, {c.contactPerson}</p></div> },
  { id: 'status', header: 'Status', meta: { sort: 'status' }, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
  { id: 'assigned', header: 'Accountant', meta: { sort: 'assignedUserName', className: HIDE.md }, cell: ({ row }) => row.original.assignedUserName ?? <span className="text-muted-foreground">Unassigned</span> },
  { id: 'open', header: 'Open requests', meta: { sort: 'openRequests', className: HIDE.md }, cell: ({ row: { original: c } }) => <span className="inline-flex items-center gap-1.5">{c.openRequests}{c.overdueRequests > 0 && <Tag tone="danger">{c.overdueRequests} overdue</Tag>}</span> },
  { id: 'missing', header: 'Missing', meta: { sort: 'missingDocuments' }, cell: ({ row }) => row.original.missingDocuments || <span className="text-muted-foreground">0</span> },
  { id: 'deadline', header: 'Next deadline', meta: { sort: 'nextDeadline', className: HIDE.lg }, cell: ({ row }) => formatDate(row.original.nextDeadline) },
  { id: 'tags', header: 'Tags', meta: { className: HIDE.xl }, cell: ({ row }) => <span className="flex flex-wrap gap-1">{row.original.tags.map((t) => <Tag key={t}>{t}</Tag>)}</span> },
];
export function ClientsPage() {
  const { can } = useSession(); const url = useUrlState(); const router = useRouter(); const members = useMembers();
  const { new: isNew, ...filters } = url.all; const query = useApi<Page<ClientRow>>('/clients', filters, { keep: true });
  const tags = useApi<{ id: string; name: string }[]>('/settings/tags').data ?? [];
  const [selected, setSelected] = useState<string[]>([]); const [importing, setImporting] = useState(false); const [archive, setArchive] = useState(false);
  const archivedView = url.get('status') === 'archived';
  const assign = useAction((userId: string | null) => api.post('/clients/bulk/assign', { clientIds: selected, userId }), { success: 'Clients reassigned', onSuccess: () => setSelected([]) });
  const toggle = useAction(() => api.post(`/clients/bulk/${archivedView ? 'restore' : 'archive'}`, { ids: selected }), { success: archivedView ? 'Clients restored' : 'Clients archived', onSuccess: () => setSelected([]) });
  const filtered = Object.keys(filters).some((k) => !['page', 'pageSize', 'sort', 'order'].includes(k));
  return (
    <>
      <PageHeader title="Clients" actions={<>{can('clients.manage') && <Button variant="outline" onClick={() => setImporting(true)}><Upload />Import</Button>}<Button variant="outline" onClick={() => void saveFile('/clients/export', { params: filters })}><Download />Export</Button>{can('clients.manage') && <Button onClick={() => url.set({ new: 1 }, true)}>Add client</Button>}</>} />
      <FilterBar>
        <SearchInput placeholder="Search clients" />
        <MultiPicker className="w-auto min-w-36" placeholder="Any status" noun="statuses" options={['active', 'onboarding', 'inactive', 'archived'].map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))} value={url.get('status').split(',').filter(Boolean)} onChange={(v) => { setSelected([]); url.set({ status: v.join(',') }); }} aria-label="Filter by status" />
        {can('clients.view_all') && <Picker className="w-auto min-w-40" clearable placeholder="Any accountant" options={[{ value: 'none', label: 'Unassigned' }, ...members]} value={url.get('assignedUserId')} onChange={(v) => url.set({ assignedUserId: v })} aria-label="Filter by accountant" />}
        <Picker className="w-auto min-w-28" clearable placeholder="Any tag" options={tags.map((t) => ({ value: t.id, label: t.name }))} value={url.get('tagId')} onChange={(v) => url.set({ tagId: v })} aria-label="Filter by tag" />
      </FilterBar>
      {selected.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2" role="region" aria-label="Selection actions">
          <span className="mr-auto font-medium">{plural(selected.length, 'client')} selected</span>
          {can('requests.manage') && !archivedView && <Button size="sm" onClick={() => { sessionStorage.setItem('docchase-bulk-clients', JSON.stringify(selected)); router.push('/requests/new?selection=1'); }}>Send request</Button>}
          {can('clients.assign') && !archivedView && <Picker className="h-8 w-44" placeholder="Assign to…" options={members} value={null} onChange={(v) => assign.mutate(v)} aria-label="Assign accountant" />}
          {can('clients.manage') && <Button size="sm" variant="outline" onClick={() => (archivedView ? toggle.mutate() : setArchive(true))}>{archivedView ? 'Restore' : 'Archive'}</Button>}
          <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
        </div>
      )}
      <DataTable query={query} columns={columns} rowId={(c) => c.id} rowLabel={(c) => c.companyName} onRowClick={(c) => router.push(`/clients/${c.id}`)} selected={selected} onSelect={setSelected}
        empty={filtered ? <EmptyState title="No clients match these filters" action={<Button size="sm" variant="outline" onClick={() => router.replace('/clients')}>Clear filters</Button>} /> : <EmptyState icon={Users} title="Add your first client" action={can('clients.manage') && <div className="flex gap-2"><Button size="sm" onClick={() => url.set({ new: 1 })}>Add client</Button><Button size="sm" variant="outline" onClick={() => setImporting(true)}>Import CSV</Button></div>}>{can('clients.manage') ? 'Add one by hand or import your list from a CSV file.' : 'Clients appear here when someone assigns them to you.'}</EmptyState>} />
      <ClientSheet open={isNew === '1'} onOpenChange={(o) => url.set({ new: o ? 1 : null }, true)} onDone={(id) => router.push(`/clients/${id}`)} />
      <ImportDialog open={importing} onOpenChange={setImporting} />
      <Confirm open={archive} onOpenChange={setArchive} title={`Archive ${plural(selected.length, 'client')}?`} description="Archived clients keep all documents and history. They stop receiving recurring requests and can be restored at any time." action="Archive" onConfirm={() => toggle.mutateAsync()} />
    </>
  );
}
