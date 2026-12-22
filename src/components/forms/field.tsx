'use client';
import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { Label } from '@/components/ui/label';
import type { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';

/** Label, hint and error wired to one control for screen readers. */
export function Field({ label, error, hint, optional, className, children }: { label: ReactNode; error?: string | undefined; hint?: ReactNode; optional?: boolean; className?: string; children: ReactElement<Record<string, unknown>> }) {
  const auto = useId();
  const id = (children.props.id as string | undefined) ?? auto;
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ');
  return (
    <div className={cn('min-w-0 space-y-1.5', className)}>
      <Label htmlFor={id}>{label}{optional && <span className="font-normal text-muted-foreground">Optional</span>}</Label>
      {cloneElement(children, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy || undefined })}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
/** Puts server-side field errors next to the field. Returns true when at least one was placed. */
export const applyServerErrors = <T extends FieldValues>(form: UseFormReturn<T, unknown, never> | UseFormReturn<T>, e: ApiError): boolean => {
  const known = Object.keys((form as UseFormReturn<T>).getValues());
  const mine = e.details.filter((d) => known.includes(d.path.split('.')[0]!));
  mine.forEach((d) => (form as UseFormReturn<T>).setError(d.path as Path<T>, { message: d.message }));
  return mine.length > 0;
};
const selectClass = 'h-9 w-full min-w-0 rounded-md border border-input bg-card px-2.5 text-sm shadow-xs focus-visible:border-ring aria-invalid:border-destructive disabled:opacity-50';
export const NativeSelect = ({ className, options, placeholder, ...props }: React.ComponentProps<'select'> & { options: readonly (string | { value: string; label: string })[]; placeholder?: string }) => (
  <select {...props} className={cn(selectClass, className)}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
  </select>
);
