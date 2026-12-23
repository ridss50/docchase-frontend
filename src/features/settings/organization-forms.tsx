'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { BUSINESS_TYPES, COMPANY_SIZES, DATE_FORMATS, MONTH_NAMES, PERMISSIONS, type Permission } from '@docchase/shared';
import { organizationSchema, settingsSchema } from '@docchase/validation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { Field, NativeSelect, applyServerErrors } from '@/components/forms/field';
import { ReminderOffsets } from '@/components/forms/reminder-offsets';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { AutomationSettings } from '@/features/automation/automation-settings';
import { timezoneOptions } from '@/lib/timezone';
import { PortalPreview } from '@/features/portal/portal-preview';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';

type Org = z.input<typeof organizationSchema>; type Settings = z.input<typeof settingsSchema>;
const OWN = ['timezone', 'dateFormat', 'currency', 'financialYearStartMonth', 'portalTokenTtlDays', 'defaultMaxFileSizeMb', 'retentionMonths', 'ocrEnabled', 'emailSignature'] as const;
export const pickOwn = (v: z.output<typeof settingsSchema>): Partial<z.output<typeof settingsSchema>> => Object.fromEntries(OWN.filter((k) => k in v).map((k) => [k, v[k]]));
const blank = { setValueAs: (v: string | null) => v ?? '' };
function OrganizationDetailsForm({ onSaved, submitLabel = 'Save details' }: { onSaved?: () => void; submitLabel?: string }) {
  const { organization: o } = useSession(); const form = useForm<Org, unknown, z.output<typeof organizationSchema>>({ resolver: zodResolver(organizationSchema), defaultValues: { name: o!.name, businessType: o!.businessType ?? '', companySize: o!.companySize ?? '', contactEmail: o!.contactEmail ?? '', phone: o!.phone ?? '', website: o!.website ?? '', address: o!.address ?? '' } }); const e = form.formState.errors;
  const save = useAction((v: z.output<typeof organizationSchema>) => api.patch('/organizations/current', v), { success: 'Organization details saved', onSuccess: () => onSaved?.(), onError: (x) => applyServerErrors(form, x) });
  return <form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}><div className="grid gap-4 sm:grid-cols-2"><Field label="Organization name" error={e.name?.message} className="sm:col-span-2"><Input {...form.register('name')} /></Field><Field label="Business type" optional><NativeSelect placeholder="Not set" options={BUSINESS_TYPES} {...form.register('businessType')} /></Field><Field label="Company size" optional><NativeSelect placeholder="Not set" options={COMPANY_SIZES.map((s) => ({ value: s, label: `${s} ${s === '1' ? 'person' : 'people'}` }))} {...form.register('companySize')} /></Field><Field label="Contact email" optional error={e.contactEmail?.message} hint="Shown to clients in the portal"><Input type="email" {...form.register('contactEmail', blank)} /></Field><Field label="Phone" optional><Input {...form.register('phone', blank)} /></Field><Field label="Website" optional error={e.website?.message}><Input placeholder="https://" {...form.register('website', blank)} /></Field><Field label="Address" optional><Input {...form.register('address', blank)} /></Field></div><Button disabled={save.isPending}>{submitLabel}</Button></form>;
}
function SettingsForm() {
  const { settings } = useSession(); const form = useForm<Settings, unknown, z.output<typeof settingsSchema>>({ resolver: zodResolver(settingsSchema), defaultValues: settings! }); const e = form.formState.errors;
  // Only this form's own fields are sent. Automation and branding settings are saved by their own sections, so a
  // stale copy here can never switch automation back or undo another change.
  const save = useAction((v: z.output<typeof settingsSchema>) => api.patch('/settings', pickOwn(v)), { success: 'Settings saved', onError: (x) => applyServerErrors(form, x) }); const number = (name: 'portalTokenTtlDays' | 'defaultMaxFileSizeMb', l: string, min: number, max: number, hint?: string) => <Field label={l} error={e[name]?.message} hint={hint}><Input type="number" min={min} max={max} {...form.register(name)} /></Field>;
  const toggle = (name: 'ocrEnabled', l: string) => <label className="flex items-center gap-2"><Switch defaultChecked={settings![name]} onCheckedChange={(c) => form.setValue(name, c)} />{l}</label>;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <Panel title="Regional"><div className="grid gap-4 sm:grid-cols-2"><Field label="Timezone" hint="Used for deadlines, reminders and reports"><NativeSelect options={timezoneOptions(settings!.timezone)} {...form.register('timezone')} /></Field><Field label="Date format"><NativeSelect options={DATE_FORMATS} {...form.register('dateFormat')} /></Field><Field label="Default currency" error={e.currency?.message}><Input maxLength={3} {...form.register('currency')} /></Field><Field label="Financial year starts"><NativeSelect options={MONTH_NAMES.map((m, i) => ({ value: String(i + 1), label: m }))} {...form.register('financialYearStartMonth')} /></Field></div></Panel>
      <Panel title="Documents and portal"><div className="grid gap-4 sm:grid-cols-2">{number('portalTokenTtlDays', 'Secure links work for, in days', 1, 180, 'Applies to new links')}{number('defaultMaxFileSizeMb', 'Default file size limit, in MB', 1, 25, 'Used for new checklist items')}<Field label="Keep documents for, in months" optional hint="A policy note for your team. DocChase never deletes documents by itself." error={e.retentionMonths?.message}><Input type="number" min={12} max={240} {...form.register('retentionMonths', { setValueAs: (v: string | number | null) => (v === '' || v === null ? null : Number(v)) })} /></Field><div className="flex items-end pb-2">{toggle('ocrEnabled', 'Read scanned documents with text recognition')}</div></div></Panel>
      <Panel title="Email signature"><Textarea aria-label="Email signature" rows={3} {...form.register('emailSignature')} /></Panel><Button disabled={save.isPending}>Save settings</Button>
    </form>
  );
}
function ReminderDefaults() {
  const query = useApi<{ clientOffsets: number[]; escalationOffset: number | null }>('/settings/reminder-rules'); const [v, setV] = useState<{ clientOffsets: number[]; escalationOffset: number | null } | null>(null); useEffect(() => { if (query.data) setV(query.data); }, [query.data]); const save = useAction(() => api.put('/settings/reminder-rules', v), { success: 'Default schedule saved' });
  return <div id="reminders" className="scroll-mt-16"><Panel title="Default reminder schedule" description="New requests start with this schedule. Existing requests keep theirs. Days are counted from each request's deadline.">{v ? <div className="space-y-4"><ReminderOffsets value={v.clientOffsets} onChange={(clientOffsets) => setV({ ...v, clientOffsets })} /><Field label="Tell the accountant, days after the deadline" hint="Leave empty to turn off" className="max-w-xs"><Input type="number" min={0} max={120} value={v.escalationOffset ?? ''} onChange={(e) => setV({ ...v, escalationOffset: e.target.value === '' ? null : Number(e.target.value) })} /></Field><Button disabled={save.isPending} onClick={() => save.mutate()}>Save schedule</Button></div> : <p>Loading…</p>}</Panel></div>;
}
function RolePermissions() {
  const query = useApi<Record<'owner' | 'admin' | 'accountant', Permission[]>>('/settings/role-permissions'); const save = useAction(({ role, permissions }: { role: string; permissions: Permission[] }) => api.put(`/settings/role-permissions/${role}`, { permissions }), { success: 'Permissions updated' });
  return <Panel title="Team permissions" description="Changes apply immediately. Owners always have every permission."><Load query={query}>{(r) => <div className="relative overflow-x-auto"><table className="w-full"><thead><tr className="border-b text-xs text-muted-foreground"><th className="py-2 text-left font-medium">Permission</th>{['Owner', 'Admin', 'Accountant'].map((h) => <th key={h} className="w-24 py-2 font-medium">{h}</th>)}</tr></thead><tbody>{(Object.entries(PERMISSIONS) as [Permission, string][]).map(([k, l]) => <tr key={k} className="border-b last:border-0"><td className="py-2 pr-2">{l}</td>{(['owner', 'admin', 'accountant'] as const).map((role) => <td key={role} className="text-center"><Checkbox aria-label={`${role}: ${l}`} disabled={role === 'owner' || save.isPending} checked={r[role].includes(k)} onCheckedChange={(c) => save.mutate({ role, permissions: c === true ? [...r[role], k] : r[role].filter((x) => x !== k) })} /></td>)}</tr>)}</tbody></table></div>}</Load></Panel>;
}
export function OrganizationSettingsPage() { const { can } = useSession(); if (!can('settings.manage')) return <p>You do not have permission to change organization settings.</p>; return <><PageHeader title="Organization settings" /><div className="max-w-3xl space-y-4"><Panel title="Organization"><OrganizationDetailsForm /></Panel><SettingsForm /><AutomationSettings /><ReminderDefaults />{can('permissions.manage') && <RolePermissions />}</div></>; }

