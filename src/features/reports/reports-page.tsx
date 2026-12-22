'use client';
import { REQUEST_STATUSES } from '@docchase/shared';
import type { Report, ReportColumn, ReportMetrics } from '@docchase/types';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { PageHeader, Panel } from '@/components/common/page';
import { EmptyState, Load } from '@/components/common/states';
import { DateRangePicker, rangePresets } from '@/components/forms/date-picker';
import { MultiPicker, Picker } from '@/components/forms/picker';
import { FilterBar } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAction, useApi } from '@/hooks/use-api';
import { useCategories, useClientOptions, useMembers } from '@/hooks/use-options';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { bytes, formatDate, label } from '@/lib/format';
import { cn } from '@/lib/utils';

const cell = (c: ReportColumn, v: string | number | null | undefined): string => (v === null || v === undefined ? '—' : c.type === 'percent' ? `${v}%` : c.type === 'date' ? formatDate(String(v)) : c.type === 'bytes' ? bytes(Number(v)) : c.type === 'number' ? Number(v).toLocaleString() : String(v));
function ReportTable({ report }: { report: Report }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null); const [limit, setLimit] = useState(100); if (!report.rows.length) return <EmptyState title="No results for these filters">Try a longer date range.</EmptyState>;
  const rows = sort ? [...report.rows].sort((a, b) => { const [x, y] = [a[sort.key], b[sort.key]]; if (x === null || x === undefined) return 1; if (y === null || y === undefined) return -1; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort.dir; }) : report.rows;
  return <div className="relative overflow-x-auto"><table className="w-full"><thead><tr className="border-b text-xs text-muted-foreground">{report.columns.map((c) => <th key={c.key} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined} className={cn('px-3 py-2 font-medium whitespace-nowrap first:pl-4', c.type === 'text' ? 'text-left' : 'text-right')}><button type="button" className="hover:text-foreground" onClick={() => setSort({ key: c.key, dir: sort?.key === c.key && sort.dir === 1 ? -1 : 1 })}>{c.label}{sort?.key === c.key && (sort.dir === 1 ? ' ↑' : ' ↓')}</button></th>)}</tr></thead><tbody>{rows.slice(0, limit).map((r, i) => <tr key={i} className="border-b last:border-0 hover:bg-accent/50">{report.columns.map((c) => <td key={c.key} className={cn('px-3 py-2 first:pl-4', c.type === 'text' ? 'max-w-80 truncate' : 'text-right whitespace-nowrap')}>{cell(c, r[c.key])}</td>)}</tr>)}</tbody></table>{rows.length > limit && <div className="border-t p-3 text-center"><Button size="sm" variant="outline" onClick={() => setLimit(limit + 200)}>Show more of {rows.length}</Button></div>}</div>;
}
export function ReportsPage() {
  const url = useUrlState(); const clients = useClientOptions(); const members = useMembers(); const categories = useCategories(); const list = useApi<{ key: string; title: string }[]>('/reports'); const key = url.get('report') || 'client-completion'; const year = new Date().getFullYear(); const preset = { from: `${year}-01-01`, to: rangePresets()[0]!.range.to };
  const range = { from: url.get('from') || preset.from, to: url.get('to') || preset.to }; const params = { ...range, clientId: url.get('clientId'), assignedUserId: url.get('assignedUserId'), categoryId: url.get('categoryId'), status: url.get('status') };
  const metrics = useApi<ReportMetrics>('/reports/metrics', params, { keep: true }); const report = useApi<Report>(`/reports/${key}`, params, { keep: true }); const save = useAction((format: string) => api.download(`/reports/${key}`, { params: { ...params, format } }));
  const show = (v: number | null, unit = ''): string => (v === null ? '—' : `${v.toLocaleString()}${unit}`);
  return (
    <>
      <PageHeader title="Reports and analytics" actions={<><DateRangePicker value={range} onChange={(r) => url.set({ from: r.from, to: r.to })} /><DropdownMenu><DropdownMenuTrigger asChild><Button disabled={save.isPending}><Download />{save.isPending ? 'Preparing…' : 'Export'}</Button></DropdownMenuTrigger><DropdownMenuContent align="end">{[['csv', 'CSV'], ['xlsx', 'Excel'], ['pdf', 'PDF']].map(([f, l]) => <DropdownMenuItem key={f} onSelect={() => save.mutate(f!)}>{l}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu></>} />
      <FilterBar><Picker className="w-auto min-w-36" clearable placeholder="Any client" {...clients} value={url.get('clientId')} onChange={(v) => url.set({ clientId: v })} aria-label="Filter by client" /><Picker className="w-auto min-w-40" clearable placeholder="Any accountant" options={members} value={url.get('assignedUserId')} onChange={(v) => url.set({ assignedUserId: v })} aria-label="Filter by accountant" /><Picker className="w-auto min-w-36" clearable placeholder="Any category" options={categories} value={url.get('categoryId')} onChange={(v) => url.set({ categoryId: v })} aria-label="Filter by category" /><MultiPicker className="w-auto min-w-32" placeholder="Any status" noun="statuses" options={REQUEST_STATUSES.filter((s) => s !== 'draft').map((s) => ({ value: s, label: label(s) }))} value={url.get('status').split(',').filter(Boolean)} onChange={(v) => url.set({ status: v.join(',') })} aria-label="Filter by status" /></FilterBar>
      <Load query={metrics}>{(m) => <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-5">{([['Requests created', show(m.totalCreated)], ['Completed', show(m.totalCompleted)], ['Days to complete', show(m.avgDaysToComplete)], ['Completed on time', show(m.onTimeRate, '%')], ['Approved first time', show(m.firstPassApprovalRate, '%')], ['Reminders sent', show(m.remindersSent)], ['Reminders per request', show(m.avgRemindersPerRequest)], ['Missing documents', show(m.missingDocuments)], ['Rejections', show(m.rejectedDocuments)], ['Repeatedly late clients', show(m.repeatLateClients)]] as const).map(([k, v]) => <div key={k} className="bg-card px-4 py-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-0.5 text-lg font-semibold tracking-tight">{v}</dd></div>)}</dl>}</Load>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]"><nav aria-label="Reports" className="min-w-0"><ul className="flex gap-1 overflow-x-auto lg:flex-col">{list.data?.map((r) => <li key={r.key}><button type="button" aria-current={r.key === key ? 'page' : undefined} onClick={() => url.set({ report: r.key })} className={cn('w-full rounded-md px-3 py-1.5 text-left whitespace-nowrap hover:bg-accent', r.key === key && 'bg-secondary font-medium')}>{r.title}</button></li>)}</ul></nav><Load query={report}>{(r) => <Panel title={r.title} description={r.formula} bodyClass="px-0 pb-0"><ReportTable key={r.key} report={r} /></Panel>}</Load></div>
    </>
  );
}
