'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import type { OrganizationSettings } from '@docchase/types';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Confirm } from '@/components/common/confirm';
import { Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { Field, NativeSelect, applyServerErrors } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { hourLabel, quietHoursLabel, timezoneLabel } from '@/lib/timezone';
import { updateSettings } from './automation-api';
import { AutomationStatusPanel, isStatus, useAutomationStatus } from './automation-status';

const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: hourLabel(h) }));
const int = (min: number, max: number, what: string) => z.coerce.number({ error: `Enter ${what}` }).int(`Enter a whole number`).min(min, `Use ${min} to ${max}`).max(max, `Use ${min} to ${max}`);
/** Mirrors the backend rules (contract §2) so mistakes show before saving; the backend checks them again. */
export const automationFormSchema = z.object({
  reminderHour: int(0, 23, 'an hour'), maxReminders: int(0, 50, 'a number'), excludeWeekends: z.boolean(),
  quiet: z.boolean(), quietHoursStart: int(0, 23, 'an hour'), quietHoursEnd: int(0, 23, 'an hour'),
  overdueRepeatDays: z.union([z.literal('').transform(() => null), int(1, 30, 'a number of days')]).nullable(),
}).refine((v) => !v.quiet || v.quietHoursStart !== v.quietHoursEnd, { message: 'Quiet hours must start and end at different hours', path: ['quietHoursEnd'] });
type FormIn = z.input<typeof automationFormSchema>; type FormOut = z.output<typeof automationFormSchema>;

/** Only the automation fields are sent, so other organization settings are never overwritten from a stale copy. */
export const toPatch = (v: FormOut): Partial<OrganizationSettings> => ({
  reminderHour: v.reminderHour, maxReminders: v.maxReminders, excludeWeekends: v.excludeWeekends,
  quietHoursStart: v.quiet ? v.quietHoursStart : null, quietHoursEnd: v.quiet ? v.quietHoursEnd : null, overdueRepeatDays: v.overdueRepeatDays,
});

function ScheduleForm({ s, editable }: { s: OrganizationSettings; editable: boolean }) {
  const form = useForm<FormIn, unknown, FormOut>({ resolver: zodResolver(automationFormSchema), defaultValues: {
    reminderHour: s.reminderHour, maxReminders: s.maxReminders, excludeWeekends: s.excludeWeekends, quiet: s.quietHoursStart !== null && s.quietHoursEnd !== null,
    quietHoursStart: s.quietHoursStart ?? 20, quietHoursEnd: s.quietHoursEnd ?? 7, overdueRepeatDays: s.overdueRepeatDays ?? '',
  } });
  const save = useAction((v: FormOut) => updateSettings(toPatch(v)), { success: 'Automation settings saved', onSuccess: (saved) => form.reset({ ...form.getValues(), overdueRepeatDays: saved.overdueRepeatDays ?? '' }), onError: (e) => applyServerErrors(form, e) });
  const e = form.formState.errors; const v = useWatch({ control: form.control });
  return (
    <form noValidate onSubmit={form.handleSubmit((x) => save.mutate(x))}>
      <fieldset disabled={!editable || save.isPending} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Plan reminders for" error={e.reminderHour?.message} hint="Recurring requests are created at this hour too"><NativeSelect options={HOURS} {...form.register('reminderHour')} /></Field>
          <Field label="Most automatic reminders per request" error={e.maxReminders?.message} hint="0 turns automatic reminders off for new requests"><Input type="number" min={0} max={50} {...form.register('maxReminders')} /></Field>
          <Field label="Repeat overdue reminders every" optional error={e.overdueRepeatDays?.message} hint="Days after the last planned overdue reminder, up to the maximum. Leave empty to stop after the schedule."><Input type="number" min={1} max={30} placeholder="Do not repeat" {...form.register('overdueRepeatDays')} /></Field>
          <div className="flex items-end pb-2"><Controller control={form.control} name="excludeWeekends" render={({ field }) => <label className="flex items-center gap-2"><Switch checked={field.value} onCheckedChange={field.onChange} />Move reminders off weekends</label>} /></div>
        </div>
        <div className="rounded-md border p-3">
          <Controller control={form.control} name="quiet" render={({ field }) => <label className="flex items-center gap-2 font-medium"><Switch checked={field.value} onCheckedChange={field.onChange} />Quiet hours</label>} />
          <p className="mt-1 text-xs text-muted-foreground">Nothing automatic is sent from the start hour until the end hour. They can run overnight, for example 20:00 to 07:00.</p>
          {v.quiet && <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Quiet from" error={e.quietHoursStart?.message}><NativeSelect options={HOURS} {...form.register('quietHoursStart')} /></Field>
            <Field label="Quiet until" error={e.quietHoursEnd?.message} hint={e.quietHoursEnd ? undefined : quietHoursLabel(Number(v.quietHoursStart), Number(v.quietHoursEnd))}><NativeSelect options={HOURS} {...form.register('quietHoursEnd')} /></Field>
          </div>}
        </div>
        <p className="text-xs text-muted-foreground">Hours are in {timezoneLabel(s.timezone)}, your firm&apos;s timezone. The planned hour, weekends and repeats apply to reminders planned after you save; quiet hours apply to everything sent from now on.</p>
        {editable && <Button disabled={save.isPending || !form.formState.isDirty}>{save.isPending ? 'Saving…' : 'Save automation settings'}</Button>}
      </fieldset>
    </form>
  );
}