export function BrandingForm({ onSaved, submitLabel = 'Save branding' }: { onSaved?: () => void; submitLabel?: string }) {
  const { organization: o, settings } = useSession(); const [color, setColor] = useState(o!.brandColor); const [welcome, setWelcome] = useState(settings!.portalWelcomeMessage); const [logo, setLogo] = useState<string | null>(null); const file = useRef<HTMLInputElement>(null);
  useEffect(() => { let url: string | undefined; if (o!.hasLogo) void api.blob('/organizations/current/logo').then((b) => { url = URL.createObjectURL(b); setLogo(url); }).catch(() => undefined); else setLogo(null); return () => { if (url) URL.revokeObjectURL(url); }; }, [o]);
  const upload = useAction((f: File) => api.upload('/organizations/current/logo', f), { success: 'Logo updated' }); const remove = useAction(() => api.delete('/organizations/current/logo'), { success: 'Logo removed' }); const save = useAction(async () => { await api.patch('/organizations/current', { brandColor: color }); await api.patch('/settings', { portalWelcomeMessage: welcome }); }, { success: 'Branding saved', onSuccess: () => onSaved?.() }); const valid = /^#[0-9a-f]{6}$/i.test(color);
  return <div className="space-y-5"><div><p className="mb-1.5 font-medium">Logo</p><div className="flex flex-wrap items-center gap-3">
    <div className="grid h-16 w-40 place-items-center rounded-md border bg-white p-2">{logo ? <img src={logo} alt="Current logo" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-slate-500">No logo</span>}</div><input ref={file} type="file" hidden accept="image/png,image/jpeg" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ''; }} /><Button type="button" variant="outline" disabled={upload.isPending} onClick={() => file.current?.click()}>{upload.isPending ? 'Uploading…' : 'Upload logo'}</Button>{logo && <Button type="button" variant="ghost" onClick={() => remove.mutate()}>Remove</Button>}</div><p className="mt-1.5 text-xs text-muted-foreground">PNG or JPG. Shown in the client portal and in emails.</p></div>
    <Field label="Brand color" error={valid ? undefined : 'Use a hex color such as #4F46E5'}><Input value={color} onChange={(e) => setColor(e.target.value)} className="w-36" /></Field><input type="color" aria-label="Pick a brand color" value={valid ? color : '#4F46E5'} onChange={(e) => setColor(e.target.value)} className="h-9 w-16 rounded border border-input bg-card p-1" />
    <Field label="Welcome message in the portal" optional><Textarea rows={3} value={welcome} onChange={(e) => setWelcome(e.target.value)} /></Field><Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>{submitLabel}</Button></div>;
}
export function BrandingPage() { const { can } = useSession(); if (!can('settings.manage')) return <p>You do not have permission to change branding.</p>; return <><PageHeader title="Branding" description="How your firm appears to clients" /><div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2"><Panel><BrandingForm /></Panel><PortalPreview title="December Monthly Bookkeeping" sections={[{ name: 'Banking Documents', items: [{ name: 'Bank Statement', description: 'All pages', isRequired: true }, { name: 'Loan Statement', description: '', isRequired: false }] }]} /></div></>; }
