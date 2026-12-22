'use client';
import { useQueryClient } from '@tanstack/react-query';
import type { Notification, Page } from '@docchase/types';
import { Bell, Building2, Check, ChevronsUpDown, FileStack, LogOut, Menu, PanelLeft, Plus, Search, Send, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { ErrorState } from '@/components/common/states';
import { Logo } from '@/components/common/logo';
import { Button } from '@/components/ui/button';
import { CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAction, useApi } from '@/hooks/use-api';
import { useMe, useSession } from '@/hooks/use-session';
import { useDebounced } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { ago, initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useUi } from '@/stores/ui-store';
import { NAV } from './nav';

function Nav({ compact, onNavigate }: { compact: boolean; onNavigate?: () => void }) {
  const path = usePathname(); const { can } = useSession();
  return (
    <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3">
      {NAV.map((g) => {
        const items = g.items.filter((i) => !i.needs || can(...i.needs));
        if (!items.length) return null;
        return (
          <div key={g.title}>
            <p className={cn('mb-1 px-2 text-[11px] font-medium text-slate-400', compact && 'sr-only')}>{g.title}</p>
            <ul className="space-y-px">{items.map((i) => {
              const active = path === i.href || path.startsWith(`${i.href}/`);
              const link = <Link href={i.href} {...(onNavigate ? { onClick: onNavigate } : {})} {...(active ? { 'aria-current': 'page' as const } : {})} className={cn('flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] text-sidebar-foreground hover:bg-white/5 hover:text-white', active && 'bg-white/10 font-medium text-white', compact && 'justify-center')}><i.icon className="size-4 shrink-0" aria-hidden /><span className={compact ? 'sr-only' : 'truncate'}>{i.label}</span></Link>;
              return <li key={i.href}>{compact ? <Tooltip><TooltipTrigger asChild>{link}</TooltipTrigger><TooltipContent side="right">{i.label}</TooltipContent></Tooltip> : link}</li>;
            })}</ul>
          </div>
        );
      })}
    </nav>
  );
}
function OrgSwitcher() {
  const { organization, memberships } = useSession(); const router = useRouter(); const client = useQueryClient(); const [creating, setCreating] = useState(''); const [open, setOpen] = useState(false);
  const enter = (): void => { client.clear(); router.push('/dashboard'); };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="ghost" size="sm" className="max-w-52 min-w-0 px-2"><Building2 className="text-muted-foreground" /><span className="truncate max-sm:sr-only">{organization?.name}</span><span className="sr-only">, switch organization</span><ChevronsUpDown className="size-3.5 text-muted-foreground" /></Button></PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1.5">
        {memberships.map((m) => <button key={m.organizationId} type="button" className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-accent" onClick={() => { setOpen(false); if (m.organizationId !== organization?.id) void api.post('/organizations/switch', { organizationId: m.organizationId }).then(enter); }}><span className="min-w-0 flex-1 truncate">{m.name}<span className="block text-xs text-muted-foreground capitalize">{m.role}</span></span>{m.organizationId === organization?.id && <Check className="size-4" />}</button>)}
        <form className="mt-1.5 flex gap-1.5 border-t pt-2" onSubmit={(e) => { e.preventDefault(); if (creating.trim()) void api.post('/organizations', { name: creating }).then(() => { setOpen(false); client.clear(); router.push('/onboarding'); }); }}><Input aria-label="New organization name" placeholder="New organization" value={creating} onChange={(e) => setCreating(e.target.value)} className="h-8" /><Button size="sm" disabled={!creating.trim()}>Add</Button></form>
      </PopoverContent>
    </Popover>
  );
}
function QuickCreate() {
  const { can } = useSession(); const router = useRouter();
  const items = [
    { label: 'Add client', href: '/clients?new=1', show: can('clients.manage') }, { label: 'Create document request', href: '/requests/new', show: can('requests.manage') }, { label: 'Create template', href: '/templates/new', show: can('templates.manage') },
    { label: 'Upload document', href: '/documents?upload=1', show: can('documents.manage') }, { label: 'Invite team member', href: '/team?invite=1', show: can('team.manage') },
  ].filter((i) => i.show);
  if (!items.length) return null;
  return <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" aria-label="Quick create"><Plus /><span className="hidden sm:inline">Create</span></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{items.map((i) => <DropdownMenuItem key={i.href} onSelect={() => router.push(i.href)}>{i.label}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>;
}
function Notifications() {
  const router = useRouter(); const [open, setOpen] = useState(false);
  const count = useApi<{ count: number }>('/notifications/unread-count', undefined, { refetchInterval: 20_000 }).data?.count ?? 0;
  const list = useApi<Page<Notification>>(open ? '/notifications' : null, { pageSize: 20 });
  const read = useAction((id: string | null) => api.post(id ? `/notifications/${id}/read` : '/notifications/read-all'));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="ghost" size="icon-sm" className="relative" aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}><Bell />{count > 0 && <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive-fill px-1 text-[10px] font-semibold text-white" aria-hidden>{count > 99 ? '99+' : count}</span>}</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1rem))] p-0">
        <div className="flex items-center justify-between border-b px-3 py-2"><p className="font-semibold">Notifications</p><Button variant="ghost" size="xs" disabled={!count} onClick={() => read.mutate(null)}>Mark all as read</Button></div>
        <ul className="max-h-96 overflow-y-auto">
          {!list.data && <li className="space-y-2 p-3"><Skeleton className="h-10" /><Skeleton className="h-10" /></li>}
          {list.data?.data.map((n) => <li key={n.id}><button type="button" className="flex w-full gap-2.5 border-b px-3 py-2.5 text-left last:border-0 hover:bg-accent" onClick={() => { if (!n.readAt) read.mutate(n.id); setOpen(false); if (n.link) router.push(n.link); }}><span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-primary')} aria-hidden /><span className="min-w-0"><span className={cn('block', !n.readAt && 'font-medium')}>{n.title}</span>{n.body && <span className="block truncate text-muted-foreground">{n.body}</span>}<span className="text-xs text-muted-foreground">{ago(n.createdAt)}</span></span></button></li>)}
          {list.data && !list.data.data.length && <li className="px-3 py-8 text-center text-muted-foreground">You are all caught up</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
interface Hit { id: string; title: string; subtitle: string; link: string }
function GlobalSearch() {
  const { search: open, set } = useUi(); const [q, setQ] = useState(''); const term = useDebounced(q, 200); const router = useRouter();
  const { data } = useApi<Record<'clients' | 'requests' | 'documents', Hit[]>>(open && term.trim().length > 1 ? '/search' : null, { q: term }, { keep: true });
  useEffect(() => { const f = (e: KeyboardEvent): void => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); set({ search: true }); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [set]);
  const total = data ? data.clients.length + data.requests.length + data.documents.length : 0;
  return (
    <CommandDialog open={open} onOpenChange={(o) => { set({ search: o }); if (!o) setQ(''); }} title="Search" description="Find clients, requests and documents">
      <CommandInput placeholder="Search clients, requests and documents…" value={q} onValueChange={setQ} />
      <CommandList>
        {term.trim().length < 2 ? <p className="px-4 py-6 text-center text-muted-foreground">Type at least two characters</p> : data && !total && <p className="px-4 py-6 text-center text-muted-foreground">Nothing found for “{term}”</p>}
        {data && term.trim().length > 1 && ([['clients', 'Clients', Users], ['requests', 'Requests', Send], ['documents', 'Documents', FileStack]] as const).map(([k, title, Icon]) => data[k].length > 0 && <CommandGroup key={k} heading={title}>{data[k].map((h) => <CommandItem key={h.id} value={`${term} ${h.title} ${h.subtitle} ${h.id}`} onSelect={() => { set({ search: false }); setQ(''); router.push(h.link); }}><Icon /><span className="truncate">{h.title}</span><span className="ml-auto truncate pl-3 text-xs text-muted-foreground">{h.subtitle}</span></CommandItem>)}</CommandGroup>)}
      </CommandList>
    </CommandDialog>
  );
}
function UserMenu() {
  const { user, role } = useSession(); const router = useRouter(); const client = useQueryClient();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild><button type="button" className="grid size-8 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-link"><span aria-hidden>{initials(user.fullName)}</span><span className="sr-only">Your account</span></button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel><span className="block truncate">{user.fullName}</span><span className="block truncate text-xs font-normal text-muted-foreground">{user.email}</span><span className="text-xs font-normal text-muted-foreground capitalize">{role}</span></DropdownMenuLabel><DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push('/settings/profile')}>Profile</DropdownMenuItem><DropdownMenuItem onSelect={() => router.push('/settings/security')}>Security</DropdownMenuItem><DropdownMenuItem onSelect={() => router.push('/settings/preferences')}>Preferences</DropdownMenuItem><DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void api.post('/auth/logout').finally(() => { client.clear(); router.replace('/login'); })}><LogOut />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
function VerifyBanner() {
  const { user } = useSession(); const resend = useAction(() => api.post('/auth/resend-verification'), { success: 'Verification email sent' });
  return user.emailVerified ? null : <div className="flex flex-wrap items-center justify-center gap-x-2 border-b bg-warning/10 px-4 py-1.5 text-sm text-warning">Verify {user.email} to secure your account.<button type="button" className="font-medium underline" disabled={resend.isPending} onClick={() => resend.mutate()}>Send the email again</button></div>;
}
function NoOrganization() {
  const [name, setName] = useState(''); const client = useQueryClient(); const router = useRouter();
  return <main className="grid min-h-dvh place-items-center p-6"><form className="w-full max-w-sm space-y-4" onSubmit={(e) => { e.preventDefault(); void api.post('/organizations', { name }).then(() => { client.clear(); router.replace('/onboarding'); }); }}><Logo /><h1 className="text-xl font-semibold">You are not part of an organization</h1><p className="text-muted-foreground">Ask an owner for an invitation, or create your own workspace.</p><Input aria-label="Organization name" placeholder="Organization name" value={name} onChange={(e) => setName(e.target.value)} /><Button className="w-full" disabled={!name.trim()}>Create organization</Button></form></main>;
}
export function AppShell({ children }: { children: ReactNode }) {
  const me = useMe(); const router = useRouter(); const path = usePathname(); const { collapsed, mobileNav, set } = useUi();
  const signedOut = me.error?.status === 401;
  useEffect(() => { if (signedOut) router.replace(`/login?next=${encodeURIComponent(path)}`); }, [signedOut, router, path]);
  if (me.error && !signedOut && !me.data) return <main className="grid min-h-dvh place-items-center"><ErrorState error={me.error} retry={() => void me.refetch()} /></main>;
  if (!me.data || signedOut) return <div className="flex min-h-dvh" role="status" aria-label="Loading"><div className="hidden w-60 bg-sidebar md:block" /><div className="flex-1 space-y-4 p-6"><Skeleton className="h-8 w-48" /><Skeleton className="h-64" /></div></div>;
  if (!me.data.organization) return <NoOrganization />;
  return (
    <div className="flex min-h-dvh">
      <a href="#content" className="sr-only z-50 rounded bg-card px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <aside className={cn('sticky top-0 hidden h-dvh shrink-0 flex-col bg-sidebar transition-[width] md:flex', collapsed ? 'w-14' : 'w-60')}>
        <div className={cn('flex h-13 items-center px-4 text-white', collapsed && 'justify-center px-0')}><Link href="/dashboard" aria-label="DocChase dashboard"><Logo compact={collapsed} /></Link></div>
        <Nav compact={collapsed} />
      </aside>
      <Sheet open={mobileNav} onOpenChange={(o) => set({ mobileNav: o })}><SheetContent side="left" className="w-64 gap-0 border-0 bg-sidebar p-0 text-white" aria-describedby={undefined}><SheetTitle className="flex h-13 items-center px-4 text-white"><Logo /></SheetTitle><Nav compact={false} onNavigate={() => set({ mobileNav: false })} /></SheetContent></Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-13 items-center gap-1.5 border-b bg-card px-3 sm:gap-2 sm:px-4">
          <Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="Open navigation" onClick={() => set({ mobileNav: true })}><Menu /></Button>
          <Button variant="ghost" size="icon-sm" className="hidden md:inline-flex" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => set({ collapsed: !collapsed })}><PanelLeft /></Button>
          <OrgSwitcher />
          <button type="button" onClick={() => set({ search: true })} className="ml-auto flex h-8 items-center gap-2 rounded-md border border-input bg-background px-2.5 text-muted-foreground hover:text-foreground sm:w-60 lg:w-72"><Search className="size-4" /><span className="hidden flex-1 text-left sm:inline">Search</span><span className="sr-only sm:hidden">Search</span><kbd className="hidden rounded border bg-card px-1 text-[11px] sm:inline">Ctrl K</kbd></button>
          <QuickCreate /><Notifications /><UserMenu />
        </header>
        <VerifyBanner />
        <main id="content" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6"><Suspense>{children}</Suspense></main>
      </div>
      <GlobalSearch />
    </div>
  );
}
