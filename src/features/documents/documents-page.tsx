'use client';
import { DOCUMENT_STATUSES, FILE_FORMATS, VALIDATION_STATUSES } from '@docchase/shared';
import type { DocumentRow, Page } from '@docchase/types';
import type { ColumnDef } from '@tanstack/react-table';
import { ChevronRight, FileSpreadsheet, FileStack, FileText, Folder, Grid2X2, Image as ImageIcon, List, MoreHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/common/page';
import { EmptyState, Load } from '@/components/common/states';
import { StatusBadge, Tag } from '@/components/common/status';
import { DateRangePicker } from '@/components/forms/date-picker';
import { MultiPicker, Picker } from '@/components/forms/picker';
import { DataTable, FilterBar, HIDE, SearchInput } from '@/components/tables/data-table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useAction, useApi } from '@/hooks/use-api';
import { useCategories, useClientOptions } from '@/hooks/use-options';
import { useSession } from '@/hooks/use-session';
import { useUrlState } from '@/hooks/use-url-state';
import { api } from '@/lib/api';
import { saveFile } from '@/lib/files';
import { ago, bytes, dayOf, formatPeriod, label, plural, toIso } from '@/lib/format';
import { cn } from '@/lib/utils';
import { UploadDialog } from './upload-dialog';

const FileIcon = ({ ext, className }: { ext: string; className?: string }) => { const I = ext === 'xlsx' || ext === 'csv' ? FileSpreadsheet : ['png', 'jpg', 'jpeg'].includes(ext) ? ImageIcon : FileText; return <I className={cn('size-4 shrink-0 text-muted-foreground', className)} aria-hidden />; };
interface FolderRow { key: string; label: string; documents: number; sizeBytes: number }

export function DocumentsBrowser({ clientId }: { clientId?: string }) {
  const { can } = useSession(); const url = useUrlState(); const router = useRouter(); const categories = useCategories(); const clients = useClientOptions(); const [selected, setSelected] = useState<string[]>([]); const [rename, setRename] = useState<DocumentRow | null>(null); const [name, setName] = useState('');
  const g = url.get; const layout = g('layout') || 'table'; const view = g('view') || 'active'; const client = clientId ?? g('clientId'); const year = g('financialYear'); const month = g('periodMonth'); const category = g('categoryId');
  const filters = { view, clientId: client, categoryId: category, status: g('status'), validation: g('validation'), extension: g('extension'), uploadedFrom: g('uploadedFrom'), uploadedTo: g('uploadedTo'), search: g('search'), financialYear: year, periodMonth: month };
  const inFolders = layout === 'folders' && !(client && (month === 'none' || (year && month)) && category);
  const list = useApi<Page<DocumentRow>>(inFolders ? null : '/documents', { ...filters, page: g('page'), pageSize: g('pageSize'), sort: g('sort'), order: g('order') }, { keep: true });
  const folders = useApi<FolderRow[]>(inFolders ? '/documents/folders' : null, filters);
  const bulk = useAction(({ path }: { path: string; message: string }) => api.post(`/documents/${path}`, { ids: selected }), { success: (_o, i) => i.message, onSuccess: () => setSelected([]) });
  const one = useAction(({ row, trash }: { row: DocumentRow; trash: boolean }) => (trash ? api.delete(`/documents/${row.id}`) : api.post(`/documents/${row.id}/restore`)), { success: (_o, i) => (i.trash ? 'Moved to trash' : 'Document restored') });
  const save = useAction(() => api.patch(`/documents/${rename!.id}`, { displayName: name }), { success: 'Name changed', onSuccess: () => setRename(null) });
  const zip = useAction(() => api.download('/documents/zip', { body: { ids: selected } }), { onSuccess: () => setSelected([]) });
  const menu = (d: DocumentRow) => (
    <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon-xs" aria-label={`Actions for ${d.displayName}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
      <DropdownMenuItem onSelect={() => router.push(`/review/${d.id}`)}>Open</DropdownMenuItem><DropdownMenuItem onSelect={() => void saveFile(`/documents/${d.id}/file`, { params: { download: 'true' }, fallbackName: d.originalFilename })}>Download</DropdownMenuItem>
      {can('documents.manage') && <>{view !== 'trash' && <DropdownMenuItem onSelect={() => { setRename(d); setName(d.displayName); }}>Rename</DropdownMenuItem>}<DropdownMenuSeparator /><DropdownMenuItem variant={view === 'trash' ? 'default' : 'destructive'} onSelect={() => one.mutate({ row: d, trash: view !== 'trash' })}>{view === 'trash' ? 'Restore' : 'Move to trash'}</DropdownMenuItem></>}
    </DropdownMenuContent></DropdownMenu>
  );
  const columns: ColumnDef<DocumentRow, unknown>[] = [
    { id: 'name', header: 'Document', meta: { sort: 'displayName' }, cell: ({ row: { original: d } }) => <div className="flex min-w-0 items-center gap-2.5"><FileIcon ext={d.extension} /><div className="min-w-0"><Link href={`/review/${d.id}`} className="block max-w-72 truncate font-medium hover:underline">{d.displayName}</Link><p className="max-w-72 truncate text-xs text-muted-foreground">{clientId ? d.originalFilename : d.clientName}</p></div></div> },
    { id: 'category', header: 'Category', meta: { sort: 'categoryName', className: HIDE.lg }, cell: ({ row }) => row.original.categoryName ?? '—' },
    { id: 'period', header: 'Period', meta: { sort: 'periodStart', className: HIDE.md }, cell: ({ row: { original: d } }) => <span className="whitespace-nowrap">{d.periodStart ? formatPeriod(d.periodStart, d.periodEnd) : '—'}</span> },
    { id: 'status', header: 'Review', meta: { sort: 'status' }, cell: ({ row: { original: d } }) => <span className="flex flex-wrap gap-1"><StatusBadge status={d.status} />{d.currentVersion > 1 && <Tag>v{d.currentVersion}</Tag>}</span> },
    { id: 'validation', header: 'Checks', meta: { sort: 'validationStatus', className: HIDE.xl }, cell: ({ row }) => <StatusBadge status={row.original.validationStatus} /> },
    { id: 'uploaded', header: 'Uploaded', meta: { sort: 'uploadedAt', className: HIDE.md }, cell: ({ row: { original: d } }) => <span className="whitespace-nowrap">{dayOf(d.uploadedAt)}<span className="block text-xs text-muted-foreground">{d.uploadedByName}</span></span> },
    { id: 'size', header: 'Size', meta: { sort: 'sizeBytes', className: HIDE.lg }, cell: ({ row }) => bytes(row.original.sizeBytes) },
    { id: 'actions', header: () => <span className="sr-only">Actions</span>, cell: ({ row }) => menu(row.original) },
  ];
  const empty = <EmptyState icon={FileStack} title={view === 'trash' ? 'The trash is empty' : view === 'archived' ? 'No archived documents' : 'No documents here'}>{view === 'active' ? 'Documents appear as soon as clients upload them.' : undefined}</EmptyState>;
  const open = (key: string): void => { if (!client) url.set({ clientId: key }); else if (!year && month !== 'none') url.set(key === 'none' ? { periodMonth: 'none' } : { financialYear: key }); else if (!month) url.set({ periodMonth: key }); else url.set({ categoryId: key }); };
  const crumbs = [!clientId && { label: 'All clients', to: { clientId: null, financialYear: null, periodMonth: null, categoryId: null } }, client && { label: clientId ? 'All years' : (clients.options.find((o) => o.value === client)?.label ?? 'Client'), to: { financialYear: null, periodMonth: null, categoryId: null } }, year && { label: `FY ${year}`, to: { periodMonth: null, categoryId: null } }, month && { label: month === 'none' ? 'No period' : formatPeriod(`${month}-01`, `${month}-${new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()}`), to: { categoryId: null } }, category && { label: categories.find((c) => c.value === category)?.label ?? 'Category', to: {} }].filter((c): c is { label: string; to: Record<string, null> } => !!c);
  return (
    <>
      <FilterBar>
        <SearchInput placeholder="Search documents" />
        {!clientId && layout !== 'folders' && <Picker className="w-auto min-w-36" clearable placeholder="Any client" {...clients} value={client} onChange={(v) => url.set({ clientId: v })} aria-label="Filter by client" />}
        {layout !== 'folders' && <Picker className="w-auto min-w-36" clearable placeholder="Any category" options={categories} value={category} onChange={(v) => url.set({ categoryId: v })} aria-label="Filter by category" />}
        <MultiPicker className="w-auto min-w-32" placeholder="Any review status" noun="statuses" options={DOCUMENT_STATUSES.map((s) => ({ value: s, label: label(s) }))} value={g('status').split(',').filter(Boolean)} onChange={(v) => url.set({ status: v.join(',') })} aria-label="Filter by review status" />
        <MultiPicker className="w-auto min-w-32" placeholder="Any file type" noun="types" options={FILE_FORMATS.map((s) => ({ value: s, label: s.toUpperCase() }))} value={g('extension').split(',').filter(Boolean)} onChange={(v) => url.set({ extension: v.join(',') })} aria-label="Filter by file type" />
        <div className="ml-auto inline-flex rounded-md border bg-card p-0.5 max-sm:grow-0!" role="group" aria-label="Layout">{([['table', List, 'Table'], ['grid', Grid2X2, 'Grid'], ['folders', Folder, 'Folders']] as const).map(([k, I, l]) => <Button key={k} variant={layout === k ? 'secondary' : 'ghost'} size="icon-sm" aria-label={`${l} view`} aria-pressed={layout === k} onClick={() => { setSelected([]); url.set({ layout: k === 'table' ? null : k, financialYear: null, periodMonth: null, categoryId: null, clientId: null }); }}><I /></Button>)}</div>
        <select aria-label="Show" className="h-9 rounded-md border border-input bg-card px-2 max-sm:grow-0!" value={view} onChange={(e) => { setSelected([]); url.set({ view: e.target.value === 'active' ? null : e.target.value }); }}><option value="active">Active</option><option value="archived">Archived</option><option value="trash">Trash</option></select>
      </FilterBar>
      {selected.length > 0 && <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2" role="region" aria-label="Selection actions"><span className="mr-auto font-medium">{plural(selected.length, 'document')} selected</span><Button size="sm" disabled={zip.isPending} onClick={() => zip.mutate()}>{zip.isPending ? 'Preparing…' : 'Download ZIP'}</Button>{can('documents.manage') && view !== 'trash' && <Button size="sm" variant="outline" onClick={() => bulk.mutate(view === 'archived' ? { path: 'bulk/unarchive', message: 'Documents restored' } : { path: 'bulk/archive', message: 'Documents archived' })}>{view === 'archived' ? 'Unarchive' : 'Archive'}</Button>}<Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button></div>}
      {layout === 'folders' && crumbs.length > 0 && <nav aria-label="Folder path" className="mb-3 flex flex-wrap items-center gap-1">{crumbs.map((c, i) => <span key={c.label} className="flex items-center gap-1">{i > 0 && <ChevronRight className="size-3.5 text-muted-foreground" />}{i === crumbs.length - 1 ? <span className="font-medium">{c.label}</span> : <button type="button" className="text-link hover:underline" onClick={() => url.set(c.to)}>{c.label}</button>}</span>)}</nav>}
      {inFolders ? <Load query={folders}>{(f) => f.length ? <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{f.map((x) => <li key={x.key}><button type="button" onClick={() => open(x.key)} disabled={x.key === 'none' && !!month} className="flex w-full items-center gap-3 rounded-lg border bg-card px-3 py-2.5 text-left hover:bg-accent"><Folder className="size-5 shrink-0 text-primary" /><span className="min-w-0"><span className="block truncate font-medium">{x.label}</span><span className="text-xs text-muted-foreground">{plural(x.documents, 'document')}, {bytes(x.sizeBytes)}</span></span></button></li>)}</ul> : <div className="rounded-lg border bg-card">{empty}</div>}</Load>
        : layout === 'grid' ? <Load query={list}>{(p) => p.data.length ? <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">{p.data.map((d) => <li key={d.id} className="relative rounded-lg border bg-card p-3 hover:border-input"><div className="mb-6 flex items-start justify-between"><FileIcon ext={d.extension} className="size-6" /><span className="relative z-10">{menu(d)}</span></div><Link href={`/review/${d.id}`} className="block truncate font-medium after:absolute after:inset-0">{d.displayName}</Link><p className="truncate text-xs text-muted-foreground">{d.clientName}</p><p className="mt-2 flex items-center justify-between text-xs text-muted-foreground"><StatusBadge status={d.status} />{ago(d.uploadedAt)}</p></li>)}</ul> : <div className="rounded-lg border bg-card">{empty}</div>}</Load>
          : <DataTable query={list} columns={columns} rowId={(d) => d.id} rowLabel={(d) => d.displayName} onRowClick={(d) => router.push(`/review/${d.id}`)} selected={selected} onSelect={setSelected} empty={empty} />}
      <Dialog open={!!rename} onOpenChange={(o) => !o && setRename(null)}><DialogContent><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}><DialogHeader><DialogTitle>Rename document</DialogTitle><DialogDescription>Only the display name changes. The original file name is kept.</DialogDescription></DialogHeader><Input aria-label="Document name" value={name} onChange={(e) => setName(e.target.value)} /><DialogFooter><Button disabled={!name.trim() || save.isPending}>Save name</Button></DialogFooter></form></DialogContent></Dialog>
    </>
  );
}
export function DocumentsPage() {
  const { can } = useSession(); const url = useUrlState(); const storage = useApi<{ files: number; versions: number; totalBytes: number }>('/documents/storage').data;
  return <><PageHeader title="Documents" description={storage && `${plural(storage.files, 'document')} using ${bytes(storage.totalBytes)}, including older versions`} actions={<><DateRangePicker value={{ from: url.get('uploadedFrom') || '2020-01-01', to: url.get('uploadedTo') || toIso(new Date()) }} onChange={(r) => url.set({ uploadedFrom: r.from, uploadedTo: r.to })} />{url.get('uploadedFrom') && <Button variant="ghost" onClick={() => url.set({ uploadedFrom: null, uploadedTo: null })}>Any date</Button>}{can('documents.manage') && <Button onClick={() => url.set({ upload: 1 }, true)}>Upload</Button>}</>} /><DocumentsBrowser /><UploadDialog open={url.get('upload') === '1'} onOpenChange={(o) => url.set({ upload: o ? 1 : null }, true)} /></>;
}
export const VALIDATION_OPTIONS = VALIDATION_STATUSES.map((s) => ({ value: s, label: s === 'manual_review' ? 'Check by eye' : label(s) }));
