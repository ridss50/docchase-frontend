'use client';
import type { Page, RequestRow } from '@docchase/types';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Meter } from '@/components/common/page';
import { Overdue, StatusBadge } from '@/components/common/status';
import { DataTable, HIDE } from '@/components/tables/data-table';
import { useApi } from '@/hooks/use-api';
import type { Params } from '@/lib/api';
import { formatDate, formatPeriod } from '@/lib/format';

const columns = (withClient: boolean): ColumnDef<RequestRow, unknown>[] => [
  { id: 'title', header: 'Request', meta: { sort: 'title' }, cell: ({ row: { original: r } }) => <div className="min-w-0"><Link href={`/requests/${r.id}`} className="font-medium hover:underline">{withClient ? r.clientName : r.title}</Link><p className="max-w-80 truncate text-xs text-muted-foreground">{withClient ? r.title : formatPeriod(r.periodStart, r.periodEnd)}</p></div> },
  { id: 'status', header: 'Status', meta: { sort: 'status' }, cell: ({ row: { original: r } }) => <span className="flex flex-wrap gap-1"><StatusBadge status={r.status} />{r.isOverdue && <Overdue />}</span> },
  { id: 'progress', header: 'Submitted', meta: { sort: 'submissionPercent', className: HIDE.md }, cell: ({ row: { original: r } }) => <div className="w-32"><Meter value={r.submissionPercent} label={`${r.title} submission progress`} /><p className="text-xs text-muted-foreground">{r.submittedCount} of {r.requiredTotal}, {r.approvedCount} approved</p></div> },
  { id: 'due', header: 'Due', meta: { sort: 'dueDate' }, cell: ({ row }) => <span className="whitespace-nowrap">{formatDate(row.original.dueDate)}</span> },
  { id: 'assigned', header: 'Accountant', meta: { sort: 'assignedUserName', className: HIDE.lg }, cell: ({ row }) => row.original.assignedUserName ?? <span className="text-muted-foreground">Unassigned</span> },
  { id: 'priority', header: 'Priority', meta: { sort: 'priority', className: HIDE.xl }, cell: ({ row }) => (row.original.priority === 'normal' ? <span className="text-muted-foreground">Normal</span> : <StatusBadge status={row.original.priority} />) },
];
export function RequestTable({ params, withClient = true, empty }: { params: Params; withClient?: boolean; empty: ReactNode }) {
  const router = useRouter(); const query = useApi<Page<RequestRow>>('/requests', params, { keep: true });
  return <DataTable query={query} columns={columns(withClient)} rowId={(r) => r.id} rowLabel={(r) => `${r.clientName}, ${r.title}`} onRowClick={(r) => router.push(`/requests/${r.id}`)} empty={empty} />;
}
