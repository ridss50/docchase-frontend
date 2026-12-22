'use client';
import { BUSINESS_TYPES, COMPANY_SIZES } from '@docchase/shared';
import type { ClientRow, Page, Template } from '@docchase/types';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/forms/field';
import { ClientForm } from '@/features/clients/client-form';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BrandingForm } from './organization-forms';

const STEPS = ['Your firm', 'Business type', 'Company size', 'Branding', 'First client', 'Template', 'First request'];
/** Progress is stored on the organization, so setup can be left at any step and resumed later. */
export function OnboardingPage() {
  const { organization, can } = useSession(); const router = useRouter(); const [step, setStep] = useState(Math.min(7, organization!.onboardingStep)); const [name, setName] = useState(organization!.name); const [template, setTemplate] = useState<string | null>(null); const [clientId, setClientId] = useState<string | null>(null);
  const templates = useApi<Page<Template>>(step >= 6 ? '/request-templates' : null, { pageSize: 50 }); const clients = useApi<Page<ClientRow>>(step >= 5 ? '/clients' : null, { pageSize: 1, sort: 'createdAt', order: 'desc' });
  const progress = useAction((v: { step: number; completed?: boolean }) => api.patch('/organizations/current/onboarding', v)); const update = useAction((v: object) => api.patch('/organizations/current', v), { onSuccess: () => go(step + 1) });
  const go = (n: number): void => { setStep(n); progress.mutate({ step: n }); }; const chosen = clientId ?? clients.data?.data[0]?.id ?? null;
  useEffect(() => { if (!can('settings.manage')) router.replace('/dashboard'); }, [can, router]);
  const choices = (options: readonly string[], key: string, current: string | null, suffix = '') => <div className="grid gap-2 sm:grid-cols-2">{options.map((o) => <button key={o} type="button" disabled={update.isPending} aria-pressed={current === o} onClick={() => update.mutate({ [key]: o })} className={cn('rounded-md border bg-card px-4 py-3 text-left hover:border-primary', current === o && 'border-primary ring-1 ring-primary')}>{o}{suffix}</button>)}</div>;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Set up DocChase" description={`Step ${step} of 7: ${STEPS[step - 1]}`} actions={<Button variant="ghost" onClick={() => router.push('/dashboard')}>Finish later</Button>} />
      <div className="mb-5 flex gap-1" aria-hidden>{STEPS.map((s, i) => <span key={s} className={cn('h-1 flex-1 rounded-full', i < step ? 'bg-primary' : 'bg-border')} />)}</div>
      {step === 1 && <Panel title="What is your firm called?"><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) update.mutate({ name }); }}><Field label="Firm name" hint="Clients see this in emails and in the portal"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field><Button disabled={!name.trim() || update.isPending}>Continue</Button></form></Panel>}
      {step === 2 && <Panel title="What kind of work do you do?">{choices(BUSINESS_TYPES, 'businessType', organization!.businessType)}</Panel>}
      {step === 3 && <Panel title="How many people work with you?">{choices(COMPANY_SIZES, 'companySize', organization!.companySize, ' people')}</Panel>}
      {step === 4 && <Panel title="Make the portal look like your firm"><BrandingForm submitLabel="Save and continue" onSaved={() => go(5)} /></Panel>}
      {step === 5 && <Panel title="Add your first client" bodyClass="px-0 pb-0"><ClientForm onDone={(id) => { setClientId(id); go(6); }} footer={(busy) => <div className="border-t p-4"><Button disabled={busy}>{busy ? 'Saving…' : 'Add client and continue'}</Button></div>} /></Panel>}
      {step === 6 && <Panel title="What do you collect most often?"><Load query={templates}>{(p) => <div className="grid gap-2 sm:grid-cols-2">{p.data.map((t) => <button key={t.id} type="button" onClick={() => { setTemplate(t.id); go(7); }} className={cn('rounded-md border bg-card px-4 py-3 text-left hover:border-primary', template === t.id && 'border-primary')}><span className="font-medium">{t.name}</span><span className="block text-xs text-muted-foreground">{plural(t.itemCount, 'document')}</span></button>)}</div>}</Load></Panel>}
      {step === 7 && <Panel title="Send your first request"><p className="mb-4 text-muted-foreground">{chosen ? 'Your checklist is ready. Check the details and send it. The email arrives in your local Mailpit inbox.' : 'Add a client first, then send them a request.'}</p>{chosen ? <Button onClick={() => { progress.mutate({ step: 8, completed: true }); router.push(`/requests/new?clientId=${chosen}${template ? `&templateId=${template}` : ''}`); }}>Review and send</Button> : <Button onClick={() => go(5)}>Add a client</Button>}</Panel>}
      <div className="mt-4 flex justify-between"><Button variant="ghost" disabled={step === 1} onClick={() => go(step - 1)}>Back</Button>{step > 1 && step < 7 && <Button variant="ghost" onClick={() => go(step + 1)}>Skip this step</Button>}{step === 7 && <Button variant="ghost" onClick={() => { progress.mutate({ step: 8, completed: true }); router.push('/dashboard'); }}>Skip and finish</Button>}</div>
    </div>
  );
}
