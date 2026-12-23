'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/forms/field';

export interface ConfirmProps { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: ReactNode; action: string; busyLabel?: string; cancel?: string; destructive?: boolean; reasonLabel?: string; disabled?: boolean; children?: ReactNode; onConfirm: (reason: string) => Promise<unknown> }
/** Stays open until the action succeeds, so a failure never looks like success. */
export function Confirm({ open, onOpenChange, title, description, action, busyLabel = 'Working…', cancel = 'Keep as is', destructive, reasonLabel, disabled, children, onConfirm }: ConfirmProps) {
  // The ref blocks a second click that lands before React re-renders. After a success it stays set until the
  // dialog is opened again, so one confirmation can never act twice. After a failure it is released for a retry.
  const [busy, setBusy] = useState(false); const running = useRef(false); const [done, setDone] = useState(false); const [reason, setReason] = useState('');
  useEffect(() => { if (open) { running.current = false; setDone(false); } }, [open]);
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!busy) { onOpenChange(o); setReason(''); } }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader>
        {children}
        {reasonLabel && <Field label={reasonLabel} optional><Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} /></Field>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{cancel}</AlertDialogCancel>
          <Button variant={destructive ? 'destructive' : 'default'} disabled={busy || done || disabled} onClick={() => { if (running.current) return; running.current = true; setBusy(true); onConfirm(reason).then(() => { setDone(true); onOpenChange(false); setReason(''); }, () => { running.current = false; }).finally(() => setBusy(false)); }}>{busy ? busyLabel : action}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
