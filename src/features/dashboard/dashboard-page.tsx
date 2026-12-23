'use client';
import { AutomationStrip } from '@/features/automation/automation-status';
import { MONTH_NAMES } from '@docchase/shared';
import type { Dashboard, DashboardCard } from '@docchase/types';
import { ArrowDownRight, ArrowUpRight, Check, Circle } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/charts/chart-card';
import { Meter, PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { StatusBadge } from '@/components/common/status';
import { DateRangePicker, rangePresets } from '@/components/forms/date-picker';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { ago, dateTime, formatDate, label, plural } from '@/lib/format';
import { cn } from '@/lib/utils';

const month = (m: string): string => MONTH_NAMES[Number(m.slice(5, 7)) - 1]?.slice(0, 3) ?? m;

function StatCard({ card }: { card: DashboardCard }) {
  const diff = card.previous === null ? null : card.value - card.previous; const unit = card.unit === 'percent' ? '%' : '';
  const good = diff !== null && diff !== 0 && (diff > 0) !== !!card.lowerIsBetter; const Icon = (diff ?? 0) > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <Link href={card.href} className="group bg-card px-4 py-3 hover:bg-accent/50">
      <p className="text-muted-foreground group-hover:text-foreground">{card.label}</p>
      <p className="mt-0.5 text-2xl font-semibold tracking-tight">{card.value.toLocaleString()}{unit}</p>
      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
        {diff === null ? 'As of now' : diff === 0 ? 'Same as the previous period' : <><span className={cn('inline-flex items-center font-medium', good ? 'text-success' : 'text-destructive')}><Icon className="size-3.5" aria-hidden />{Math.abs(diff)}{card.unit === 'percent' ? ' pts' : ''}</span>from {card.previous}{unit}</>}
      </p>
    </Link>
  );
}
function List<T>({ title, href, linkLabel, items, empty, children }: { title: string; href?: string; linkLabel?: string; items: T[]; empty: string; children: (item: T) => ReactNode }) {
  return <Panel title={title} action={href && <Link href={href} className="text-xs font-medium text-link hover:underline">{linkLabel ?? 'View all'}</Link>} bodyClass="px-2 pb-2">{items.length ? <ul>{items.map(children)}</ul> : <p className="px-2 py-6 text-center text-muted-foreground">{empty}</p>}</Panel>;
}
const Row = ({ href, title, sub, end }: { href: string; title: ReactNode; sub: ReactNode; end?: ReactNode }) => <li><Link href={href} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-accent"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{title}</span><span className="block truncate text-xs text-muted-foreground">{sub}</span></span>{end && <span className="shrink-0 text-right text-xs text-muted-foreground">{end}</span>}</Link></li>;

