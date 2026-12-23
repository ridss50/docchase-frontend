import type { EmailDeliveryStatus, EmailLog } from '@docchase/types';
import { Ban, CircleCheck, CircleDashed, CircleX, Clock, MailWarning, Send, ShieldAlert, type LucideIcon } from 'lucide-react';
import { Tag } from '@/components/common/status';
import { label } from '@/lib/format';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';
interface StatusInfo { label: string; tone: Tone; icon: LucideIcon; help: string }

/**
 * What each backend delivery status means to a person. "Sent" is the provider accepting the message,
 * which is not delivery: only "Delivered" means the receiving server confirmed it. Nothing here
 * claims an email was opened or read, because the backend does not record that.
 */
export const EMAIL_STATUS: Record<EmailDeliveryStatus, StatusInfo> = {
  pending: { label: 'Retrying', tone: 'warning', icon: Clock, help: 'An attempt failed for a temporary reason. DocChase tries again by itself, up to 5 times.' },
  processing: { label: 'Retrying', tone: 'warning', icon: Clock, help: 'Waiting for the next delivery attempt.' },
  accepted: { label: 'Sent', tone: 'info', icon: Send, help: 'The email provider accepted the message. Delivery to the inbox is not confirmed yet.' },
  delayed: { label: 'Delayed', tone: 'warning', icon: Clock, help: 'The receiving server delayed the message. It may still arrive.' },
  delivered: { label: 'Delivered', tone: 'success', icon: CircleCheck, help: 'The receiving mail server confirmed it accepted the message.' },
  failed: { label: 'Failed', tone: 'danger', icon: CircleX, help: 'Delivery was given up after a permanent error or 5 attempts.' },
  bounced: { label: 'Bounced', tone: 'danger', icon: MailWarning, help: 'The address rejected the message permanently and is now blocked. Check the email address.' },
  complained: { label: 'Marked as spam', tone: 'danger', icon: ShieldAlert, help: 'The recipient reported this email as spam, so the address is now blocked.' },
  suppressed: { label: 'Blocked address', tone: 'danger', icon: Ban, help: 'Not sent, because this address bounced or reported an earlier email as spam.' },
  cancelled: { label: 'Not sent', tone: 'neutral', icon: CircleDashed, help: 'Not sent on purpose, because email delivery was turned off when it was due.' },
};
/** Statuses that can still change, so a list showing them is worth refreshing. */
export const IN_FLIGHT: readonly EmailDeliveryStatus[] = ['pending', 'processing', 'accepted', 'delayed'];
/** Statuses that mean the address will not receive email from DocChase any more. */
export const BLOCKED: readonly EmailDeliveryStatus[] = ['bounced', 'complained', 'suppressed'];

export const statusInfo = (status: string): StatusInfo => EMAIL_STATUS[status as EmailDeliveryStatus] ?? { label: label(status), tone: 'neutral', icon: CircleDashed, help: '' };

export function EmailStatusBadge({ status, className }: { status: EmailLog['deliveryStatus'] | string; className?: string }) {
  const info = statusInfo(status); const Icon = info.icon;
  return <span title={info.help || undefined} className="inline-flex"><Tag tone={info.tone} className={className}><Icon className="size-3" aria-hidden />{info.label}</Tag></span>;
}
