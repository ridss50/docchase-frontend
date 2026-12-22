'use client';
import { FlaskConical } from 'lucide-react';
import { useState } from 'react';
import { DatePicker } from '@/components/forms/date-picker';
import { Field } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAction } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { toIso } from '@/lib/format';

interface Out { recurring: { created: number; failed: number } | null; reminders: { queued: number; skipped: number } | null }
/** Only rendered when the API runs with development tools enabled. */
export function SimulateButton({ job }: { job: 'reminders' | 'recurring' }) {
  const { devTools, can } = useSession(); const [open, setOpen] = useState(false); const [date, setDate] = useState(toIso(new Date()));
  const run = useAction(() => api.post<Out>('/dev/simulate', { job, asOf: date }), { success: (o) => (o.recurring ? `${o.recurring.created} requests created, ${o.recurring.failed} failed` : `${o.reminders?.queued ?? 0} reminders sent, ${o.reminders?.skipped ?? 0} skipped`), onSuccess: () => setOpen(false) });
  if (!devTools || !can('automation.manage')) return null;
  return <><Button variant="outline" onClick={() => setOpen(true)}><FlaskConical />Simulate a date</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Simulate a date</DialogTitle><DialogDescription>Development only. Runs everything that would be due by the end of this day, for this organization. {job === 'recurring' ? 'It creates real requests in your local database.' : 'Emails go to Mailpit.'}</DialogDescription></DialogHeader><Field label="Pretend today is"><DatePicker value={date} onChange={(v) => v && setDate(v)} /></Field><DialogFooter><Button disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? 'Running…' : 'Run jobs'}</Button></DialogFooter></DialogContent></Dialog></>;
}
