'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { ROLE_LABELS, type RoleKey } from '@docchase/shared';
import type { ActivityLog, Invitation, Page, TeamMember } from '@docchase/types';
import { inviteSchema } from '@docchase/validation';
import { MoreHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Confirm } from '@/components/common/confirm';
import { PageHeader, Panel } from '@/components/common/page';
import { Load } from '@/components/common/states';
import { StatusBadge, Tag } from '@/components/common/status';
import { Field, NativeSelect, applyServerErrors } from '@/components/forms/field';
import { Picker } from '@/components/forms/picker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useAction, useApi } from '@/hooks/use-api';
import { useMembers } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { ago, dateTime, initials } from '@/lib/format';

function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { role } = useSession(); const form = useForm<z.input<typeof inviteSchema>>({ resolver: zodResolver(inviteSchema), defaultValues: { email: '', fullName: '', role: 'accountant' } }); const e = form.formState.errors;
  const send = useAction((v: z.input<typeof inviteSchema>) => api.post('/team/invitations', v), { success: 'Invitation sent', onSuccess: () => { form.reset(); onClose(); }, onError: (x) => applyServerErrors(form, x) });
  return <Dialog open={open} onOpenChange={(o) => !o && onClose()}><DialogContent><form noValidate className="space-y-4" onSubmit={form.handleSubmit((v) => send.mutate(v))}><DialogHeader><DialogTitle>Invite a team member</DialogTitle><DialogDescription>They get an email with a link that works for 7 days.</DialogDescription></DialogHeader><Field label="Name" error={e.fullName?.message}><Input {...form.register('fullName')} /></Field><Field label="Work email" error={e.email?.message}><Input type="email" {...form.register('email')} /></Field><Field label="Role" hint="Accountants only see clients assigned to them"><NativeSelect options={(['accountant', 'admin', ...(role === 'owner' ? ['owner'] : [])] as RoleKey[]).map((r) => ({ value: r, label: ROLE_LABELS[r] }))} {...form.register('role')} /></Field><DialogFooter><Button disabled={send.isPending}>{send.isPending ? 'Sending…' : 'Send invitation'}</Button></DialogFooter></form></DialogContent></Dialog>;
}
function MemberActivity({ member, onClose }: { member: TeamMember; onClose: () => void }) { const q = useApi<Page<ActivityLog>>('/activity-logs', { userId: member.userId, pageSize: 30 }); return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>Recent activity of {member.fullName}</DialogTitle><DialogDescription>The last 30 actions</DialogDescription></DialogHeader><Load query={q}>{(p) => p.data.length ? <ul className="divide-y">{p.data.map((a) => <li key={a.id} className="py-2">{a.summary}<span className="block text-xs text-muted-foreground">{a.clientName && `${a.clientName}, `}{dateTime(a.createdAt)}</span></li>)}</ul> : <p className="text-muted-foreground">Nothing yet</p>}</Load></DialogContent></Dialog>; }
export function TeamPage() {
  const { can, user, role } = useSession(); const url = useUrlState(); const manage = can('team.manage'); const query = useApi<TeamMember[]>('/team/members'); const invitations = useApi<Invitation[]>('/team/invitations'); const people = useMembers();
  const [remove, setRemove] = useState<TeamMember | null>(null); const [reassign, setReassign] = useState<TeamMember | null>(null); const [target, setTarget] = useState<string | null>(null); const [activity, setActivity] = useState<TeamMember | null>(null);
  const update = useAction(({ id, body }: { id: string; body: object }) => api.patch(`/team/members/${id}`, body), { success: 'Team member updated' }); const del = useAction((id: string) => api.delete(`/team/members/${id}`), { success: 'Removed from the team' });
  const move = useAction(() => api.post<{ clients: number }>(`/team/members/${reassign!.userId}/reassign`, { toUserId: target }), { success: (o) => `${o.clients} clients reassigned`, onSuccess: () => { setReassign(null); setTarget(null); } });
  const resend = useAction((id: string) => api.post(`/team/invitations/${id}/resend`), { success: 'Invitation sent again' }); const revoke = useAction((id: string) => api.delete(`/team/invitations/${id}`), { success: 'Invitation withdrawn' });
  return (
    <>
      <PageHeader title="Team members" actions={manage && <Button onClick={() => url.set({ invite: 1 })}>Invite member</Button>} />
      <Load query={query}>{(list) => <div className="relative overflow-x-auto rounded-lg border bg-card"><table className="w-full"><thead><tr className="border-b text-left text-xs text-muted-foreground">{['Member', 'Role', 'Clients', 'Open requests', 'To review', 'Last sign-in', ''].map((h, i) => <th key={i} className="px-3 py-2 font-medium whitespace-nowrap first:pl-4">{h || <span className="sr-only">Actions</span>}</th>)}</tr></thead><tbody className="divide-y">{list.map((m) => <tr key={m.userId}>
        <td className="px-3 py-2.5 pl-4"><div className="flex items-center gap-2.5"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-link" aria-hidden>{initials(m.fullName)}</span><div><p className="font-medium whitespace-nowrap">{m.fullName}{m.userId === user.id && <span className="font-normal text-muted-foreground"> (you)</span>}</p><p className="text-xs text-muted-foreground">{m.email}</p></div></div></td>
        <td className="px-3">{manage && (m.role !== 'owner' || role === 'owner') ? <NativeSelect aria-label={`Role of ${m.fullName}`} className="h-8 w-44" value={m.role} disabled={update.isPending} onChange={(e) => update.mutate({ id: m.userId, body: { role: e.target.value } })} options={(['owner', 'admin', 'accountant'] as RoleKey[]).filter((r) => r !== 'owner' || role === 'owner').map((r) => ({ value: r, label: ROLE_LABELS[r] }))} /> : ROLE_LABELS[m.role]}{m.status === 'inactive' && <StatusBadge status="inactive" className="ml-1.5" />}</td>
        <td className="px-3">{m.clientCount}</td><td className="px-3 whitespace-nowrap">{m.openRequests}{m.overdueRequests > 0 && <Tag tone="danger" className="ml-1.5">{m.overdueRequests} overdue</Tag>}</td><td className="px-3">{m.pendingReviews}</td><td className="px-3 whitespace-nowrap text-muted-foreground">{m.lastLoginAt ? ago(m.lastLoginAt) : 'Never'}</td>
        <td className="px-3 text-right"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.fullName}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{can('activity.view') && <DropdownMenuItem onSelect={() => setActivity(m)}>View activity</DropdownMenuItem>}{can('clients.assign') && <DropdownMenuItem disabled={!m.clientCount} onSelect={() => setReassign(m)}>Reassign clients</DropdownMenuItem>}{manage && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => update.mutate({ id: m.userId, body: { status: m.status === 'active' ? 'inactive' : 'active' } })}>{m.status === 'active' ? 'Deactivate' : 'Activate'}</DropdownMenuItem><DropdownMenuItem variant="destructive" onSelect={() => setRemove(m)}>Remove from team</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu></td></tr>)}</tbody></table></div>}</Load>
      {!!invitations.data?.length && <Panel title="Open invitations" className="mt-4"><ul className="divide-y">{invitations.data.map((i) => <li key={i.id} className="flex flex-wrap items-center gap-3 py-2.5"><div className="min-w-0 flex-1"><p className="font-medium">{i.fullName}</p><p className="text-xs text-muted-foreground">{i.email}, invited by {i.invitedByName}</p></div><span className="text-muted-foreground">{ROLE_LABELS[i.role]}</span>{i.isExpired ? <Tag tone="warning">Expired</Tag> : <Tag tone="info">Waiting</Tag>}{manage && <><Button size="sm" variant="outline" disabled={resend.isPending} onClick={() => resend.mutate(i.id)}>Send again</Button><Button size="sm" variant="ghost" onClick={() => revoke.mutate(i.id)}>Withdraw</Button></>}</li>)}</ul></Panel>}
      <InviteDialog open={url.get('invite') === '1' && manage} onClose={() => url.set({ invite: null })} />{activity && <MemberActivity member={activity} onClose={() => setActivity(null)} />}
      <Dialog open={!!reassign} onOpenChange={(o) => !o && setReassign(null)}><DialogContent><DialogHeader><DialogTitle>Reassign clients of {reassign?.fullName}</DialogTitle><DialogDescription>All {reassign?.clientCount} clients and their open requests move to another person.</DialogDescription></DialogHeader><Picker placeholder="Choose a team member" options={people.filter((p) => p.value !== reassign?.userId)} value={target} onChange={setTarget} aria-label="New accountant" /><DialogFooter><Button disabled={!target || move.isPending} onClick={() => move.mutate()}>Reassign clients</Button></DialogFooter></DialogContent></Dialog>
      <Confirm open={!!remove} onOpenChange={(o) => !o && setRemove(null)} title={`Remove ${remove?.fullName}?`} description={remove?.clientCount ? `They lose access immediately. Their ${remove.clientCount} clients become unassigned, so you may want to reassign them first.` : 'They lose access immediately. Their past activity stays in the log.'} action="Remove from team" destructive onConfirm={() => del.mutateAsync(remove!.userId)} />
    </>
  );
}
