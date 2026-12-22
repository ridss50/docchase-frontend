'use client';
import type { DocumentRow, Page } from '@docchase/types';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckSquare } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/common/page';
import { EmptyState } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status';
import { DateRangePicker } from '@/components/forms/date-picker';
import { MultiPicker, Picker } from '@/components/forms/picker';
import { DataTable, FilterBar, HIDE, SearchInput } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { VALIDATION_OPTIONS } from '@/features/documents/documents-page';
import { useApi } from '@/hooks/use-api';
import { useCategories, useClientOptions, useMembers } from '@/hooks/use-options';
import { useUrlState } from '@/hooks/use-url-state';
import { ago, formatPeriod, toIso } from '@/lib/format';

const columns: ColumnDef<DocumentRow, unknown>[] = [
  { id: 'client', header: 'Client', meta: { sort: 'clientName' }, cell: ({ row }) => <span className="font-medium">{row.original.clientName}</span> },
  { id: 'document', header: 'Document', meta: { sort: 'displayName' }, cell: ({ row }) => <span className="block max-w-60 truncate">{row.original.displayName}</span> },
  { id: 'category', header: 'Category', meta: { sort: 'categoryName', className: HIDE.lg }, cell: ({ row }) => row.original.categoryName ?? '—' },
  { id: 'period', header: 'Period', meta: { sort: 'periodStart', className: HIDE.md }, cell: ({ row: { original: d } }) => formatPeriod(d.periodStart, d.periodEnd) },
  { id: 'uploaded', header: 'Uploaded', meta: { sort: 'uploadedAt', className: HIDE.md }, cell: ({ row }) => ago(row.original.uploadedAt) },
  { id: 'type', header: 'Type', meta: { sort: 'extension', className: HIDE.xl }, cell: ({ row }) => <span className="uppercase">{row.original.extension}</span> },
  { id: 'validation', header: 'Checks', meta: { sort: 'validationStatus' }, cell: ({ row }) => <StatusBadge status={row.original.validationStatus} /> },
  { id: 'reviewer', header: 'Reviewer', meta: { sort: 'reviewerName', className: HIDE.lg }, cell: ({ row }) => row.original.reviewerName ?? 'Unassigned' },
  { id: 'status', header: 'Status', meta: { sort: 'status', className: HIDE.md }, cell: ({ row }) => <StatusBadge status={row.original.status} /> },
];
export function ReviewQueue() {
  const url = useUrlState(); const router = useRouter(); const query = useApi<Page<DocumentRow>>('/reviews', url.all, { keep: true, refetchInterval: 20_000 }); const clients = useClientOptions(); const first = query.data?.data[0];
  return (
    <>
      <PageHeader title="Review queue" description="Oldest submissions first" actions={first && <Button onClick={() => router.push(`/review/${first.id}`)}>Start reviewing</Button>} />
      <FilterBar>
        <SearchInput placeholder="Search the queue" />
        <Picker className="w-auto min-w-36" clearable placeholder="Any client" {...clients} value={url.get('clientId')} onChange={(v) => url.set({ clientId: v })} aria-label="Filter by client" />
        <Picker className="w-auto min-w-36" clearable placeholder="Any reviewer" options={useMembers()} value={url.get('assignedUserId')} onChange={(v) => url.set({ assignedUserId: v })} aria-label="Filter by reviewer" />
        <Picker className="w-auto min-w-36" clearable placeholder="Any category" options={useCategories()} value={url.get('categoryId')} onChange={(v) => url.set({ categoryId: v })} aria-label="Filter by category" />
        <MultiPicker className="w-auto min-w-32" placeholder="Any check result" noun="results" options={VALIDATION_OPTIONS} value={url.get('validation').split(',').filter(Boolean)} onChange={(v) => url.set({ validation: v.join(',') })} aria-label="Filter by check result" />
        <MultiPicker className="w-auto min-w-32" placeholder="Under review" noun="statuses" options={[{ value: 'under_review', label: 'Under review' }, { value: 'uploaded', label: 'Not submitted yet' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} value={url.get('status').split(',').filter(Boolean)} onChange={(v) => url.set({ status: v.join(',') })} aria-label="Filter by review status" />
        <DateRangePicker value={{ from: url.get('uploadedFrom') || '2020-01-01', to: url.get('uploadedTo') || toIso(new Date()) }} onChange={(r) => url.set({ uploadedFrom: r.from, uploadedTo: r.to })} />
      </FilterBar>
      <DataTable query={query} columns={columns} rowId={(d) => d.id} rowLabel={(d) => `Review ${d.displayName} from ${d.clientName}`} onRowClick={(d) => router.push(`/review/${d.id}`)} empty={<EmptyState icon={CheckSquare} title="Nothing to review">New submissions appear here automatically.</EmptyState>} />
    </>
  );
}
