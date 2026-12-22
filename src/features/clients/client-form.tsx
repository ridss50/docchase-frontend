'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { CLIENT_BUSINESS_TYPES, MONTH_NAMES } from '@docchase/shared';
import type { ClientDetail } from '@docchase/types';
import { clientSchema, type ClientInput } from '@docchase/validation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Field, NativeSelect, applyServerErrors } from '@/components/forms/field';
import { Picker } from '@/components/forms/picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-api';
import { useMembers } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';

export function ClientForm({ client, onDone, footer }: { client?: ClientDetail; onDone: (id: string) => void; footer?: (busy: boolean) => React.ReactNode }) {
  const { settings, can } = useSession(); const members = useMembers(); const [duplicate, setDuplicate] = useState<string | null>(null);
  const form = useForm<ClientInput, unknown, z.output<typeof clientSchema>>({
    resolver: zodResolver(clientSchema),
    defaultValues: client ? { ...client, status: client.status === 'archived' ? 'active' : client.status, notes: '' } : { companyName: '', contactPerson: '', email: '', phone: '', currency: settings?.currency ?? 'USD', status: 'active', financialYearStartMonth: settings?.financialYearStartMonth ?? 1, tags: [], notes: '', assignedUserId: null },
  });
  const { errors } = form.formState;
  const save = useAction(async (v: z.output<typeof clientSchema>) => (client ? (await api.patch(`/clients/${client.id}`, v), { id: client.id }) : api.post<{ id: string }>('/clients', v)), {
    success: client ? 'Client saved' : 'Client added', onSuccess: (r) => onDone(r.id), onError: (e) => { if (e.code === 'POSSIBLE_DUPLICATE') { setDuplicate(e.message); return true; } return applyServerErrors(form, e); },
  });
  const text = (name: 'companyName' | 'contactPerson' | 'email' | 'phone' | 'industry' | 'country' | 'currency' | 'taxId' | 'clientCode', label: string, extra: { optional?: boolean; type?: string; hint?: string } = {}) => <Field label={label} error={errors[name]?.message} optional={!!extra.optional} hint={extra.hint}><Input type={extra.type ?? 'text'} {...form.register(name, { setValueAs: (v: string | null) => v ?? '' })} /></Field>;
  return (
    <form id="client-form" noValidate className="flex min-h-0 flex-1 flex-col" onSubmit={form.handleSubmit((v) => save.mutate({ ...v, allowDuplicate: !!duplicate }))}>
      <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {text('companyName', 'Company name')}{text('contactPerson', 'Contact person')}{text('email', 'Email', { type: 'email', hint: 'Document requests are sent here' })}{text('phone', 'Phone', { optional: true, type: 'tel' })}
          {(client ? can('clients.assign') : true) && <Field label="Assigned accountant" optional><Controller control={form.control} name="assignedUserId" render={({ field }) => <Picker options={members} placeholder="Nobody yet" value={field.value} onChange={field.onChange} clearable aria-label="Assigned accountant" />} /></Field>}
          <Field label="Status"><NativeSelect options={[{ value: 'active', label: 'Active' }, { value: 'onboarding', label: 'Onboarding' }, { value: 'inactive', label: 'Inactive' }]} {...form.register('status')} /></Field>
        </div>
        <details className="group" open={!!client}><summary className="cursor-pointer font-medium text-link">More details</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Business type" optional><NativeSelect placeholder="Not set" options={CLIENT_BUSINESS_TYPES} {...form.register('businessType')} /></Field>
            {text('industry', 'Industry', { optional: true })}{text('country', 'Country', { optional: true })}{text('currency', 'Currency', { hint: '3-letter code, such as USD' })}{text('taxId', 'Tax ID', { optional: true })}
            <Field label="Financial year starts"><NativeSelect options={MONTH_NAMES.map((m, i) => ({ value: String(i + 1), label: m }))} {...form.register('financialYearStartMonth')} /></Field>
            {text('clientCode', 'Client ID', { optional: true, hint: 'Generated when left empty' })}
            <Field label="Tags" optional hint="Separate tags with commas"><Input defaultValue={client?.tags.join(', ')} onChange={(e) => form.setValue('tags', e.target.value.split(',').map((t) => t.trim()).filter(Boolean))} /></Field>
            <Field label="Address" optional className="sm:col-span-2"><Textarea rows={2} {...form.register('address', { setValueAs: (v: string | null) => v ?? '' })} /></Field>
            {!client && <Field label="Internal note" optional className="sm:col-span-2" hint="Clients never see notes"><Textarea rows={2} {...form.register('notes')} /></Field>}
          </div>
        </details>
        {duplicate && <p role="alert" className="rounded-md bg-warning/10 px-3 py-2 text-warning">{duplicate}. Save again to keep both.</p>}
      </div>
      {footer ? footer(save.isPending) : <SheetFooter className="border-t"><Button disabled={save.isPending}>{save.isPending ? 'Saving…' : duplicate ? 'Save anyway' : client ? 'Save changes' : 'Add client'}</Button></SheetFooter>}
    </form>
  );
}
export const ClientSheet = ({ open, onOpenChange, client, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; client?: ClientDetail; onDone?: (id: string) => void }) => (
  <Sheet open={open} onOpenChange={onOpenChange}><SheetContent className="w-full gap-0 sm:max-w-xl"><SheetHeader><SheetTitle>{client ? `Edit ${client.companyName}` : 'Add client'}</SheetTitle><SheetDescription>{client ? 'Changes to the contact also update who receives requests.' : 'Only the first three fields are needed to send a request.'}</SheetDescription></SheetHeader>{open && <ClientForm {...(client ? { client } : {})} onDone={(id) => { onOpenChange(false); onDone?.(id); }} />}</SheetContent></Sheet>
);
