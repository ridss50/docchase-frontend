'use client';
import type { Page, Template } from '@docchase/types';
import { LayoutTemplate, MoreHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/common/page';
import { EmptyState, Load } from '@/components/common/states';
import { Tag } from '@/components/common/status';
import { FilterBar, SearchInput } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { plural } from '@/lib/format';

export function TemplatesPage() {
  const { can } = useSession(); const url = useUrlState(); const router = useRouter(); const archived = url.get('archived') === 'true'; const manage = can('templates.manage');
  const query = useApi<Page<Template>>('/request-templates', { search: url.get('search'), archived, pageSize: 200 }, { keep: true });
  const act = useAction(({ id, path }: { id: string; path: string; message: string }) => api.post<{ id: string } | undefined>(`/request-templates/${id}/${path}`), { success: (_o, i) => i.message, onSuccess: (o, i) => { if (i.path === 'duplicate' && o) router.push(`/templates/${o.id}`); } });
  return (
    <>
      <PageHeader title="Request templates" description="Starting points you can adapt. They do not cover the filing rules of any particular country." actions={manage && <Button asChild><Link href="/templates/new">New template</Link></Button>} />
      <FilterBar><SearchInput placeholder="Search templates" /><Button variant={archived ? 'secondary' : 'ghost'} aria-pressed={archived} onClick={() => url.set({ archived: archived ? null : 'true' })}>Archived</Button></FilterBar>
      <Load query={query}>{(p) => p.data.length ? <ul className="divide-y rounded-lg border bg-card">{p.data.map((t) => <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"><div className="min-w-0 flex-1 basis-64"><Link href={`/templates/${t.id}`} className="font-medium hover:underline">{t.name}</Link>{t.isDefault && <Tag className="ml-2">Included</Tag>}<p className="text-muted-foreground">{t.description}</p></div><p className="w-44 text-xs text-muted-foreground">{plural(t.itemCount, 'document')}, {t.requiredCount} required<br />Due after {plural(t.defaultDueDays, 'day')}</p>
        {can('requests.manage') && !archived && <Button size="sm" variant="outline" asChild><Link href={`/requests/new?templateId=${t.id}`}>Use template</Link></Button>}
        <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={`Actions for ${t.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => router.push(`/templates/${t.id}`)}>{manage ? 'Edit' : 'View'}</DropdownMenuItem>{manage && <><DropdownMenuItem onSelect={() => act.mutate({ id: t.id, path: 'duplicate', message: 'Copy created' })}>Duplicate</DropdownMenuItem><DropdownMenuItem onSelect={() => act.mutate(archived ? { id: t.id, path: 'restore', message: 'Template restored' } : { id: t.id, path: 'archive', message: 'Template archived' })}>{archived ? 'Restore' : 'Archive'}</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu></li>)}</ul> : <div className="rounded-lg border bg-card"><EmptyState icon={LayoutTemplate} title={archived ? 'No archived templates' : 'No templates found'} /></div>}</Load>
    </>
  );
}
