import type { EmailDeliveryStatus, EmailLog, Page } from '@docchase/types';
import { api } from '@/lib/api';

/**
 * Types and calls for DocChase email, exactly as docs/frontend-email-api.md describes them.
 * Everything goes through the shared API client, so the session cookie, the CSRF header and the
 * same-origin proxy apply. The browser never talks to the email provider.
 */
export type { EmailDeliveryStatus, EmailLog };
export type EmailPage = Page<EmailLog>;

/** Query parameters of GET /email-logs. There is no date filter and no recipient-name search on the backend. */
export interface EmailFilters {
  page?: string | number; pageSize?: string | number;
  sort?: 'createdAt' | 'toEmail' | 'status' | 'deliveryStatus' | ''; order?: 'asc' | 'desc' | '';
  /** Recipient email or subject. */
  search?: string;
  /** Comma-separated delivery statuses. */
  deliveryStatus?: string;
  type?: string; clientId?: string; requestId?: string;
}

export interface RetryResponse { queued: true }
export interface ResendResponse { queued: true }
/** Required documents still missing when the reminder went out. */
export interface ManualReminderResponse { pending: number }

export interface ReminderHistoryItem {
  id: string; kind: 'auto' | 'manual'; audience: 'client' | 'accountant'; offsetDays: number | null; scheduledFor: string;
  status: 'scheduled' | 'queued' | 'sent' | 'skipped' | 'failed'; pendingCount: number | null; note: string | null; processedAt: string | null;
}

/** Organization-wide totals read from the backend's own counts (meta.total of filtered queries), never from one page of rows. */
export interface EmailCounts { total: number; delivered: number; inProgress: number; problems: number; notSent: number }
export const COUNT_GROUPS = {
  delivered: ['delivered'], inProgress: ['pending', 'processing', 'accepted', 'delayed'],
  problems: ['failed', 'bounced', 'complained', 'suppressed'], notSent: ['cancelled'],
} as const satisfies Record<Exclude<keyof EmailCounts, 'total'>, readonly EmailDeliveryStatus[]>;

export const emailsPath = '/email-logs';
export const retryEmail = (id: string): Promise<RetryResponse> => api.post<RetryResponse>(`/email-logs/${id}/retry`);
export const resendRequestLink = (requestId: string, recipientId: string): Promise<ResendResponse> => api.post<ResendResponse>(`/requests/${requestId}/links/email`, { recipientId });
export const sendReminder = (requestId: string): Promise<ManualReminderResponse> => api.post<ManualReminderResponse>(`/reminders/${requestId}/send`);

/** Drops empty values so the query key and the URL only carry filters that are set. */
export const cleanFilters = (f: EmailFilters): Record<string, string | number> => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Record<string, string | number>;
