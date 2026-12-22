'use client';
import { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload } from 'lucide-react';
import { NativeSelect } from '@/components/forms/field';
import { Tag } from '@/components/common/status';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAction } from '@/hooks/use-api';
import { api } from '@/lib/api';
import { saveFile } from '@/lib/files';
import { plural } from '@/lib/format';

const FIELDS: [string, string][] = [['companyName', 'Company name *'], ['contactPerson', 'Contact person'], ['email', 'Email *'], ['phone', 'Phone'], ['businessType', 'Business type'], ['industry', 'Industry'], ['country', 'Country'], ['currency', 'Currency'], ['address', 'Address'], ['taxId', 'Tax ID'], ['clientCode', 'Client ID'], ['tags', 'Tags']];
interface Preview { headers: string[]; mapping: Record<string, string>; rows: { line: number; values: Record<string, string>; errors: string[]; duplicateOf: string | null }[]; summary: { total: number; valid: number; invalid: number; duplicates: number } }
interface Result { created: number; updated: number; skipped: number; failed: { line: number; error: string }[] }

export function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [csv, setCsv] = useState(''); const [preview, setPreview] = useState<Preview | null>(null); const [duplicates, setDuplicates] = useState('skip'); const [result, setResult] = useState<Result | null>(null);
  const check = useAction((v: { csv: string; mapping?: Record<string, string> }) => api.post<Preview>('/clients/import/preview', v), { onSuccess: setPreview });
  const run = useAction(() => api.post<Result>('/clients/import', { csv, mapping: preview!.mapping, duplicates }), { onSuccess: setResult });
  const drop = useDropzone({ multiple: false, accept: { 'text/csv': ['.csv'] }, onDrop: ([f]) => { if (f) void f.text().then((t) => { setCsv(t); check.mutate({ csv: t }); }); } });
  const close = (o: boolean): void => { onOpenChange(o); if (!o) { setCsv(''); setPreview(null); setResult(null); } };
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>Import clients</DialogTitle><DialogDescription>{result ? 'Import finished.' : preview ? 'Match your columns, then check the preview. Nothing is saved until you import.' : 'Upload a CSV file with one client per row.'}</DialogDescription></DialogHeader>
        {result ? (
          <div className="space-y-3"><p className="flex flex-wrap gap-2"><Tag tone="success">{result.created} added</Tag><Tag tone="info">{result.updated} updated</Tag><Tag>{result.skipped} duplicates skipped</Tag><Tag tone={result.failed.length ? 'danger' : 'neutral'}>{result.failed.length} failed</Tag></p>{result.failed.length > 0 && <ul className="max-h-60 space-y-1 overflow-y-auto rounded-md border p-3">{result.failed.map((f) => <li key={f.line}>Line {f.line}: {f.error}</li>)}</ul>}</div>
        ) : !preview ? (
          <><div {...drop.getRootProps()} className="cursor-pointer rounded-lg border border-dashed border-input p-10 text-center hover:bg-accent"><input {...drop.getInputProps()} aria-label="CSV file" /><Upload className="mx-auto mb-2 size-5 text-muted-foreground" />{check.isPending ? 'Reading file…' : 'Drop a CSV file here, or click to choose one'}</div><Button variant="link" className="justify-self-start px-0" onClick={() => void saveFile('/clients/import/sample')}>Download a sample CSV</Button></>
        ) : (
          <div className="min-w-0 space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{FIELDS.map(([f, l]) => <label key={f} className="space-y-1 text-xs"><span className="text-muted-foreground">{l}</span><NativeSelect className="h-8" placeholder="Not imported" options={preview.headers} value={preview.mapping[f] ?? ''} onChange={(e) => { const m = { ...preview.mapping }; if (e.target.value) m[f] = e.target.value; else delete m[f]; check.mutate({ csv, mapping: m }); }} /></label>)}</div>
            <p className="flex flex-wrap gap-2"><Tag>{plural(preview.summary.total, 'row')}</Tag><Tag tone="success">{preview.summary.valid} valid</Tag>{preview.summary.invalid > 0 && <Tag tone="danger">{preview.summary.invalid} with errors</Tag>}{preview.summary.duplicates > 0 && <Tag tone="warning">{plural(preview.summary.duplicates, 'duplicate')}</Tag>}</p>
            <div className="max-h-64 overflow-auto rounded-md border"><table className="w-full text-xs"><thead className="sticky top-0 bg-muted text-left"><tr>{['Line', 'Company', 'Contact', 'Email', 'Result'].map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr></thead><tbody>{preview.rows.slice(0, 100).map((r) => <tr key={r.line} className="border-t align-top"><td className="px-2 py-1.5">{r.line}</td><td className="px-2 py-1.5">{r.values.companyName}</td><td className="px-2 py-1.5">{r.values.contactPerson}</td><td className="px-2 py-1.5">{r.values.email}</td><td className="px-2 py-1.5">{r.errors.length ? <span className="text-destructive">{r.errors.join('. ')}</span> : r.duplicateOf ? <span className="text-warning">Same as {r.duplicateOf}</span> : <span className="text-success">Ready</span>}</td></tr>)}</tbody></table></div>
            {preview.summary.duplicates > 0 && <label className="flex items-center gap-2">When a client already exists<NativeSelect className="w-56" value={duplicates} onChange={(e) => setDuplicates(e.target.value)} options={[{ value: 'skip', label: 'Skip it' }, { value: 'update', label: 'Update the existing client' }, { value: 'create', label: 'Add it anyway' }]} /></label>}
          </div>
        )}
        <DialogFooter>{result ? <Button onClick={() => close(false)}>Done</Button> : preview && <><Button variant="outline" onClick={() => setPreview(null)}>Choose another file</Button><Button disabled={!preview.summary.valid || run.isPending} onClick={() => run.mutate()}>{run.isPending ? 'Importing…' : `Import ${plural(preview.summary.valid, 'client')}`}</Button></>}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