function OnboardingChecklist() {
  const { organization, can } = useSession(); const show = !organization?.onboardingCompletedAt && can('settings.manage');
  const { data } = useApi<Record<'hasDetails' | 'hasBranding' | 'hasClient' | 'hasRequest' | 'hasTeam', boolean>>(show ? '/organizations/current/checklist' : null);
  const dismiss = useAction(() => api.patch('/organizations/current/onboarding', { step: 8, completed: true }), { success: 'Checklist hidden' });
  if (!show || !data) return null;
  const steps = [{ done: data.hasDetails, text: 'Tell us about your firm', href: '/onboarding' }, { done: data.hasBranding, text: 'Add your logo and brand color', href: '/settings/branding' }, { done: data.hasClient, text: 'Add your first client', href: '/clients?new=1' }, { done: data.hasRequest, text: 'Send your first document request', href: '/requests/new' }, { done: data.hasTeam, text: 'Invite a colleague', href: '/team?invite=1' }];
  const done = steps.filter((s) => s.done).length;
  return <Panel title="Finish setting up" description={`${done} of ${steps.length} done`} className="mb-4" action={<div className="flex gap-1"><Button asChild size="sm" variant="outline"><Link href="/onboarding">Continue setup</Link></Button><Button size="sm" variant="ghost" onClick={() => dismiss.mutate()}>Hide</Button></div>}><ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">{steps.map((s) => <li key={s.text}><Link href={s.href} className={cn('flex items-center gap-2 rounded py-1 hover:text-link', s.done && 'text-muted-foreground line-through')}>{s.done ? <Check className="size-4 text-success" /> : <Circle className="size-4 text-muted-foreground" />}{s.text}</Link></li>)}</ul></Panel>;
}
export function DashboardPage() {
  const { can } = useSession(); const url = useUrlState(); const fallback = rangePresets().find((p) => p.key === '30d')!.range;
  const range = { from: url.get('from') || fallback.from, to: url.get('to') || fallback.to };
  const query = useApi<Dashboard>('/dashboard', range, { keep: true, refetchInterval: 60_000 });
  return (
    <>
      <PageHeader title="Dashboard" actions={<>
        <DateRangePicker value={range} onChange={(r) => url.set({ from: r.from, to: r.to })} />
        {can('documents.review') && <Button asChild variant="outline"><Link href="/review">Review documents</Link></Button>}
        <Button asChild variant="outline"><Link href="/reminders">Send reminder</Link></Button>
        {can('requests.manage') && <Button asChild><Link href="/requests/new">New request</Link></Button>}
      </>} />
      <OnboardingChecklist />
      <AutomationStrip />
      <Load query={query} fallback={<div className="space-y-4"><Skeleton className="h-44" /><div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-72" /><Skeleton className="h-72" /><Skeleton className="h-72" /></div></div>}>
        {(d) => (
          <div className="space-y-4">
            <section aria-label="Key figures" className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4">{d.cards.map((c) => <StatCard key={c.key} card={c} />)}</section>
            <div className="grid gap-4 lg:grid-cols-3">
              <List title="Clients requiring attention" items={d.attention} empty="Nobody needs a nudge right now">{(a) => <Row key={a.clientId + a.reason} href={`/clients/${a.clientId}`} title={a.clientName} sub={a.reason} />}</List>
              <List title="Pending approvals" href="/review" linkLabel="Open queue" items={d.pendingApprovals} empty="The review queue is empty">{(a) => <Row key={a.id} href={`/review/${a.id}`} title={a.name} sub={a.clientName} end={ago(a.submittedAt)} />}</List>
              <List title="Upcoming deadlines" href="/calendar" linkLabel="Calendar" items={d.upcomingDeadlines} empty="No upcoming deadlines">{(a) => <Row key={a.id} href={`/requests/${a.id}`} title={a.clientName} sub={a.title} end={<>{formatDate(a.dueDate)}<Meter value={a.submissionPercent} label={`${a.clientName} progress`} className="mt-1 w-24" /></>} />}</List>
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              <ChartCard title="Document collection" description="Files uploaded and approved per month" kind="line" data={d.collectionTrend} x="month" xLabel={month} series={[{ key: 'uploaded', label: 'Uploaded', color: 1 }, { key: 'approved', label: 'Approved', color: 2 }]} empty="Uploads appear here once clients respond" />
              <ChartCard title="Received and pending" description="Required documents by the month they were requested" kind="stack" data={d.receivedVsPending} x="month" xLabel={month} series={[{ key: 'received', label: 'Received', color: 1 }, { key: 'pending', label: 'Pending', color: 3 }]} empty="No requests sent yet" />
              <ChartCard title="Request status" description="All requests that are not archived" kind="hbar" data={d.statusDistribution.map((s) => ({ ...s }))} x="status" xLabel={label} series={[{ key: 'count', label: 'Requests', color: 1 }]} empty="No requests sent yet" />
              <ChartCard title="Average collection time" description="Days from sending to completion, by completion month" kind="bar" data={d.collectionTime} x="month" xLabel={month} unit=" days" series={[{ key: 'days', label: 'Average', color: 1 }]} empty="Appears after your first completed request" />
              <ChartCard title="Overdue requests" description="Still open after their deadline at the end of each month" kind="line" data={d.overdueTrend} x="month" xLabel={month} series={[{ key: 'overdue', label: 'Overdue', color: 3 }]} empty="No overdue requests in this period" />
              <ChartCard title="Accountant workload" description="Open requests per person" kind="hbar" data={d.workload.map((w) => ({ name: w.name, openRequests: w.openRequests, overdue: w.overdue }))} x="name" series={[{ key: 'openRequests', label: 'Open', color: 1 }, { key: 'overdue', label: 'Overdue', color: 3 }]} empty="No assigned requests" />
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <List title="Overdue clients" href="/requests?overdue=true" items={d.overdueClients} empty="No client is overdue">{(a) => <Row key={a.clientId} href={`/clients/${a.clientId}`} title={a.clientName} sub={plural(a.overdueRequests, 'overdue request')} end={`Since ${formatDate(a.oldestDue)}`} />}</List>
              <List title="Recent uploads" href="/documents" items={d.recentUploads} empty="No uploads yet">{(a) => <Row key={a.id} href={`/review/${a.id}`} title={a.name} sub={`${a.clientName}, ${ago(a.uploadedAt)}`} end={<StatusBadge status={a.status} />} />}</List>
              <List title="Scheduled reminders" href="/reminders" items={d.scheduledReminders} empty="No reminders scheduled">{(a) => <Row key={a.requestId} href={`/requests/${a.requestId}`} title={a.clientName} sub={a.title} end={dateTime(a.scheduledFor)} />}</List>
              <List title="Recent activity" {...(can('activity.view') ? { href: '/activity' } : {})} items={d.recentActivity} empty="Nothing has happened yet">{(a) => <li key={a.id} className="px-2 py-2"><p className="truncate">{a.summary}</p><p className="text-xs text-muted-foreground">{a.actorName}, {ago(a.createdAt)}</p></li>}</List>
            </div>
          </div>
        )}
      </Load>
    </>
  );
}
