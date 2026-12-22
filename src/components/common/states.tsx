'use client';
import { AlertCircle } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

export const EmptyState = ({ icon: Icon, title, children, action, className }: { icon?: ComponentType<{ className?: string }>; title: string; children?: ReactNode; action?: ReactNode; className?: string }) => (
  <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
    {Icon && <Icon className="mb-3 size-6 text-muted-foreground" />}
    <p className="font-medium">{title}</p>
    {children && <p className="mt-1 max-w-sm text-muted-foreground">{children}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
export const ErrorState = ({ error, retry }: { error: ApiError | Error; retry?: () => void }) => (
  <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
    <AlertCircle className="mb-3 size-6 text-destructive" />
    <p className="font-medium">This could not be loaded</p>
    <p className="mt-1 max-w-sm text-muted-foreground">{error.message}</p>
    {retry && <Button variant="outline" size="sm" className="mt-4" onClick={retry}>Try again</Button>}
  </div>
);
export const Loading = ({ rows = 5, className }: { rows?: number; className?: string }) => <div className={cn('space-y-3', className)} role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>;
/** Renders loading and error states once, so pages only describe their content. */
export function Load<T>({ query, children, fallback }: { query: { data: T | undefined; error: ApiError | null; refetch: () => unknown }; children: (data: T) => ReactNode; fallback?: ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) return <ErrorState error={query.error} retry={() => void query.refetch()} />;
  return <>{fallback ?? <Loading />}</>;
}
