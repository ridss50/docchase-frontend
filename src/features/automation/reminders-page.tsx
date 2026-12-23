'use client';
import type { Page, ReminderRow } from '@docchase/types';
import type { ColumnDef } from '@tanstack/react-table';
import { Bell } from 'lucide-react';
import { useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/common/page';
import { EmptyState } from '@/components/common/states';
import { Overdue, StatusBadge, Tag } from '@/components/common/status';
import { Picker } from '@/components/forms/picker';
import { DataTable, FilterBar, HIDE, SearchInput } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAction, useApi } from '@/hooks/use-api';
import { useMembers } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { AutomationNotice } from './automation-status';
import { ReminderDialog } from '@/features/emails/email-actions';
import { SimulateButton } from './simulate';

export function RemindersPage() {
  const { can } = useSession(); const url = useUrlState(); const query = useApi<Page<ReminderRow>>('/reminders', url.all, { keep: true, refetchInterval: 60_000 }); const manage = can('reminders.manage');
  const act = useAction(({ id, path }: { id: string; path: 'pause' | 'resume' }) => api.post(`/reminders/${id}/${path}`), { success: (_o, i) => (i.path === 'pause' ? 'Reminders paused' : 'Reminders resumed') }); const [remind, setRemind] = useState<string | null>(null);
  const columns: ColumnDef<ReminderRow, unknown>[] = [
    { id: 'client', header: 'Client', meta: { sort: 'clientName' }, cell: ({ row: { original: r } }) => <div className="min-w-0"><Link href={`/requests/${r.requestId}`} className="font-medium hover:underline">{r.clientName}</Link><p className="flex max-w-64 items-center gap-1.5 truncate text-xs text-muted-foreground">{r.requestTitle}{r.isOverdue && <Overdue />}</p></div> },
    { id: 'pending', header: 'Still missing', cell: ({ row: { original: r } }) => r.pendingDocuments.length ? <Tooltip><TooltipTrigger asChild><button type="button" className="text-left"><span className="block max-w-56 truncate">{r.pendingDocuments[0]}</span>{r.pendingDocuments.length > 1 && <span className="text-xs text-muted-foreground">and {r.pendingDocuments.length - 1} more</span>}</button></TooltipTrigger><TooltipContent><ul>{r.pendingDocuments.map((d) => <li key={d}>{d}</li>)}</ul></TooltipContent></Tooltip> : <span className="text-muted-foreground">Nothing</span> },
    { id: 'last', header: 'Last reminder', meta: { sort: 'lastReminderAt', className: HIDE.lg }, cell: ({ row }) => dateTime(row.original.lastReminderAt) },
    { id: 'next', header: 'Next reminder', meta: { sort: 'nextReminderAt', className: HIDE.md }, cell: ({ row: { original: r } }) => (r.remindersPaused ? <Tag tone="warning">Paused</Tag> : dateTime(r.nextReminderAt)) },
    { id: 'count', header: 'Sent', meta: { sort: 'reminderCount', className: HIDE.lg }, cell: ({ row: { original: r } }) => `${r.reminderCount} of ${r.maxReminders}` },
    { id: 'delivery', header: 'Delivery', meta: { className: HIDE.xl }, cell: ({ row }) => (row.original.deliveryStatus ? <StatusBadge status={row.original.deliveryStatus} /> : '—') },
    ...(manage ? [{ id: 'actions', header: () => <span className="sr-only">Actions</span>, cell: ({ row: { original: r } }: { row: { original: ReminderRow } }) => <div className="flex justify-end gap-1"><Button size="xs" variant="outline" disabled={!r.pendingDocuments.length} onClick={() => setRemind(r.requestId)}>Send now</Button><Button size="xs" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ id: r.requestId, path: r.remindersPaused ? 'resume' : 'pause' })}>{r.remindersPaused ? 'Resume' : 'Pause'}</Button></div> }] : []),
  ];
  return <><PageHeader title="Reminders" description={<>Open requests and their reminder schedule. Only missing documents are ever mentioned. <AutomationNotice className="mt-1" /></>} actions={<><SimulateButton job="reminders" />{can('reminders.manage', 'automation.manage') && <><Button variant="outline" asChild><Link href="/automation?type=reminder">Reminder history</Link></Button><Button variant="outline" asChild><Link href="/automation?type=reminder&status=failed,skipped">Failed or skipped</Link></Button></>}{can('settings.manage') && <Button variant="outline" asChild><Link href="/settings/organization#automation">Reminder settings</Link></Button>}</>} /><FilterBar><SearchInput placeholder="Search client or request" /><Picker className="w-auto min-w-40" clearable placeholder="Any accountant" options={useMembers()} value={url.get('assignedUserId')} onChange={(v) => url.set({ assignedUserId: v })} aria-label="Filter by accountant" /><Button variant={url.get('overdue') ? 'secondary' : 'outline'} aria-pressed={!!url.get('overdue')} onClick={() => url.set({ overdue: url.get('overdue') ? null : 'true' })}>Overdue only</Button></FilterBar><DataTable query={query} columns={columns} rowId={(r) => r.requestId} empty={<EmptyState icon={Bell} title="Nothing to chase">Reminders are planned as soon as you send a request.</EmptyState>} />{remind && <ReminderDialog requestId={remind} open onOpenChange={(o) => !o && setRemind(null)} />}</>;
}
