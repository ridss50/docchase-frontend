'use client';
import type { ActivityLog, Page } from '@docchase/types';
import type { ColumnDef } from '@tanstack/react-table';
import { useState } from 'react';
import { PageHeader } from '@/components/common/page';
import { EmptyState } from '@/components/common/states';
import { Tag } from '@/components/common/status';
import { DateRangePicker, rangePresets } from '@/components/forms/date-picker';
import { NativeSelect } from '@/components/forms/field';
import { Picker } from '@/components/forms/picker';
import { DataTable, FilterBar, HIDE, SearchInput } from '@/components/tables/data-table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApi } from '@/hooks/use-api';
import { useMembers } from '@/hooks/use-options';
import { useUrlState } from '@/hooks/use-url-state';
import { dateTime, label } from '@/lib/format';

const columns: ColumnDef<ActivityLog, unknown>[] = [
  { id: 'summary', header: 'What happened', cell: ({ row: { original: a } }) => <div><p className="max-w-md truncate font-medium">{a.summary}</p>{a.clientName && <p className="text-xs text-muted-foreground">{a.clientName}</p>}</div> },
  { id: 'actor', header: 'Who', meta: { sort: 'actorName' }, cell: ({ row: { original: a } }) => <span className="whitespace-nowrap">{a.actorName}{a.actorType !== 'user' && <Tag className="ml-1.5">{a.actorType === 'client' ? 'Client' : 'Automatic'}</Tag>}</span> },
  { id: 'action', header: 'Action', meta: { sort: 'action', className: HIDE.lg }, cell: ({ row }) => <code className="text-xs text-muted-foreground">{row.original.action}</code> },
  { id: 'at', header: 'When', meta: { sort: 'createdAt', className: HIDE.md }, cell: ({ row }) => <span className="whitespace-nowrap">{dateTime(row.original.createdAt)}</span> },
];
export function ActivityPage() {
  const url = useUrlState(); const query = useApi<Page<ActivityLog>>('/activity-logs', url.all, { keep: true }); const [open, setOpen] = useState<ActivityLog | null>(null); const fallback = rangePresets()[2]!.range;
  return <><PageHeader title="Activity logs" description="Every change made by your team, your clients and DocChase itself" /><FilterBar><SearchInput placeholder="Search activity" /><Picker className="w-auto min-w-40" clearable placeholder="Anyone" options={useMembers()} value={url.get('userId')} onChange={(v) => url.set({ userId: v })} aria-label="Filter by person" /><NativeSelect className="w-44" aria-label="Filter by type" placeholder="Any type" value={url.get('entityType')} onChange={(e) => url.set({ entityType: e.target.value })} options={['client', 'request', 'document', 'request_item', 'template', 'recurring_request', 'member', 'role', 'settings', 'organization'].map((v) => ({ value: v, label: label(v) }))} /><DateRangePicker value={{ from: url.get('from') || fallback.from, to: url.get('to') || fallback.to }} onChange={(r) => url.set({ from: r.from, to: r.to })} /></FilterBar><DataTable query={query} columns={columns} rowId={(a) => a.id} rowLabel={(a) => a.summary} onRowClick={setOpen} empty={<EmptyState title="No activity matches" />} />
    <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}><DialogContent><DialogHeader><DialogTitle>{open?.summary}</DialogTitle><DialogDescription>{open && `${open.actorName}, ${dateTime(open.createdAt)}`}</DialogDescription></DialogHeader>{open && Object.keys(open.changes).length ? <pre className="max-h-80 overflow-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(open.changes, null, 2)}</pre> : <p className="text-muted-foreground">No further details were recorded.</p>}</DialogContent></Dialog></>;
}
