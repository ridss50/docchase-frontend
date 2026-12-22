'use client';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { FILE_FORMATS, type FileFormat } from '@docchase/shared';
import type { ChecklistItem } from '@docchase/types';
import type { SectionInput } from '@docchase/validation';
import { ChevronDown, Copy, GripVertical, Paperclip, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Field, NativeSelect } from '@/components/forms/field';
import { DatePicker } from '@/components/forms/date-picker';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useCategories } from '@/hooks/use-options';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

export interface EditorItem { key: string; id?: string | undefined; name: string; categoryId: string | null; description: string; instructions: string; isRequired: boolean; acceptedFormats: FileFormat[]; maxFileSizeMb: number; allowMultiple: boolean; minFiles: number; expectedPeriodStart: string | null; expectedPeriodEnd: string | null; exampleStorageKey: string | null; exampleFilename: string | null }
export interface EditorSection { key: string; name: string; items: EditorItem[] }
let counter = 0;
const key = (): string => `k${++counter}`;
export const newItem = (maxMb = 25): EditorItem => ({ key: key(), name: '', categoryId: null, description: '', instructions: '', isRequired: true, acceptedFormats: [...FILE_FORMATS], maxFileSizeMb: maxMb, allowMultiple: false, minFiles: 1, expectedPeriodStart: null, expectedPeriodEnd: null, exampleStorageKey: null, exampleFilename: null });
export const newSection = (name = 'Documents'): EditorSection => ({ key: key(), name, items: [] });
export const toEditor = (sections: { name: string; items: ChecklistItem[] }[], keepIds: boolean): EditorSection[] => sections.map((s) => ({ key: key(), name: s.name, items: s.items.map((i) => ({ ...newItem(), ...(keepIds ? { id: i.id } : {}), name: i.name, categoryId: i.categoryId, description: i.description, instructions: i.instructions, isRequired: i.isRequired, acceptedFormats: i.acceptedFormats, maxFileSizeMb: i.maxFileSizeMb, allowMultiple: i.allowMultiple, minFiles: i.minFiles, expectedPeriodStart: i.expectedPeriodStart ?? null, expectedPeriodEnd: i.expectedPeriodEnd ?? null, exampleStorageKey: i.exampleStorageKey ?? null, exampleFilename: i.exampleFilename })) }));
export const fromEditor = (sections: EditorSection[]): SectionInput[] => sections.map((s) => ({ name: s.name.trim(), items: s.items.map(({ key: _k, ...i }) => i) }));
export const checklistProblem = (sections: EditorSection[]): string | null => (!sections.some((s) => s.items.length) ? 'Add at least one document' : sections.some((s) => !s.name.trim()) ? 'Give every section a name' : sections.some((s) => s.items.some((i) => !i.name.trim())) ? 'Give every document a name' : sections.some((s) => s.items.some((i) => !i.acceptedFormats.length)) ? 'Choose at least one file format for every document' : null);

