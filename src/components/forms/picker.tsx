'use client';
import { Check, ChevronDown, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface Option { value: string; label: string; hint?: string }
interface Base { options: Option[]; placeholder: string; id?: string; className?: string; disabled?: boolean; onSearch?: (q: string) => void; 'aria-invalid'?: boolean; 'aria-describedby'?: string; 'aria-label'?: string }

function Shell({ text, empty, options, isOn, toggle, clear, onSearch, multi, className, ...props }: Base & { text: string; empty: boolean; isOn: (v: string) => boolean; toggle: (v: string) => void; clear?: (() => void) | undefined; multi: boolean }) {
  const [open, setOpen] = useState(false);
  const { placeholder: _p, ...rest } = props;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button {...rest} type="button" variant="outline" role="combobox" aria-expanded={open} className={cn('w-full justify-between bg-card px-2.5 font-normal aria-invalid:border-destructive', empty && 'text-muted-foreground', className)}>
          <span className="truncate">{text}</span>
          {clear && !empty ? <span role="button" tabIndex={0} aria-label="Clear selection" className="rounded p-0.5 hover:bg-accent" onClick={(e) => { e.stopPropagation(); e.preventDefault(); clear(); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); clear(); } }}><X className="size-3.5" /></span> : <ChevronDown className="size-4 text-muted-foreground" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-56 p-0" align="start">
        <Command shouldFilter={!onSearch}>
          <CommandInput placeholder="Search…" {...(onSearch ? { onValueChange: onSearch } : {})} />
          <CommandList>
            <CommandEmpty>No matches</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem key={o.value} value={`${o.label} ${o.hint ?? ''} ${o.value}`} onSelect={() => { toggle(o.value); if (!multi) setOpen(false); }}>
                  <Check className={cn('size-4', isOn(o.value) ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{o.label}</span>{o.hint && <span className="ml-auto truncate pl-2 text-xs text-muted-foreground">{o.hint}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
export const Picker = ({ value, onChange, clearable, ...p }: Base & { value: string | null | undefined; onChange: (v: string | null) => void; clearable?: boolean }) => {
  const chosen = p.options.find((o) => o.value === value);
  return <Shell {...p} multi={false} text={chosen?.label ?? p.placeholder} empty={!chosen} isOn={(v) => v === value} toggle={(v) => onChange(v)} clear={clearable ? () => onChange(null) : undefined} />;
};
export const MultiPicker = ({ value, onChange, noun = 'selected', ...p }: Base & { value: string[]; onChange: (v: string[]) => void; noun?: string }) => {
  const names = p.options.filter((o) => value.includes(o.value)).map((o) => o.label);
  return <Shell {...p} multi text={!value.length ? p.placeholder : names.length && names.length <= 2 ? names.join(', ') : `${value.length} ${noun}`} empty={!value.length} isOn={(v) => value.includes(v)} toggle={(v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])} clear={() => onChange([])} />;
};