/** Explains what turning automation on or off really does, from the backend's documented behavior. */
function ToggleDialog({ next, open, onOpenChange, serverOff }: { next: boolean; open: boolean; onOpenChange: (o: boolean) => void; serverOff: boolean }) {
  const change = useAction(() => updateSettings({ automationEnabled: next }), { success: next ? 'Automation turned on for your firm' : 'Automation turned off for your firm' });
  return (
    <Confirm open={open} onOpenChange={onOpenChange} cancel="Cancel" busyLabel="Saving…" destructive={!next}
      title={next ? 'Turn on automation?' : 'Turn off automation?'} action={next ? 'Turn on automation' : 'Turn off automation'}
      description={next ? 'Automatic reminders and recurring requests will be emailed to your clients without anyone pressing send.' : 'Automatic reminders and recurring requests stop for your firm.'}
      onConfirm={() => change.mutateAsync()}>
      <ul className="list-disc space-y-1.5 pl-5 text-sm">
        {next ? <>
          <li>From the next scheduler run, about hourly, planned reminders go out to clients and recurring schedules create and send their requests.</li>
          <li>Nothing that piled up is sent in bulk. Overdue reminders more than 36 hours late and recurring periods more than 7 days late are recorded as missed instead. You can create missed recurring requests later from Automation history.</li>
          <li>Requests that are complete, cancelled or have nothing missing are never reminded.</li>
          {serverOff && <li className="text-warning">Automation is not running on the DocChase server right now, so nothing is sent until it is started there.</li>}
        </> : <>
          <li>No automatic reminders are emailed and no recurring requests are created for your firm.</li>
          <li>Planned reminders and schedules are kept. If you turn automation on again, items that fell due long before are recorded as missed rather than sent all at once.</li>
          <li>Manual reminders, sending requests yourself and other emails, such as rejections and confirmations, keep working.</li>
        </>}
      </ul>
    </Confirm>
  );
}

export function AutomationSettings() {
  const { can } = useSession(); const editable = can('settings.manage'); const settings = useApi<OrganizationSettings>('/settings'); const status = useAutomationStatus(); const [next, setNext] = useState<boolean | null>(null);
  const serverOff = isStatus(status.data) && (!status.data.server.enabled || !status.data.server.schedulerConfigured);
  return (
    <section id="automation" aria-label="Automation" className="scroll-mt-16 space-y-4">
      <AutomationStatusPanel />
      <Panel title="Automation for your firm" description="Scheduled reminders and recurring requests. One switch controls both.">
        <Load query={settings}>{(s) => <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2.5">
            <div><p className="font-medium" id="automation-toggle">Send scheduled emails automatically</p><p className="text-xs text-muted-foreground">{s.automationEnabled ? 'On. Reminders and recurring requests are sent when they fall due.' : 'Off. Nothing is sent automatically. Manual reminders still work.'}</p></div>
            <Switch aria-labelledby="automation-toggle" checked={s.automationEnabled} disabled={!editable || next !== null} onCheckedChange={(c) => setNext(c)} />
          </div>
          {!editable && <p className="text-sm text-muted-foreground">Only members who can manage organization settings can change these.</p>}
          <ScheduleForm key={JSON.stringify([s.reminderHour, s.maxReminders, s.excludeWeekends, s.quietHoursStart, s.quietHoursEnd, s.overdueRepeatDays])} s={s} editable={editable} />
        </div>}</Load>
      </Panel>
      {next !== null && <ToggleDialog next={next} open onOpenChange={(o) => !o && setNext(null)} serverOff={serverOff} />}
    </section>
  );
}