function ItemRow({ item, onChange, onRemove, onDuplicate, showPeriod }: { item: EditorItem; onChange: (patch: Partial<EditorItem>) => void; onRemove: () => void; onDuplicate: () => void; showPeriod: boolean }) {
  const [open, setOpen] = useState(false); const categories = useCategories(); const file = useRef<HTMLInputElement>(null);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.key }); const name = item.name || 'Untitled document';
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn('rounded-md border bg-card', isDragging && 'relative z-10 shadow-lg')}>
      <div className="flex flex-wrap items-center gap-2 p-2 sm:flex-nowrap">
        <button type="button" {...attributes} {...listeners} aria-label={`Move ${name}`} className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:text-foreground"><GripVertical className="size-4" /></button>
        <Input aria-label="Document name" placeholder="Document name" value={item.name} onChange={(e) => onChange({ name: e.target.value })} className="h-8 min-w-40 flex-1" />
        <NativeSelect aria-label={`Category of ${name}`} className="h-8 w-36" placeholder="No category" options={categories} value={item.categoryId ?? ''} onChange={(e) => onChange({ categoryId: e.target.value || null })} />
        <label className="flex items-center gap-1.5 text-xs"><Switch checked={item.isRequired} onCheckedChange={(isRequired) => onChange({ isRequired })} aria-label={`${name} is required`} /><span className="w-14">{item.isRequired ? 'Required' : 'Optional'}</span></label>
        <div className="flex"><Button type="button" variant="ghost" size="icon-sm" aria-expanded={open} aria-label={`Options for ${name}`} onClick={() => setOpen(!open)}><ChevronDown className={cn('transition-transform', open && 'rotate-180')} /></Button><Button type="button" variant="ghost" size="icon-sm" aria-label={`Duplicate ${name}`} onClick={onDuplicate}><Copy /></Button><Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${name}`} onClick={onRemove}><Trash2 /></Button></div>
      </div>
      {open && (
        <div className="grid gap-4 border-t p-3 sm:grid-cols-2">
          <Field label="Description" optional><Input value={item.description} onChange={(e) => onChange({ description: e.target.value })} /></Field>
          <Field label="Instructions for the client" optional><Textarea rows={1} value={item.instructions} onChange={(e) => onChange({ instructions: e.target.value })} /></Field>
          <fieldset className="sm:col-span-2"><legend className="mb-1.5 font-medium">Accepted formats</legend><div className="flex flex-wrap gap-x-4 gap-y-2">{FILE_FORMATS.map((f) => <label key={f} className="flex items-center gap-1.5 uppercase"><Checkbox checked={item.acceptedFormats.includes(f)} onCheckedChange={(c) => onChange({ acceptedFormats: c === true ? [...item.acceptedFormats, f] : item.acceptedFormats.filter((x) => x !== f) })} />{f}</label>)}</div></fieldset>
          <Field label="Largest file, in MB"><Input type="number" min={1} max={25} value={item.maxFileSizeMb} onChange={(e) => onChange({ maxFileSizeMb: Math.min(25, Math.max(1, Number(e.target.value) || 1)) })} /></Field>
          <div className="flex items-end gap-4"><label className="flex h-9 items-center gap-2"><Switch checked={item.allowMultiple} onCheckedChange={(allowMultiple) => onChange({ allowMultiple, ...(allowMultiple ? {} : { minFiles: 1 }) })} />Several files</label>{item.allowMultiple && <Field label="At least"><Input type="number" min={1} max={50} className="w-20" value={item.minFiles} onChange={(e) => onChange({ minFiles: Math.min(50, Math.max(1, Number(e.target.value) || 1)) })} /></Field>}</div>
          {showPeriod && <><Field label="Period starts" optional hint="Uses the request period when empty"><DatePicker clearable value={item.expectedPeriodStart} onChange={(v) => onChange({ expectedPeriodStart: v })} /></Field><Field label="Period ends" optional><DatePicker clearable value={item.expectedPeriodEnd} onChange={(v) => onChange({ expectedPeriodEnd: v })} /></Field></>}
          <div className="flex items-center gap-2 sm:col-span-2"><input ref={file} type="file" hidden accept={FILE_FORMATS.map((f) => `.${f}`).join(',')} onChange={(e) => { const f = e.target.files?.[0]; if (f) api.upload<{ exampleStorageKey: string; exampleFilename: string }>('/uploads/examples', f).then(onChange).catch((x: Error) => toast.error(x.message)); e.target.value = ''; }} />{item.exampleFilename ? <><Paperclip className="size-4 text-muted-foreground" /><span className="truncate">{item.exampleFilename}</span><Button type="button" size="xs" variant="ghost" onClick={() => onChange({ exampleFilename: null, exampleStorageKey: null })}>Remove example</Button></> : <Button type="button" size="sm" variant="outline" onClick={() => file.current?.click()}><Paperclip />Attach an example</Button>}</div>
        </div>
      )}
    </li>
  );
}
/** Used by both the template builder and the request builder. Reordering works with a mouse, touch and the keyboard. */
export function ChecklistEditor({ value, onChange, showPeriod = false, maxMb = 25 }: { value: EditorSection[]; onChange: (s: EditorSection[]) => void; showPeriod?: boolean; maxMb?: number }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const patch = (k: string, p: Partial<EditorSection>): void => onChange(value.map((s) => (s.key === k ? { ...s, ...p } : s)));
  const end = ({ active, over }: DragEndEvent): void => {
    if (!over || active.id === over.id) return;
    const from = value.find((s) => s.items.some((i) => i.key === active.id)); const to = value.find((s) => s.key === over.id || s.items.some((i) => i.key === over.id));
    if (!from || !to) return;
    const a = from.items.findIndex((i) => i.key === active.id); const b = to.items.findIndex((i) => i.key === over.id);
    if (from === to) { patch(from.key, { items: arrayMove(from.items, a, b) }); return; }
    const moved = from.items[a]!; const at = b < 0 ? to.items.length : b;
    onChange(value.map((s) => (s === from ? { ...s, items: s.items.filter((i) => i !== moved) } : s === to ? { ...s, items: [...s.items.slice(0, at), moved, ...s.items.slice(at)] } : s)));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
      <div className="space-y-5">
        {value.map((s, n) => (
          <section key={s.key} aria-label={s.name || `Section ${n + 1}`}>
            <div className="mb-2 flex items-center gap-2"><Input aria-label="Section name" value={s.name} onChange={(e) => patch(s.key, { name: e.target.value })} className="h-8 max-w-72 border-transparent bg-transparent px-1 font-semibold shadow-none hover:border-input focus:border-input" /><span className="text-xs text-muted-foreground">{s.items.length}</span><Button type="button" variant="ghost" size="xs" className="ml-auto text-muted-foreground" onClick={() => onChange(value.filter((x) => x !== s))}>Remove section</Button></div>
            <SortableContext items={s.items.map((i) => i.key)} strategy={verticalListSortingStrategy}><ul className="space-y-1.5">{s.items.map((i) => <ItemRow key={i.key} item={i} showPeriod={showPeriod} onChange={(p) => patch(s.key, { items: s.items.map((x) => (x.key === i.key ? { ...x, ...p } : x)) })} onRemove={() => patch(s.key, { items: s.items.filter((x) => x !== i) })} onDuplicate={() => patch(s.key, { items: s.items.flatMap((x) => (x === i ? [x, { ...x, id: undefined, key: key(), name: `${x.name} (copy)` }] : [x])) })} />)}</ul></SortableContext>
            <Button type="button" variant="ghost" size="sm" className="mt-1.5 text-link" onClick={() => patch(s.key, { items: [...s.items, newItem(maxMb)] })}><Plus />Add document</Button>
          </section>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, newSection(value.length ? 'New section' : 'Documents')])}><Plus />Add section</Button>
      </div>
    </DndContext>
  );
}
