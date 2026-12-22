'use client';
import { FILE_FORMATS, formatPeriod } from '@docchase/shared';
import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Meter } from '@/components/common/page';
import { DatePicker } from '@/components/forms/date-picker';
import { Field, NativeSelect } from '@/components/forms/field';
import { Picker } from '@/components/forms/picker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAction } from '@/hooks/use-api';
import { useCategories, useClientOptions } from '@/hooks/use-options';
import { api } from '@/lib/api';
import { bytes } from '@/lib/format';

export function UploadDialog({ open, onOpenChange, clientId }: { open: boolean; onOpenChange: (o: boolean) => void; clientId?: string | undefined }) {
  const [client, setClient] = useState<string | null>(clientId ?? null); const [category, setCategory] = useState(''); const [from, setFrom] = useState<string | null>(null); const [to, setTo] = useState<string | null>(null); const [files, setFiles] = useState<File[]>([]); const [progress, setProgress] = useState(0);
  const clients = useClientOptions(); const categories = useCategories();
  const drop = useDropzone({ maxSize: 25 * 1024 * 1024, onDrop: (a) => setFiles((f) => [...f, ...a]) });
  const upload = useAction(async () => { for (const [i, f] of files.entries()) await api.upload('/documents', f, { clientId: client!, categoryId: category || undefined, periodStart: from ?? undefined, periodEnd: to ?? undefined }, (p) => setProgress(Math.round(((i + p / 100) / files.length) * 100))); }, { success: 'Documents uploaded', onSuccess: () => { setFiles([]); setProgress(0); onOpenChange(false); } });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>Upload documents</DialogTitle><DialogDescription>For files that are not part of a request. To answer a request for a client, open the request instead.</DialogDescription></DialogHeader>
      <div className="space-y-4">
        {!clientId && <Field label="Client"><Picker {...clients} placeholder="Choose a client" value={client} onChange={setClient} /></Field>}
        <Field label="Category" optional><NativeSelect placeholder="No category" options={categories} value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Period starts" optional><DatePicker clearable value={from} onChange={setFrom} /></Field><Field label="Period ends" optional hint={from && to ? formatPeriod(from, to) : undefined}><DatePicker clearable value={to} onChange={setTo} /></Field></div>
        <div {...drop.getRootProps()} className="cursor-pointer rounded-lg border border-dashed border-input p-6 text-center hover:bg-accent"><input {...drop.getInputProps()} aria-label="Files" /><FileUp className="mx-auto mb-1.5 size-5 text-muted-foreground" />Drop files here, or click to choose<p className="mt-1 text-xs text-muted-foreground uppercase">{FILE_FORMATS.join(', ')}</p></div>
        {drop.fileRejections.length > 0 && <p role="alert" className="text-destructive">{drop.fileRejections[0]!.file.name} is larger than 25 MB</p>}
        {files.length > 0 && <ul className="space-y-1">{files.map((f, i) => <li key={`${f.name}${i}`} className="flex justify-between gap-2"><span className="truncate">{f.name}</span><span className="text-muted-foreground">{bytes(f.size)}</span></li>)}</ul>}
        {upload.isPending && <Meter value={progress} label="Upload progress" />}
      </div>
      <DialogFooter><Button disabled={!client || !files.length || !from !== !to || upload.isPending} onClick={() => upload.mutate()}>{upload.isPending ? 'Uploading…' : 'Upload'}</Button></DialogFooter></DialogContent></Dialog>
  );
}
