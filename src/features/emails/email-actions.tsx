'use client';
import { OPEN_REQUEST_STATUSES, dateInTimezone, diffDays } from '@docchase/shared';
import type { EmailLog, Page, RequestDetail } from '@docchase/types';
import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Confirm } from '@/components/common/confirm';
import { Facts } from '@/components/common/page';
import { Loading } from '@/components/common/states';
import { useAction, useApi } from '@/hooks/use-api';
import { useSession } from '@/hooks/use-session';
import { dateTime, formatDate, plural } from '@/lib/format';
import { resendRequestLink, retryEmail, sendReminder, type ReminderHistoryItem } from './email-api';
import { BLOCKED } from './email-status';

/**
 * Three different ways to email a client, kept apart on purpose (contract §12):
 * retry repeats one failed email, resend emails one contact a new link with the full checklist,
 * and a reminder emails every contact about only what is still missing.
 * Each needs a confirmation, and none is ever repeated by the browser on its own.
 */
export const useEmailPermissions = (): { retry: boolean; resend: boolean; remind: boolean } => {
  const { can } = useSession();
  return { retry: can('requests.manage', 'automation.manage'), resend: can('requests.manage'), remind: can('reminders.manage') };
};

/** Addresses this request's emails bounced from, were reported as spam by, or skipped as blocked. */
export const useBlockedAddresses = (requestId: string | null): Set<string> => {
  const query = useApi<Page<EmailLog>>(requestId ? '/email-logs' : null, { requestId: requestId ?? undefined, deliveryStatus: BLOCKED.join(','), pageSize: 100 });
  return new Set((query.data?.data ?? []).map((e) => e.toEmail.toLowerCase()));
};

const Warning = ({ children }: { children: ReactNode }) => <p role="alert" className="flex items-start gap-2 rounded-md bg-warning/10 px-3 py-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden /><span>{children}</span></p>;

export function RetryEmailDialog({ email, onClose }: { email: EmailLog | null; onClose: () => void }) {
  const retry = useAction((id: string) => retryEmail(id), { success: 'Email sent again. Its delivery status appears in the history.' });
  return (
    <Confirm open={!!email} onOpenChange={(o) => !o && onClose()} title="Send this email again?" cancel="Cancel" action="Send again" busyLabel="Sending…"
      description={email && <>DocChase sends <strong>{email.subject}</strong> to {email.toEmail} as a new email, built from current details. A secure link in it is a new one. The failed email stays in the history as it was.</>}
      onConfirm={() => retry.mutateAsync(email!.id)} />
  );
}

export function ResendLinkDialog({ request, recipient, onClose }: { request: RequestDetail; recipient: RequestDetail['recipients'][number] | null; onClose: () => void }) {
  const blocked = useBlockedAddresses(recipient ? request.id : null); const isBlocked = !!recipient && blocked.has(recipient.email.toLowerCase());
  const resend = useAction((id: string) => resendRequestLink(request.id, id), { success: () => `A new secure link was emailed to ${recipient?.email ?? 'the contact'}` });
  return (
    <Confirm open={!!recipient} onOpenChange={(o) => !o && onClose()} title="Email a new secure link?" cancel="Cancel" action="Send link" busyLabel="Sending…" disabled={isBlocked}
      description={recipient && <>{recipient.name} ({recipient.email}) gets the document request again, with the full checklist, the due date and a new secure link. Links already sent keep working.</>}
      onConfirm={() => resend.mutateAsync(recipient!.id)}>
      {isBlocked && <Warning>An earlier email to {recipient.email} bounced or was reported as spam, so this address is blocked and would not receive it. Correct the contact&apos;s email address first.</Warning>}
    </Confirm>
  );
}

/** Missing required items are what a reminder lists. */
export const outstanding = (r: RequestDetail): string[] => r.sections.flatMap((s) => s.items.filter((i) => i.isRequired && (i.status === 'pending' || i.status === 'rejected')).map((i) => i.name));

export function ReminderDialog({ requestId, open, onOpenChange }: { requestId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { settings } = useSession();
  const request = useApi<RequestDetail>(open ? `/requests/${requestId}` : null); const history = useApi<ReminderHistoryItem[]>(open ? `/reminders/${requestId}/history` : null);
  const blocked = useBlockedAddresses(open ? requestId : null);
  const send = useAction(() => sendReminder(requestId), { success: (o) => `Reminder sent for ${plural(o.pending, 'missing document')}` });
  const r = request.data; const missing = r ? outstanding(r) : [];
  const today = dateInTimezone(new Date(), settings?.timezone ?? 'UTC'); const late = r ? diffDays(today, r.dueDate) : 0;
  const last = (history.data ?? []).filter((h) => h.audience === 'client' && h.status === 'sent').at(-1);
  const reachable = r ? r.recipients.filter((c) => !blocked.has(c.email.toLowerCase())) : [];
  const reason = !r ? null : !OPEN_REQUEST_STATUSES.includes(r.status) ? `This request is ${r.status === 'draft' ? 'a draft' : r.status}, so no reminder is needed.` : !missing.length ? 'Nothing required is missing, so there is nothing to remind about.' : !r.recipients.length ? 'No contact of this client can use the portal, so nobody can be reminded.' : !reachable.length ? 'Every contact of this request has a blocked address.' : null;
  return (
    <Confirm open={open} onOpenChange={onOpenChange} title="Send a reminder?" cancel="Cancel" action="Send Reminder" busyLabel="Sending…" disabled={!r || !!reason}
      description="Send a reminder to this client for the remaining requested documents?"
      onConfirm={() => send.mutateAsync()}>
      {!r ? (request.error ? <Warning>{request.error.message}</Warning> : <Loading rows={3} />) : (
        <div className="space-y-3 text-sm">
          <Facts items={[
            ['Client', r.clientName], ['Request', r.title],
            ['Recipients', <ul key="to">{r.recipients.map((c) => <li key={c.id} className="break-all">{c.name} &lt;{c.email}&gt;{blocked.has(c.email.toLowerCase()) && <span className="ml-1 text-destructive">(blocked, will not receive it)</span>}</li>)}</ul>],
            ['Due', `${formatDate(r.dueDate)}${late > 0 ? `, ${plural(late, 'day')} overdue` : ''}`],
            ['Last reminder', last ? dateTime(last.processedAt ?? last.scheduledFor) : history.data ? 'None sent yet' : '…'],
          ]} />
          {missing.length > 0 && <div><p className="mb-1 font-medium">Still missing</p><ul className="max-h-40 list-disc space-y-0.5 overflow-y-auto pl-5">{missing.map((m, i) => <li key={`${m}${i}`}>{m}</li>)}</ul></div>}
          {reason && <Warning>{reason}</Warning>}
          <p className="text-xs text-muted-foreground">Limits: one manual reminder a minute, five per request a day.</p>
        </div>
      )}
    </Confirm>
  );
}
