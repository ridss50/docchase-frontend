'use client';
import { formatPeriod } from '@docchase/shared';
import { useQuery } from '@tanstack/react-query';
import { Eye } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ErrorState, Loading } from '@/components/common/states';
import { Tag } from '@/components/common/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ApiError } from '@/lib/api';
import { dateTime, plural } from '@/lib/format';
import { previewRun, type AutomationPreview } from './automation-api';

const ACTION: Record<string, [string, 'success' | 'info' | 'warning' | 'neutral']> = {
  send: ['Would send', 'success'], escalate: ['Would notify accountant', 'info'], skip: ['Would skip', 'neutral'], defer: ['Would wait', 'warning'],
  generate: ['Would create', 'success'], missed: ['Would record as missed', 'warning'], none: ['Nothing to do', 'neutral'],
};
const period = (key: string): string => { const [a, b] = key.split('_'); return a && b ? formatPeriod(a, b) : key; };

/** GET /automation/preview: what the scheduler would do at this moment. It only reads; nothing is sent or created. */
export function AutomationPreviewButton() {
  const [open, setOpen] = useState(false);
  // Fetched only while the dialog is open, and fresh every time it opens.
  const query = useQuery<AutomationPreview, ApiError>({ queryKey: ['/automation/preview'], queryFn: previewRun, enabled: open, retry: false, gcTime: 0, staleTime: 0 });
  const p = query.data;
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}><Eye />Preview next run</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>Preview of the next run</DialogTitle><DialogDescription>What the scheduler would do if it ran at this moment. This is only a preview: nothing is sent or created.</DialogDescription></DialogHeader>
          {query.error ? <ErrorState error={query.error} retry={() => void query.refetch()} /> : !p ? <Loading rows={4} /> : (
            <div className="space-y-5 text-sm">
              {p.timeLimitReached && <p className="rounded-md bg-warning/10 px-3 py-2">The preview stopped early because there is a lot to process. The real run continues where it stops.</p>}
              <section aria-label="Recurring requests"><h3 className="mb-2 font-semibold">Recurring requests <span className="font-normal text-muted-foreground">({plural(p.recurring.due, 'schedule')} due)</span></h3>
                {p.recurring.items.length ? <ul className="divide-y rounded-md border">{p.recurring.items.map((i) => { const [text, tone] = ACTION[i.action] ?? [i.action, 'neutral' as const]; return (
                  <li key={i.scheduleId} className="space-y-0.5 px-3 py-2"><div className="flex flex-wrap items-center gap-2"><Link href={`/recurring?open=${i.scheduleId}`} className="min-w-0 flex-1 font-medium hover:underline">{i.scheduleName ?? 'Schedule'}</Link><Tag tone={tone}>{text}</Tag></div>
                    {i.generated.length > 0 && <p className="text-xs text-muted-foreground">{i.generated.map(period).join(', ')} for {plural(i.clients, 'client')}</p>}
                    {i.missed.length > 0 && <p className="text-xs text-warning">Missed: {i.missed.map(period).join(', ')}</p>}
                    {i.reason && <p className="text-xs text-muted-foreground">{i.reason}</p>}</li>); })}</ul> : <p className="text-muted-foreground">No recurring request is due.</p>}
              </section>
              <section aria-label="Reminders"><h3 className="mb-2 font-semibold">Reminders <span className="font-normal text-muted-foreground">({plural(p.reminders.due, 'reminder')} due)</span></h3>
                {p.reminders.items.length ? <ul className="divide-y rounded-md border">{p.reminders.items.map((i) => { const [text, tone] = ACTION[i.action] ?? [i.action, 'neutral' as const]; return (
                  <li key={i.reminderId} className="space-y-0.5 px-3 py-2"><div className="flex flex-wrap items-center gap-2"><Link href={`/requests/${i.requestId}`} className="min-w-0 flex-1 font-medium hover:underline">{i.clientName ?? 'Client'}<span className="block text-xs font-normal text-muted-foreground">{i.requestTitle}</span></Link><Tag tone={tone}>{text}</Tag></div>
                    <p className="text-xs text-muted-foreground">Planned for {dateTime(i.scheduledFor)}{i.recipients ? `, to ${plural(i.recipients, 'contact')}` : ''}{i.emailType === 'overdue_reminder' ? ', overdue reminder' : ''}</p>
                    {i.reason && <p className="text-xs text-muted-foreground">{i.reason}</p>}</li>); })}</ul> : <p className="text-muted-foreground">No reminder is due.</p>}
              </section>
              {p.emails.waiting > 0 && <p className="text-muted-foreground">{plural(p.emails.waiting, 'email is', 'emails are')} waiting for an automatic retry.</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
