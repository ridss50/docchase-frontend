'use client';
import { FILE_FORMATS, formatPeriod } from '@docchase/shared';
import { FileUp, X } from 'lucide-react';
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
import { acceptFor, checkFile } from '@/lib/files';
import { bytes } from '@/lib/format';

export function UploadDialog({ open, onOpenChange, clientId }: { open: boolean; onOpenChange: (o: boolean) => void; clientId?: string | undefined }) {
  const [client, setClient] = useState<string | null>(clientId ?? null); const [category, setCategory] = useState(''); const [from, setFrom] = useState<string | null>(null); const [to, setTo] = useState<string | null>(null); const [files, setFiles] = useState<File[]>([]); const [progress, setProgress] = useState(0);
  const clients = useClientOptions(); const categories = useCategories();
  const [rejected, setRejected] = useState<string[]>([]);
  const drop = useDropzone({ accept: acceptFor(), validator: (f) => { const m = checkFile(f); return m ? { code: 'invalid', message: m } : null; }, onDrop: (a, r) => { setFiles((f) => [...f, ...a]); setRejected(r.map((x) => x.errors[0]?.code === 'invalid' ? x.errors[0].message : checkFile(x.file) ?? `${x.file.name} cannot be uploaded.`)); } });
  // Each file leaves the list once it is stored, so trying again after a failure never uploads the same file twice.
  const upload = useAction(async () => {
    const queue = [...files];
    for (const [i, f] of queue.entries()) {
      await api.upload('/documents', f, { clientId: client!, categoryId: category || undefined, periodStart: from ?? undefined, periodEnd: to ?? undefined }, (p) => setProgress(Math.round(((i + p / 100) / queue.length) * 100)));
      setFiles((l) => l.filter((x) => x !== f));
    }
  }, { success: 'Documents uploaded', onSuccess: () => { setFiles([]); setProgress(0); setRejected([]); onOpenChange(false); }, onError: () => { setProgress(0); } });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}><DialogContent><DialogHeader><DialogTitle>Upload documents</DialogTitle><DialogDescription>For files that are not part of a request. To answer a request for a client, open the request instead.</DialogDescription></DialogHeader>
      <div className="space-y-4">
        {!clientId && <Field label="Client"><Picker {...clients} placeholder="Choose a client" value={client} onChange={setClient} /></Field>}
        <Field label="Category" optional><NativeSelect placeholder="No category" options={categories} value={category} onChange={(e) => setCategory(e.target.value)} /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Period starts" optional><DatePicker clearable value={from} onChange={setFrom} /></Field><Field label="Period ends" optional hint={from && to ? formatPeriod(from, to) : undefined}><DatePicker clearable value={to} onChange={setTo} /></Field></div>
        <div {...drop.getRootProps()} className="cursor-pointer rounded-lg border border-dashed border-input p-6 text-center hover:bg-accent"><input {...drop.getInputProps()} aria-label="Files" /><FileUp className="mx-auto mb-1.5 size-5 text-muted-foreground" />Drop files here, or click to choose<p className="mt-1 text-xs text-muted-foreground uppercase">{FILE_FORMATS.join(', ')}</p></div>
        {rejected.length > 0 && <div role="alert" className="space-y-0.5 text-destructive">{rejected.map((m) => <p key={m}>{m}</p>)}</div>}
        {files.length > 0 && <ul className="space-y-1">{files.map((f, i) => <li key={`${f.name}${i}`} className="flex items-center justify-between gap-2"><span className="truncate">{f.name}</span><span className="flex shrink-0 items-center gap-2 text-muted-foreground">{bytes(f.size)}{!upload.isPending && <Button variant="ghost" size="icon-xs" aria-label={`Remove ${f.name}`} onClick={() => setFiles((l) => l.filter((x) => x !== f))}><X /></Button>}</span></li>)}</ul>}
        {upload.isPending && <Meter value={progress} label="Upload progress" />}
      </div>
      <DialogFooter><Button disabled={!client || !files.length || !from !== !to || upload.isPending} onClick={() => upload.mutate()}>{upload.isPending ? 'Uploading…' : upload.isError && files.length ? 'Try again' : 'Upload'}</Button></DialogFooter></DialogContent></Dialog>
  );
}
