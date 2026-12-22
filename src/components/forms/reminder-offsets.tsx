'use client';
import { X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from './field';

export const offsetLabel = (o: number): string => (o === 0 ? 'On the deadline' : `${Math.abs(o)} day${Math.abs(o) === 1 ? '' : 's'} ${o < 0 ? 'before' : 'after'}`);
export function ReminderOffsets({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const [days, setDays] = useState('7'); const [when, setWhen] = useState('before');
  const add = (): void => { const n = Math.min(when === 'before' ? 60 : 120, Math.max(0, Number(days) || 0)); onChange([...new Set([...value, when === 'before' ? -n || 0 : n])].sort((a, b) => a - b)); };
  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-1.5">{value.map((o) => <li key={o} className="inline-flex h-7 items-center gap-1 rounded-md border bg-card pr-1 pl-2 text-xs">{offsetLabel(o)}<button type="button" className="rounded p-0.5 hover:bg-accent" aria-label={`Remove reminder ${offsetLabel(o)}`} onClick={() => onChange(value.filter((x) => x !== o))}><X className="size-3" /></button></li>)}{!value.length && <li className="text-muted-foreground">No automatic reminders</li>}</ul>
      <div className="flex items-center gap-2"><Input type="number" min={0} max={120} aria-label="Number of days" className="h-8 w-20" value={days} onChange={(e) => setDays(e.target.value)} /><NativeSelect aria-label="Before or after the deadline" className="h-8 w-44" value={when} onChange={(e) => setWhen(e.target.value)} options={[{ value: 'before', label: 'days before deadline' }, { value: 'after', label: 'days after deadline' }]} /><Button type="button" size="sm" variant="outline" onClick={add}>Add</Button></div>
    </div>
  );
}
