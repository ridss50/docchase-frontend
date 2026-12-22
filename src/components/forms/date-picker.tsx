'use client';
import { addMonths, endOfMonth, startOfMonth, subDays } from 'date-fns';
import { CalendarDays, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatDate, fromIso, toIso } from '@/lib/format';
import { cn } from '@/lib/utils';

export function DatePicker({ value, onChange, placeholder = 'Pick a date', min, clearable, className, ...props }: { value: string | null | undefined; onChange: (v: string | null) => void; placeholder?: string; min?: string; clearable?: boolean; className?: string; id?: string; 'aria-label'?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild><Button {...props} type="button" variant="outline" className={cn('flex-1 justify-start bg-card px-2.5 font-normal aria-invalid:border-destructive', !value && 'text-muted-foreground', className)}><CalendarDays className="text-muted-foreground" />{value ? formatDate(value) : placeholder}</Button></PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start"><Calendar mode="single" captionLayout="dropdown" startMonth={new Date(2015, 0)} endMonth={new Date(2040, 11)} selected={value ? fromIso(value) : undefined} defaultMonth={value ? fromIso(value) : undefined} {...(min ? { disabled: { before: fromIso(min) } } : {})} onSelect={(d) => { if (d) { onChange(toIso(d)); setOpen(false); } }} /></PopoverContent>
      </Popover>
      {clearable && value && <Button type="button" variant="ghost" size="icon" aria-label="Clear date" onClick={() => onChange(null)}><X /></Button>}
    </div>
  );
}
export interface Range { from: string; to: string }
export const rangePresets = (now = new Date()): { key: string; label: string; range: Range }[] => {
  const r = (a: Date, b: Date): Range => ({ from: toIso(a), to: toIso(b) }); const last = addMonths(now, -1);
  return [
    { key: 'today', label: 'Today', range: r(now, now) }, { key: '7d', label: 'Last 7 days', range: r(subDays(now, 6), now) }, { key: '30d', label: 'Last 30 days', range: r(subDays(now, 29), now) },
    { key: 'month', label: 'Current month', range: r(startOfMonth(now), now) }, { key: 'last-month', label: 'Previous month', range: r(startOfMonth(last), endOfMonth(last)) },
  ];
};
export function DateRangePicker({ value, onChange, className }: { value: Range; onChange: (r: Range) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<{ from?: Date | undefined; to?: Date | undefined } | undefined>();
  const presets = rangePresets();
  const match = presets.find((p) => p.range.from === value.from && p.range.to === value.to);
  const choose = (r: Range): void => { onChange(r); setOpen(false); };
  const text = match?.label ?? `${formatDate(value.from)} – ${formatDate(value.to)}`;
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setDraft({ from: fromIso(value.from), to: fromIso(value.to) }); }}>
      <PopoverTrigger asChild><Button variant="outline" className={cn('bg-card font-normal', className)} aria-label={`Date range: ${text}`}><CalendarDays className="text-muted-foreground" />{text}</Button></PopoverTrigger>
      <PopoverContent className="flex w-auto flex-col p-0 sm:flex-row" align="end">
        <div className="flex flex-wrap gap-1 border-b p-2 sm:w-36 sm:flex-col sm:border-r sm:border-b-0">{presets.map((p) => <Button key={p.key} variant={match?.key === p.key ? 'secondary' : 'ghost'} size="sm" className="justify-start font-normal" onClick={() => choose(p.range)}>{p.label}</Button>)}</div>
        <div><Calendar mode="range" selected={draft?.from ? { from: draft.from, to: draft.to } : undefined} {...(draft?.from ? { defaultMonth: draft.from } : {})} onSelect={(r) => setDraft(r)} />
          <div className="flex justify-end border-t p-2"><Button size="sm" disabled={!draft?.from || !draft.to} onClick={() => choose({ from: toIso(draft!.from!), to: toIso(draft!.to!) })}>Apply range</Button></div></div>
      </PopoverContent>
    </Popover>
  );
}
