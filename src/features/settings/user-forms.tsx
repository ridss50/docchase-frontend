'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { NOTIFICATION_TYPES, ROLE_LABELS, type NotificationType } from '@docchase/shared';
import { password, profileSchema } from '@docchase/validation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Facts, PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { Tag } from '@/components/common/status';
import { Field, applyServerErrors } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';
import { ago } from '@/lib/format';
import { useUi, type Theme } from '@/stores/ui-store';
import { cn } from '@/lib/utils';

export function ProfilePage() {
  const { user, role, organization } = useSession(); const form = useForm<z.input<typeof profileSchema>, unknown, z.output<typeof profileSchema>>({ resolver: zodResolver(profileSchema), defaultValues: { fullName: user.fullName, jobTitle: user.jobTitle ?? '', phone: user.phone ?? '' } }); const save = useAction((v: z.output<typeof profileSchema>) => api.patch('/users/me', v), { success: 'Profile saved' });
  return <><PageHeader title="User profile" /><div className="max-w-xl space-y-4"><Panel><form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}><Field label="Full name" error={form.formState.errors.fullName?.message} hint="Clients see this name in the portal and in emails"><Input autoComplete="name" {...form.register('fullName')} /></Field><Field label="Job title" optional><Input {...form.register('jobTitle')} /></Field><Field label="Phone" optional><Input type="tel" {...form.register('phone')} /></Field><Button disabled={save.isPending}>Save profile</Button></form></Panel><Panel title="Account"><Facts items={[['Email', <span key="e">{user.email} {user.emailVerified ? <Tag tone="success">Verified</Tag> : <Tag tone="warning">Not verified</Tag>}</span>], ['Organization', organization?.name], ['Role', role && ROLE_LABELS[role]]]} /></Panel></div></>;
}
const changeSchema = z.object({ currentPassword: z.string().min(1, 'Enter your current password'), newPassword: password, confirm: z.string() }).refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'The passwords do not match' });
interface SessionRow { id: string; ipAddress: string | null; userAgent: string | null; lastSeenAt: string; isCurrent: boolean }
const device = (ua: string | null): string => { const b = /Edg\//.test(ua ?? '') ? 'Edge' : /Chrome\//.test(ua ?? '') ? 'Chrome' : /Firefox\//.test(ua ?? '') ? 'Firefox' : /Safari\//.test(ua ?? '') ? 'Safari' : 'Unknown browser'; const o = /Windows/.test(ua ?? '') ? 'Windows' : /iPhone|iPad/.test(ua ?? '') ? 'iOS' : /Android/.test(ua ?? '') ? 'Android' : /Mac/.test(ua ?? '') ? 'macOS' : /Linux/.test(ua ?? '') ? 'Linux' : 'an unknown device'; return `${b} on ${o}`; };
export function SecurityPage() {
  const form = useForm<z.input<typeof changeSchema>>({ resolver: zodResolver(changeSchema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } }); const e = form.formState.errors; const sessions = useApi<SessionRow[]>('/auth/sessions');
  const change = useAction((v: z.input<typeof changeSchema>) => api.post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword }), { success: 'Password changed. Other devices were signed out.', onSuccess: () => form.reset(), onError: (x) => applyServerErrors(form, x) }); const revoke = useAction((id: string) => api.delete(`/auth/sessions/${id}`), { success: 'Signed out' });
  return <><PageHeader title="Security" /><div className="max-w-xl space-y-4"><Panel title="Change password"><form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => change.mutate(v))}><Field label="Current password" error={e.currentPassword?.message}><Input type="password" autoComplete="current-password" {...form.register('currentPassword')} /></Field><Field label="New password" error={e.newPassword?.message} hint="At least 10 characters, with a letter and a number"><Input type="password" autoComplete="new-password" {...form.register('newPassword')} /></Field><Field label="Repeat new password" error={e.confirm?.message}><Input type="password" autoComplete="new-password" {...form.register('confirm')} /></Field><Button disabled={change.isPending}>Change password</Button></form></Panel>
    <Panel title="Where you are signed in" action={(sessions.data?.length ?? 0) > 1 && <Button size="xs" variant="outline" onClick={() => revoke.mutate('others')}>Sign out other devices</Button>}><Load query={sessions}>{(l) => <ul className="divide-y">{l.map((s) => <li key={s.id} className="flex items-center gap-3 py-2.5"><div className="flex-1"><p className="font-medium">{device(s.userAgent)}{s.isCurrent && <Tag tone="success" className="ml-2">This device</Tag>}</p><p className="text-xs text-muted-foreground">Active {ago(s.lastSeenAt)}{s.ipAddress && `, ${s.ipAddress}`}</p></div>{!s.isCurrent && <Button size="sm" variant="ghost" onClick={() => revoke.mutate(s.id)}>Sign out</Button>}</li>)}</ul>}</Load></Panel></div></>;
}
export function PreferencesPage() {
  const { preferences } = useSession(); const { theme, set } = useUi(); const save = useAction((v: { theme?: Theme; mutedNotifications?: NotificationType[] }) => api.patch('/users/me/preferences', v)); const muted = preferences.mutedNotifications;
  return <><PageHeader title="Preferences" /><div className="max-w-xl space-y-4"><Panel title="Appearance"><div role="radiogroup" aria-label="Theme" className="inline-flex rounded-md border p-0.5">{(['light', 'dark', 'system'] as const).map((t) => <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => { set({ theme: t }); save.mutate({ theme: t }); }} className={cn('rounded px-3 py-1.5 text-muted-foreground', theme === t && 'bg-secondary font-medium text-foreground')}>{{ light: 'Light', dark: 'Dark', system: 'Same as system' }[t]}</button>)}</div></Panel><Panel title="Notifications" description="Choose what appears under the bell. Turning off “Request submitted” also stops the emails telling you a client submitted documents. Other emails cannot be turned off here."><ul className="divide-y">{(Object.entries(NOTIFICATION_TYPES) as [NotificationType, string][]).map(([k, l]) => <li key={k}><label className="flex items-center justify-between py-2">{l}<Switch checked={!muted.includes(k)} disabled={save.isPending} onCheckedChange={(on) => save.mutate({ mutedNotifications: on ? muted.filter((m) => m !== k) : [...muted, k] })} /></label></li>)}</ul></Panel></div></>;
}
