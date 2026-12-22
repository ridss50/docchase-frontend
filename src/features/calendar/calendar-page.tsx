'use client';
import { PRIORITIES, addDays, dateInTimezone, isoWeekday, makeDate, monthEnd, monthStart, parts } from '@docchase/shared';
import type { CalendarEvent } from '@docchase/types';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/common/page';
import { EmptyState, Load } from '@/components/common/states';
import { MultiPicker, Picker } from '@/components/forms/picker';
import { FilterBar } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useApi } from '@/hooks/use-api';
import { useClientOptions, useMembers } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { formatDate, label } from '@/lib/format';
import { cn } from '@/lib/utils';

const TYPES: Record<CalendarEvent['type'], [string, string]> = { overdue: ['Overdue', 'bg-destructive-fill'], deadline: ['Deadline', 'bg-primary'], review: ['Review task', 'bg-warning-fill'], reminder: ['Reminder', 'bg-info'], recurring: ['Recurring request', 'bg-success-fill'] };
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const Chip = ({ e, wrap }: { e: CalendarEvent; wrap?: boolean }) => <Link href={e.link} title={`${TYPES[e.type][0]}: ${e.title}, ${e.subtitle}`} className="flex items-start gap-1.5 rounded px-1 py-0.5 text-xs hover:bg-accent"><span className={cn('mt-1 size-2 shrink-0 rounded-full', TYPES[e.type][1])} aria-hidden /><span className="sr-only">{TYPES[e.type][0]}</span><span className={cn('min-w-0', !wrap && 'truncate')}>{e.title}{wrap && <span className="block text-muted-foreground">{e.subtitle}</span>}</span></Link>;

export function CalendarPage() {
  const { settings } = useSession(); const url = useUrlState(); const today = dateInTimezone(new Date(), settings?.timezone ?? 'UTC'); const view = url.get('view') || 'month'; const at = url.get('date') || today; const p = parts(at); const clients = useClientOptions();
  const weekStart = addDays(at, 1 - isoWeekday(at)); const first = monthStart(at); const gridStart = addDays(first, 1 - isoWeekday(first)); const gridEnd = addDays(monthEnd(at), 7 - isoWeekday(monthEnd(at)));
  const range = view === 'month' ? { from: gridStart, to: gridEnd } : view === 'week' ? { from: weekStart, to: addDays(weekStart, 6) } : { from: at, to: addDays(at, 30) };
  const query = useApi<CalendarEvent[]>('/calendar', { ...range, clientId: url.get('clientId'), assignedUserId: url.get('assignedUserId'), status: url.get('status'), priority: url.get('priority') }, { keep: true });
  const move = (n: number): void => url.set({ date: view === 'month' ? makeDate(p.year, p.month + n, 1) : addDays(at, n * (view === 'week' ? 7 : 30)) });
  const title = view === 'month' ? new Date(p.year, p.month - 1).toLocaleDateString('en', { month: 'long', year: 'numeric' }) : `${formatDate(range.from)} – ${formatDate(range.to)}`;
  const days: string[] = []; for (let d = range.from; d <= range.to; d = addDays(d, 1)) days.push(d);
  return (
    <>
      <PageHeader title="Calendar" description={`Dates use ${settings?.timezone ?? 'UTC'}`} actions={<div className="inline-flex rounded-md border bg-card p-0.5" role="group" aria-label="Calendar view">{(['month', 'week', 'agenda'] as const).map((v) => <Button key={v} size="sm" variant={view === v ? 'secondary' : 'ghost'} aria-pressed={view === v} onClick={() => url.set({ view: v === 'month' ? null : v })}>{label(v)}</Button>)}</div>} />
      <FilterBar>
        <div className="flex items-center gap-1"><Button variant="outline" size="icon" aria-label="Previous" onClick={() => move(-1)}><ChevronLeft /></Button><Button variant="outline" size="icon" aria-label="Next" onClick={() => move(1)}><ChevronRight /></Button><Button variant="outline" onClick={() => url.set({ date: null })}>Today</Button></div><h2 className="mr-auto px-1 text-base font-semibold" aria-live="polite">{title}</h2>
        <Picker className="w-auto min-w-36" clearable placeholder="Any client" {...clients} value={url.get('clientId')} onChange={(v) => url.set({ clientId: v })} aria-label="Filter by client" /><Picker className="w-auto min-w-36" clearable placeholder="Any accountant" options={useMembers()} value={url.get('assignedUserId')} onChange={(v) => url.set({ assignedUserId: v })} aria-label="Filter by accountant" />
        <MultiPicker className="w-auto min-w-32" placeholder="Any status" noun="statuses" options={['sent', 'viewed', 'in_progress', 'submitted', 'under_review', 'changes_requested', 'completed'].map((s) => ({ value: s, label: label(s) }))} value={url.get('status').split(',').filter(Boolean)} onChange={(v) => url.set({ status: v.join(',') })} aria-label="Filter by status" />
        <MultiPicker className="w-auto min-w-32" placeholder="Any priority" noun="priorities" options={PRIORITIES.map((s) => ({ value: s, label: label(s) }))} value={url.get('priority').split(',').filter(Boolean)} onChange={(v) => url.set({ priority: v.join(',') })} aria-label="Filter by priority" />
      </FilterBar>
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{Object.values(TYPES).map(([l, c]) => <li key={l} className="flex items-center gap-1.5"><span className={cn('size-2 rounded-full', c)} />{l}</li>)}</ul>
      <Load query={query}>{(events) => {
        const on = (d: string): CalendarEvent[] => events.filter((e) => e.date === d);
        if (view === 'agenda') { const filled = days.filter((d) => on(d).length); return <div className="rounded-lg border bg-card">{filled.length ? <ul className="divide-y">{filled.map((d) => <li key={d} className="grid gap-2 px-4 py-3 sm:grid-cols-[9rem_1fr]"><p className={cn('font-medium', d === today && 'text-link')}>{DAYS[isoWeekday(d) - 1]}, {formatDate(d)}</p><div className="space-y-1">{on(d).map((e) => <Chip key={e.id} e={e} wrap />)}</div></li>)}</ul> : <EmptyState title="Nothing planned in this period" />}</div>; }
        const limit = view === 'week' ? 100 : 3;
        return <div className="relative overflow-x-auto rounded-lg border bg-border"><div className="grid min-w-[44rem] grid-cols-7 gap-px">{DAYS.map((d) => <div key={d} className="bg-card px-2 py-1.5 text-xs font-medium text-muted-foreground">{d}</div>)}{days.map((d) => { const list = on(d); const outside = view === 'month' && d.slice(0, 7) !== at.slice(0, 7); return <div key={d} className={cn('min-w-0 bg-card p-1', view === 'week' ? 'min-h-96' : 'min-h-28', outside && 'bg-background')}><p className={cn('mb-0.5 px-1 text-xs', outside && 'text-muted-foreground')}><time dateTime={d} className={cn(d === today && 'rounded bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground')}>{Number(d.slice(8))}</time></p>{list.slice(0, limit).map((e) => <Chip key={e.id} e={e} wrap={view === 'week'} />)}{list.length > limit && <Popover><PopoverTrigger className="rounded px-1 text-xs font-medium text-link hover:underline">{list.length - limit} more</PopoverTrigger><PopoverContent className="max-h-80 w-72 overflow-y-auto p-2"><p className="mb-1 px-1 font-medium">{formatDate(d)}</p>{list.map((e) => <Chip key={e.id} e={e} wrap />)}</PopoverContent></Popover>}</div>; })}</div></div>;
      }}</Load>
    </>
  );
}
