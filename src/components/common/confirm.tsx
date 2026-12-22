'use client';
import { useState, type ReactNode } from 'react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/forms/field';

export interface ConfirmProps { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: ReactNode; action: string; destructive?: boolean; reasonLabel?: string; onConfirm: (reason: string) => Promise<unknown> }
/** Stays open until the action succeeds, so a failure never looks like success. */
export function Confirm({ open, onOpenChange, title, description, action, destructive, reasonLabel, onConfirm }: ConfirmProps) {
  const [busy, setBusy] = useState(false); const [reason, setReason] = useState('');
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!busy) { onOpenChange(o); setReason(''); } }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader>
        {reasonLabel && <Field label={reasonLabel} optional><Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} /></Field>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Keep as is</AlertDialogCancel>
          <Button variant={destructive ? 'destructive' : 'default'} disabled={busy} onClick={() => { setBusy(true); onConfirm(reason).then(() => { onOpenChange(false); setReason(''); }).catch(() => undefined).finally(() => setBusy(false)); }}>{busy ? 'Working…' : action}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
