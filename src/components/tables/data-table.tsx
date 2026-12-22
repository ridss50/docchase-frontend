'use client';
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type RowData } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Search } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { Page } from '@docchase/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState } from '@/components/common/states';
import type { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useDebounced, useUrlState } from '@/hooks/use-url-state';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> { sort?: string; className?: string }
}
const HIDE: Record<string, string> = { md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' };
export { HIDE };

interface Props<T> {
  query: { data: Page<T> | undefined; error: ApiError | null; isFetching: boolean; refetch: () => unknown }; columns: ColumnDef<T, unknown>[]; rowId: (row: T) => string; onRowClick?: (row: T) => void; rowLabel?: (row: T) => string;
  selected?: string[]; onSelect?: (ids: string[]) => void; empty: ReactNode;
}
/** Server-driven table: sorting and paging are read from and written to the URL. */
export function DataTable<T>({ query, columns, rowId, onRowClick, rowLabel, selected, onSelect, empty }: Props<T>) {
  const url = useUrlState(); const rows = query.data?.data ?? []; const meta = query.data?.meta;
  const table = useReactTable({ data: rows, columns, getCoreRowModel: getCoreRowModel(), getRowId: rowId, manualPagination: true, manualSorting: true });
  const sort = url.get('sort'); const order = url.get('order') || 'asc';
  const ids = rows.map(rowId); const all = ids.length > 0 && ids.every((i) => selected?.includes(i)); const some = ids.some((i) => selected?.includes(i));
  if (query.error && !query.data) return <div className="rounded-lg border bg-card"><ErrorState error={query.error} retry={() => void query.refetch()} /></div>;
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table className={cn(query.isFetching && query.data && 'opacity-70 transition-opacity')}>
        <TableHeader>
          {table.getHeaderGroups().map((g) => (
            <TableRow key={g.id} className="hover:bg-transparent">
              {onSelect && <TableHead className="w-9 pl-3"><Checkbox aria-label="Select all rows on this page" disabled={!ids.length} checked={all ? true : some ? 'indeterminate' : false} onCheckedChange={(c) => onSelect(c === true ? [...new Set([...(selected ?? []), ...ids])] : (selected ?? []).filter((i) => !ids.includes(i)))} /></TableHead>}
              {g.headers.map((h) => {
                const s = h.column.columnDef.meta?.sort; const active = !!s && sort === s;
                return (
                  <TableHead key={h.id} className={cn('h-9 text-xs font-medium text-muted-foreground first:pl-4', h.column.columnDef.meta?.className)} {...(active ? { 'aria-sort': order === 'asc' ? 'ascending' as const : 'descending' as const } : {})}>
                    {s ? <button type="button" className={cn('-ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-foreground', active && 'text-foreground')} onClick={() => url.set({ sort: s, order: active && order === 'asc' ? 'desc' : 'asc' })}>{flexRender(h.column.columnDef.header, h.getContext())}{active ? order === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : <ChevronsUpDown className="size-3 opacity-50" />}</button> : flexRender(h.column.columnDef.header, h.getContext())}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {!query.data ? Array.from({ length: 8 }, (_, i) => <TableRow key={i} aria-hidden>{(onSelect ? [null, ...columns] : columns).map((c, j) => <TableCell key={j} className={cn('first:pl-4', c?.meta?.className)}><Skeleton className="h-4 w-full max-w-32" /></TableCell>)}</TableRow>)
            : table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} data-state={selected?.includes(row.id) ? 'selected' : undefined} className={cn(onRowClick && 'cursor-pointer')} {...(onRowClick ? { tabIndex: 0, 'aria-label': rowLabel?.(row.original), onClick: (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('a,button,input,[role=checkbox],[role=menuitem]')) onRowClick(row.original); }, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRowClick(row.original); } } : {})}>
                {onSelect && <TableCell className="w-9 pl-3"><Checkbox aria-label={`Select ${rowLabel?.(row.original) ?? 'row'}`} checked={selected?.includes(row.id) ?? false} onCheckedChange={(c) => onSelect(c === true ? [...(selected ?? []), row.id] : (selected ?? []).filter((i) => i !== row.id))} /></TableCell>}
                {row.getVisibleCells().map((cell) => <TableCell key={cell.id} className={cn('py-2.5 first:pl-4', cell.column.columnDef.meta?.className)}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}
              </TableRow>
            ))}
        </TableBody>
      </Table>
      {query.data && !rows.length && (typeof empty === 'string' ? <EmptyState title={empty} /> : empty)}
      {meta && meta.total > 0 && (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t px-4 py-2 text-xs text-muted-foreground">
          <span>{((meta.page - 1) * meta.pageSize + 1).toLocaleString()}–{Math.min(meta.page * meta.pageSize, meta.total).toLocaleString()} of {meta.total.toLocaleString()}</span>
          <div className="flex items-center gap-1">
            <select aria-label="Rows per page" className="mr-2 h-7 rounded border border-input bg-card px-1" value={meta.pageSize} onChange={(e) => url.set({ pageSize: e.target.value })}>{[25, 50, 100].map((n) => <option key={n} value={n}>{n} rows</option>)}</select>
            <Button variant="outline" size="icon-xs" aria-label="Previous page" disabled={meta.page <= 1} onClick={() => url.set({ page: meta.page - 1 }, true)}><ChevronLeft /></Button>
            <Button variant="outline" size="icon-xs" aria-label="Next page" disabled={meta.page >= meta.totalPages} onClick={() => url.set({ page: meta.page + 1 }, true)}><ChevronRight /></Button>
          </div>
        </nav>
      )}
    </div>
  );
}
export function SearchInput({ placeholder, className }: { placeholder: string; className?: string }) {
  const url = useUrlState(); const current = url.get('search'); const [text, setText] = useState(current); const debounced = useDebounced(text);
  useEffect(() => { if (debounced !== current) url.set({ search: debounced }); /* only typing should trigger this */ }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className={cn('relative w-full sm:w-64', className)}><Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden /><Input type="search" aria-label={placeholder} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} className="bg-card pl-8" /></div>;
}
export const FilterBar = ({ children }: { children: ReactNode }) => <div className="mb-3 flex flex-wrap items-center gap-2 [&>*]:max-sm:grow">{children}</div>;
