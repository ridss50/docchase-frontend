'use client';
import type { EmailLog, Page, RequestDetail } from '@docchase/types';
import { CircleCheck, Info, MailWarning, RotateCcw, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/use-api';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { RetryEmailDialog, useEmailPermissions } from './email-actions';
import { BLOCKED, EmailStatusBadge, IN_FLIGHT } from './email-status';

const OK = ['accepted', 'delayed', 'delivered'];

/**
 * What happened to the document request email right after a request was sent, read from the email
 * history. A failed email is retried on its own: retrying never creates another request.
 */
export function EmailOutcome({ request, onDismiss }: { request: RequestDetail; onDismiss: () => void }) {
  const can = useEmailPermissions(); const [retry, setRetry] = useState<EmailLog | null>(null);
  const query = useApi<Page<EmailLog>>('/email-logs', { requestId: request.id, type: 'document_request', pageSize: 50 }, {
    // Temporary failures are retried by the backend; check back while that is going on, and not otherwise.
    refetchInterval: (d) => (d?.data.some((e) => e.deliveryStatus === 'pending' || e.deliveryStatus === 'processing') ? 15_000 : false),
  });
  const rows = query.data?.data ?? []; const failed = rows.filter((e) => !OK.includes(e.deliveryStatus) && !IN_FLIGHT.includes(e.deliveryStatus)); const retrying = rows.filter((e) => e.deliveryStatus === 'pending' || e.deliveryStatus === 'processing');
  const tone = !query.data ? 'neutral' : failed.length || (!rows.length && !request.recipients.length) ? 'danger' : retrying.length || !rows.length ? 'warning' : 'success';
  const Icon = tone === 'success' ? CircleCheck : tone === 'danger' ? MailWarning : Info;
  const title = !query.data ? 'Checking the email…'
    : !rows.length ? (request.recipients.length ? 'Request created. No email is recorded yet.' : 'Request created, but no email was sent')
      : failed.length ? `Request created, but the email failed for ${plural(failed.length, 'recipient')}`
        : retrying.length ? 'Request created. DocChase is still trying to send the email.'
          : `Request sent. The email was accepted for ${plural(rows.length, 'recipient')}.`;
  return (
    <section aria-live="polite" aria-label="Email result" className={cn('mb-4 rounded-lg border px-4 py-3', { success: 'border-success/30 bg-success/5', danger: 'border-destructive/30 bg-destructive/5', warning: 'border-warning/30 bg-warning/5', neutral: 'bg-card' }[tone])}>
      <div className="flex items-start gap-3">
        <Icon className={cn('mt-0.5 size-5 shrink-0', { success: 'text-success', danger: 'text-destructive', warning: 'text-warning', neutral: 'text-muted-foreground' }[tone])} aria-hidden />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="font-medium">{title}</p>
          {query.data && !rows.length && <p className="text-sm text-muted-foreground">{request.recipients.length ? 'It appears here once DocChase has tried to send it. Refresh in a moment.' : 'No contact of this client has portal access. Give a contact portal access, then use “Email new link” under Client access.'}</p>}
          {query.error && <p className="text-sm text-destructive">{query.error.message}</p>}
          {rows.length > 0 && <ul className="space-y-1.5 text-sm">{rows.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 break-all">{e.toName ? `${e.toName} <${e.toEmail}>` : e.toEmail}</span><EmailStatusBadge status={e.deliveryStatus} />
              {e.canRetry && can.retry && <Button size="xs" variant="outline" onClick={() => setRetry(e)}><RotateCcw />Send again</Button>}
              {e.error && <span className="w-full text-xs text-muted-foreground">{e.error}</span>}
              {BLOCKED.includes(e.deliveryStatus) && <span className="w-full text-xs text-muted-foreground">This address is blocked. Correct the contact&apos;s email address, then email a new link.</span>}
            </li>
          ))}</ul>}
          {rows.length > 0 && <p className="text-xs text-muted-foreground">“Sent” means the email provider accepted it. It becomes “Delivered” once the receiving server confirms. <Link href={`/emails?requestId=${request.id}`} className="font-medium text-link hover:underline">Email history</Link></p>}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Dismiss email result" onClick={onDismiss}><X /></Button>
      </div>
      <RetryEmailDialog email={retry} onClose={() => setRetry(null)} />
    </section>
  );
}
