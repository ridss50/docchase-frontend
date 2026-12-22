'use client';
import { useSession } from '@/hooks/use-session';
import { formatDate, formatPeriod } from '@/lib/format';

interface Props { title: string; description?: string; instructions?: string; dueDate?: string; periodStart?: string | null; periodEnd?: string | null; sections: { key?: string; name: string; items: { key?: string; name: string; description: string; isRequired: boolean }[] }[] }
/** Read-only impression of what the client sees. */
export function PortalPreview({ title, description, instructions, dueDate, periodStart, periodEnd, sections }: Props) {
  const { organization } = useSession();
  return (
    <div className="overflow-hidden rounded-lg border bg-card" aria-label="Client portal preview">
      <div className="border-b px-5 py-3 font-semibold" style={{ borderTop: `3px solid ${organization?.brandColor ?? '#4F46E5'}` }}>{organization?.name}</div>
      <div className="space-y-4 p-5">
        <div><h3 className="text-lg font-semibold">{title || 'Untitled request'}</h3><p className="text-muted-foreground">{[periodStart && formatPeriod(periodStart, periodEnd), dueDate && `Due ${formatDate(dueDate)}`].filter(Boolean).join(', ')}</p>{description && <p className="mt-2">{description}</p>}{instructions && <p className="mt-2 whitespace-pre-line">{instructions}</p>}</div>
        {sections.map((s, i) => <section key={s.key ?? i}><h4 className="mb-1.5 font-medium">{s.name}</h4><ul className="divide-y rounded-md border">{s.items.map((d, j) => <li key={d.key ?? j} className="flex items-center justify-between gap-3 px-3 py-2.5"><span><span className="font-medium">{d.name || 'Untitled document'}</span>{!d.isRequired && <span className="text-muted-foreground"> (optional)</span>}{d.description && <span className="block text-xs text-muted-foreground">{d.description}</span>}</span><span className="shrink-0 rounded-md border px-2.5 py-1 text-xs text-muted-foreground">Upload</span></li>)}</ul></section>)}
      </div>
    </div>
  );
}
