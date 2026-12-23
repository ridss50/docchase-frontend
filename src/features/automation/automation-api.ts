import type { OrganizationSettings } from '@docchase/types';
import { api } from '@/lib/api';

/**
 * Types and calls for automation, as docs/frontend-automation-api.md describes them.
 * The scheduler endpoint (/internal/automation/run) is deliberately absent: it needs a server
 * secret and must never be called from a browser.
 */

export type SchedulerRunStatus = 'running' | 'succeeded' | 'partial' | 'failed';
export interface AutomationStatus {
  server: { enabled: boolean; schedulerConfigured: boolean; lastRun: { startedAt: string; finishedAt: string | null; status: SchedulerRunStatus } | null };
  organization: { enabled: boolean; timezone: string; reminderHour: number; quietHoursStart: number | null; quietHoursEnd: number | null; excludeWeekends: boolean; maxReminders: number; overdueRepeatDays: number | null };
  /** server.enabled && organization.enabled */
  active: boolean;
  upcoming: { nextReminderAt: string | null; nextRecurringRunOn: string | null };
  attention: { dueReminders: number; failedReminders: number; failedRecurringRuns: number; missedRecurringRuns: number };
}

export interface AutomationPreview {
  runId: null; status: 'dry_run'; trigger: 'scheduler'; startedAt: string; finishedAt: string; durationMs: number; timeLimitReached: boolean;
  recurring: {
    due: number; created: number; failed: number; missed: number; deferred: number; errors: number; notReached: number;
    items: { scheduleId: string; scheduleName: string | null; organizationId: string; action: 'generate' | 'missed' | 'defer' | 'none'; generated: string[]; missed: string[]; clients: number; created: number; failed: number; reason?: string }[];
  };
  reminders: {
    due: number; queued: number; escalated: number; skipped: number; deferred: number; failed: number; notReached: number; reasons: Record<string, number>;
    items: { reminderId: string; organizationId: string; requestId: string; requestTitle: string | null; clientName: string | null; audience: 'client' | 'accountant'; scheduledFor: string; action: 'send' | 'escalate' | 'skip' | 'defer'; reason?: string; emailType?: 'upcoming_deadline' | 'overdue_reminder'; recipients?: number }[];
  };
  emails: { waiting: number }; webhookEventsApplied: number; housekeeping: null; failedSteps: string[];
}

export type AutomationEventStatus = 'pending' | 'processing' | 'succeeded' | 'failed' | 'skipped' | 'missed' | 'cancelled';
export const AUTOMATION_EVENT_STATUSES: readonly AutomationEventStatus[] = ['pending', 'processing', 'succeeded', 'failed', 'skipped', 'missed', 'cancelled'];
export interface AutomationEvent {
  id: string; type: 'reminder' | 'recurring'; status: AutomationEventStatus;
  /** reminder: scheduled | queued | sent | skipped | failed; recurring: running | succeeded | failed | skipped | missed */
  rawStatus: string; reason: string | null;
  /** reminder: auto | manual; recurring: schedule | manual | retry */
  trigger: string;
  clientId: string; clientName: string; requestId: string | null; requestTitle: string | null;
  recurringRequestId: string | null; scheduleName: string | null; audience: 'client' | 'accountant' | null; offsetDays: number | null; periodKey: string | null;
  scheduledFor: string; executedAt: string | null; attempts: number; nextRetryAt: string | null; emailLogIds: string[];
}
/** Query of GET /automation/history. There is no text search on this endpoint. */
export interface AutomationHistoryFilters {
  page?: string; pageSize?: string; sort?: 'executedAt' | 'scheduledFor' | 'status' | ''; order?: 'asc' | 'desc' | '';
  type?: 'reminder' | 'recurring' | ''; status?: string; clientId?: string; requestId?: string; recurringRequestId?: string;
  /** YYYY-MM-DD, on scheduledFor, inclusive. */
  from?: string; to?: string;
}

export type AutomationSettings = Pick<OrganizationSettings, 'automationEnabled' | 'reminderHour' | 'excludeWeekends' | 'maxReminders' | 'quietHoursStart' | 'quietHoursEnd' | 'overdueRepeatDays'>;
export interface RunRetryResponse { outcome: 'created' | 'failed' | 'exists' }
export interface RunNowResponse { created: number; failed: number }

export const statusPath = '/automation/status';
export const historyPath = '/automation/history';
export const updateSettings = (patch: Partial<OrganizationSettings>): Promise<OrganizationSettings> => api.patch<OrganizationSettings>('/settings', patch);
export const previewRun = (): Promise<AutomationPreview> => api.get<AutomationPreview>('/automation/preview');
export const retryRecurringRun = (scheduleId: string, runId: string): Promise<RunRetryResponse> => api.post<RunRetryResponse>(`/recurring-requests/${scheduleId}/runs/${runId}/retry`);
