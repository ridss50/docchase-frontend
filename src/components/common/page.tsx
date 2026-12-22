import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const PageHeader = ({ title, description, crumbs, actions, meta }: { title: ReactNode; description?: ReactNode; crumbs?: { label: string; href: string }[]; actions?: ReactNode; meta?: ReactNode }) => (
  <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
      {crumbs && <nav aria-label="Breadcrumb" className="mb-1.5 flex items-center gap-1 text-xs text-muted-foreground">{crumbs.map((c) => <span key={c.href} className="flex items-center gap-1"><Link href={c.href} className="hover:text-foreground">{c.label}</Link><ChevronRight className="size-3" aria-hidden /></span>)}</nav>}
      <div className="flex flex-wrap items-center gap-2"><h1 className="text-xl font-semibold tracking-tight">{title}</h1>{meta}</div>
      {description && <p className="mt-1 max-w-prose text-muted-foreground">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>
);
export const Panel = ({ title, description, action, children, className, bodyClass }: { title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) => (
  <section className={cn('min-w-0 rounded-lg border bg-card', className)}>
    {(title || action) && <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-2"><div><h2 className="text-sm font-semibold">{title}</h2>{description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}</div>{action}</div>}
    <div className={cn('px-4 pt-1 pb-4', !title && 'pt-4', bodyClass)}>{children}</div>
  </section>
);
export const Meter = ({ value, label, className, showValue = true }: { value: number; label: string; className?: string; showValue?: boolean }) => (
  <div className={cn('flex items-center gap-2', className)}>
    <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-primary/15"><div className={cn('h-full rounded-full transition-[width]', value >= 100 ? 'bg-success-fill' : 'bg-primary')} style={{ width: `${value}%` }} /></div>
    {showValue && <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{value}%</span>}
  </div>
);
export const Facts = ({ items, className }: { items: [string, ReactNode][]; className?: string }) => (
  <dl className={cn('grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-2', className)}>{items.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words">{v || '—'}</dd></div>)}</dl>
);
