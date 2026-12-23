import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import type { EmailLog, Me, OrganizationSettings, RecurrenceRun, Recurring } from '@docchase/types';
import { calls, me, mockApi, nav, page, setUrl, settle } from './harness';
import { TooltipProvider } from '@/components/ui/tooltip';

jest.mock('next/navigation', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  const h = jest.requireActual<typeof import('./harness')>('./harness');
  return {
    useRouter: () => ({ push: h.nav.push, back: jest.fn(), replace: (u: string) => queueMicrotask(() => h.setUrl(u.split('?')[1] ?? '')) }), usePathname: () => '/automation',
    useSearchParams: () => useSyncExternalStore((cb: () => void) => { h.nav.listeners.add(cb); return () => h.nav.listeners.delete(cb); }, () => h.nav.params),
  };
});
const toasts = { error: jest.fn(), success: jest.fn() };
jest.mock('sonner', () => ({ toast: Object.assign(jest.fn(), { error: (...a: unknown[]) => toasts.error(...a), success: (...a: unknown[]) => toasts.success(...a), loading: jest.fn(), dismiss: jest.fn() }), Toaster: () => null }));

import type { AutomationEvent, AutomationStatus } from '@/features/automation/automation-api';
import { AutomationHistory, eventStatus } from '@/features/automation/automation-history';
import { AutomationSettings, automationFormSchema, toPatch } from '@/features/automation/automation-settings';
import { AutomationStatusPanel, automationState } from '@/features/automation/automation-status';
import { RecurringPage } from '@/features/automation/recurring-page';
import { scheduleSummary } from '@/features/automation/schedule-summary';
import { pickOwn } from '@/features/settings/organization-forms';
import { dateTime, setDateFormat } from '@/lib/format';
import { formatInZone, quietHoursLabel, timezoneName, timezoneOptions } from '@/lib/timezone';

const status = (p: { server?: Partial<AutomationStatus['server']>; organization?: Partial<AutomationStatus['organization']>; attention?: Partial<AutomationStatus['attention']> } = {}): AutomationStatus => {
  const server = { enabled: true, schedulerConfigured: true, lastRun: { startedAt: new Date(Date.now() - 20 * 60_000).toISOString(), finishedAt: null, status: 'succeeded' as const }, ...p.server };
  const organization = { enabled: true, timezone: 'Asia/Calcutta', reminderHour: 9, quietHoursStart: 20, quietHoursEnd: 7, excludeWeekends: true, maxReminders: 6, overdueRepeatDays: 7, ...p.organization };
  return { server, organization, active: server.enabled && organization.enabled, upcoming: { nextReminderAt: '2027-01-05T03:30:00.000Z', nextRecurringRunOn: '2027-02-01' }, attention: { dueReminders: 0, failedReminders: 0, failedRecurringRuns: 0, missedRecurringRuns: 0, ...p.attention } };
};
const settings = (p: Partial<OrganizationSettings> = {}): OrganizationSettings => ({ ...me.settings!, timezone: 'Asia/Kolkata', automationEnabled: false, quietHoursStart: 20, quietHoursEnd: 7, overdueRepeatDays: 7, reminderHour: 9, maxReminders: 6, excludeWeekends: true, ...p });
const event = (id: string, p: Partial<AutomationEvent> = {}): AutomationEvent => ({
  id, type: 'reminder', status: 'succeeded', rawStatus: 'sent', reason: null, trigger: 'auto', clientId: 'c1', clientName: 'Patel Traders', requestId: 'r1', requestTitle: 'December books',
  recurringRequestId: null, scheduleName: null, audience: 'client', offsetDays: -3, periodKey: null, scheduledFor: '2027-01-04T03:30:00.000Z', executedAt: '2027-01-04T03:31:12.000Z', attempts: 1, nextRetryAt: null, emailLogIds: [], ...p,
});
const missedRun = event('run1', { type: 'recurring', status: 'missed', rawStatus: 'missed', reason: 'Not generated: a later period was already due when automation ran', trigger: 'schedule', requestId: null, requestTitle: null, recurringRequestId: 'sch1', scheduleName: 'Monthly bookkeeping', audience: null, offsetDays: null, periodKey: '2026-11-01_2026-11-30' });
const without = (...drop: string[]): Me => ({ ...me, permissions: me.permissions.filter((x) => !drop.includes(x)) });
const posts = (path: string) => calls.filter((c) => c.method === 'POST' && c.path === path);
const patches = () => calls.filter((c) => c.method === 'PATCH' && c.path === '/settings');

let client: QueryClient;
const view = (ui: ReactNode, who: Me = me) => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); client.setQueryData(['me'], who);
  return render(<QueryClientProvider client={client}><TooltipProvider>{ui}</TooltipProvider></QueryClientProvider>);
};
beforeEach(() => { nav.push.mockClear(); act(() => setUrl('')); toasts.error.mockClear(); toasts.success.mockClear(); setDateFormat('dd MMM yyyy', 'UTC'); });

describe('automation state', () => {
  it('keeps the firm switch and the server apart', () => {
    expect(automationState(status())).toBe('active');
    expect(automationState(status({ organization: { enabled: false } }))).toBe('org_off');
    expect(automationState(status({ server: { enabled: false } }))).toBe('server_off');
    expect(automationState(status({ server: { schedulerConfigured: false } }))).toBe('no_scheduler');
    // The firm switch being on never makes automation look active by itself.
    expect(automationState(status({ server: { enabled: false }, organization: { enabled: true } }))).not.toBe('active');
  });
  it('flags a scheduler that has not run in two hours, or never', () => {
    expect(automationState(status({ server: { lastRun: { startedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(), finishedAt: null, status: 'succeeded' } } }))).toBe('stale');
    expect(automationState(status({ server: { lastRun: null } }))).toBe('stale');
  });
  it('shows both indicators and links attention counts to the filtered history', async () => {
    mockApi((u) => (u.pathname === '/automation/status' ? { body: status({ server: { enabled: false }, attention: { failedReminders: 2, missedRecurringRuns: 1 } }) } : undefined));
    view(<AutomationStatusPanel />);
    expect(await screen.findByText('Turned on')).toBeInTheDocument(); expect(screen.getByText('Not running')).toBeInTheDocument();
    expect(screen.getAllByText('Not running on the server')[0]).toBeInTheDocument(); expect(screen.queryByText('Active')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '2 reminders failed in the last 30 days' })).toHaveAttribute('href', '/automation?type=reminder&status=failed');
    expect(screen.getByRole('link', { name: '1 recurring request was missed in the last 30 days' })).toHaveAttribute('href', '/automation?type=recurring&status=missed');
    expect(screen.getByText(/India Standard Time \(Asia\/Calcutta\)/)).toBeInTheDocument();
  });
});

describe('organization automation settings', () => {
  const api = (s: OrganizationSettings, st: AutomationStatus = status({ organization: { enabled: s.automationEnabled } }), patch?: () => { status?: number; body?: unknown } | Promise<never>) => mockApi((u, init) => {
    if (u.pathname === '/settings' && init.method === 'PATCH') return patch ? patch() : { body: { ...s, ...JSON.parse(String(init.body)) } };
    if (u.pathname === '/settings') return { body: s };
    if (u.pathname === '/automation/status') return { body: st };
    return undefined;
  });
  it('loads the saved values and changes nothing on load', async () => {
    api(settings()); view(<AutomationSettings />);
    const toggle = await screen.findByRole('switch', { name: 'Send scheduled emails automatically' });
    expect(toggle).not.toBeChecked(); expect(screen.getByLabelText('Quiet from')).toHaveValue('20'); expect(screen.getByLabelText('Quiet until')).toHaveValue('7');
    expect(screen.getByText('20:00 to 07:00 (overnight)')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Save automation settings' })).toBeDisabled();
    await new Promise((r) => setTimeout(r, 50)); expect(patches()).toHaveLength(0);
  });
  it('asks before turning automation on, explains catch-up, and saves once', async () => {
    let answer: () => void = () => undefined; const s = settings();
    api(s, status({ organization: { enabled: false }, server: { enabled: false } }), () => new Promise<never>((resolve) => { answer = () => resolve({ body: { ...s, automationEnabled: true } } as never); }) as never);
    view(<AutomationSettings />);
    await userEvent.click(await screen.findByRole('switch', { name: 'Send scheduled emails automatically' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/more than 36 hours late/)).toBeInTheDocument(); expect(within(dialog).getByText(/not running on the DocChase server/)).toBeInTheDocument();
    expect(patches()).toHaveLength(0);
    const go = within(dialog).getByRole('button', { name: 'Turn on automation' }); await userEvent.click(go); await userEvent.click(go).catch(() => undefined);
    act(() => answer()); await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('Automation turned on for your firm'));
    expect(patches()).toHaveLength(1); expect(patches()[0]!.body).toEqual({ automationEnabled: true });
  });
  it('explains what stops when turning off, and cancelling changes nothing', async () => {
    api(settings({ automationEnabled: true })); view(<AutomationSettings />);
    await userEvent.click(await screen.findByRole('switch', { name: 'Send scheduled emails automatically' }));
    const dialog = await screen.findByRole('alertdialog'); expect(within(dialog).getByText(/Manual reminders, sending requests yourself/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()); expect(patches()).toHaveLength(0);
  });
  it('refuses equal quiet hours before saving', async () => {
    api(settings()); view(<AutomationSettings />);
    await userEvent.selectOptions(await screen.findByLabelText('Quiet until'), '20');
    await userEvent.click(screen.getByRole('button', { name: 'Save automation settings' }));
    expect(await screen.findByText('Quiet hours must start and end at different hours')).toBeInTheDocument(); expect(patches()).toHaveLength(0);
  });
  it('sends only the automation fields, clearing both quiet hours together', async () => {
    api(settings()); view(<AutomationSettings />);
    await userEvent.click(await screen.findByRole('switch', { name: 'Quiet hours' }));
    const repeat = screen.getByLabelText(/Repeat overdue reminders every/); await userEvent.clear(repeat);
    await userEvent.click(screen.getByRole('button', { name: 'Save automation settings' }));
    await waitFor(() => expect(patches()).toHaveLength(1));
    expect(patches()[0]!.body).toEqual({ reminderHour: 9, maxReminders: 6, excludeWeekends: true, quietHoursStart: null, quietHoursEnd: null, overdueRepeatDays: null });
  });
  it('shows a backend validation message next to the field', async () => {
    api(settings(), undefined, () => ({ status: 400, body: { error: { code: 'BAD_REQUEST', message: 'Validation failed', details: [{ path: 'maxReminders', message: 'Too many reminders for your plan' }] } } }));
    view(<AutomationSettings />);
    const max = await screen.findByLabelText('Most automatic reminders per request'); await userEvent.clear(max); await userEvent.type(max, '12');
    await userEvent.click(screen.getByRole('button', { name: 'Save automation settings' }));
    expect(await screen.findByText('Too many reminders for your plan')).toBeInTheDocument();
  });
  it('is read-only without the settings permission', async () => {
    api(settings()); view(<AutomationSettings />, without('settings.manage'));
    expect(await screen.findByRole('switch', { name: 'Send scheduled emails automatically' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save automation settings' })).not.toBeInTheDocument();
  });
  it('validates ranges like the backend', () => {
    const base = { reminderHour: 9, maxReminders: 6, excludeWeekends: false, quiet: true, quietHoursStart: 22, quietHoursEnd: 6, overdueRepeatDays: 7 };
    expect(automationFormSchema.safeParse(base).success).toBe(true);
    expect(automationFormSchema.safeParse({ ...base, overdueRepeatDays: 31 }).success).toBe(false);
    expect(automationFormSchema.safeParse({ ...base, maxReminders: 51 }).success).toBe(false);
    expect(toPatch(automationFormSchema.parse({ ...base, quiet: false }))).toMatchObject({ quietHoursStart: null, quietHoursEnd: null });
    expect(quietHoursLabel(22, 6)).toBe('22:00 to 06:00 (overnight)'); expect(quietHoursLabel(13, 14)).toBe('13:00 to 14:00');
  });
  it('the general settings form never sends automation fields', () => {
    const sent = pickOwn({ ...settings({ automationEnabled: true }), timezone: 'Asia/Calcutta' } as never);
    expect(sent).not.toHaveProperty('automationEnabled'); expect(sent).not.toHaveProperty('quietHoursStart'); expect(sent).toHaveProperty('timezone', 'Asia/Calcutta');
  });
});

describe('automation history', () => {
  const rows = [event('e1', { emailLogIds: ['m1'] }), event('e2', { status: 'skipped', rawStatus: 'skipped', reason: 'Nothing is missing', executedAt: null }), missedRun, event('e4', { type: 'recurring', status: 'succeeded', rawStatus: 'succeeded', trigger: 'schedule', recurringRequestId: 'sch1', scheduleName: 'Monthly bookkeeping', audience: null, offsetDays: null, periodKey: '2026-12-01_2026-12-31' })];
  const api = (list: AutomationEvent[] = rows, more: (u: URL, init: RequestInit) => { status?: number; body?: unknown } | undefined = () => undefined) => mockApi((u, init) => (u.pathname === '/automation/history' ? { body: page(list, list.length, Number(u.searchParams.get('page') ?? 1)) } : more(u, init)));
  const historyCalls = () => calls.filter((c) => c.path === '/automation/history');

  it('labels each row without calling a sent reminder delivered', async () => {
    api(); view(<AutomationHistory />);
    expect(await screen.findByText('Reminder sent')).toBeInTheDocument(); expect(screen.getByText('Request created')).toBeInTheDocument();
    expect(screen.getByText('Missed')).toBeInTheDocument(); expect(screen.getByText('Skipped')).toBeInTheDocument(); expect(screen.getByText('Nothing is missing')).toBeInTheDocument();
    expect(screen.queryByText('Delivered')).not.toBeInTheDocument();
    expect(eventStatus({ type: 'reminder', status: 'skipped', rawStatus: 'skipped', reason: 'Missed: automation was not running when it was due', audience: 'client' }).label).toBe('Missed');
    expect(eventStatus({ type: 'reminder', status: 'processing', rawStatus: 'queued', reason: null, audience: 'client' }).label).toBe('Email queued');
  });
  it('filters on the server, including the date range, and pages', async () => {
    mockApi((u) => (u.pathname === '/automation/history' ? { body: page(rows, 60, Number(u.searchParams.get('page') ?? 1)) } : undefined)); view(<AutomationHistory />);
    await screen.findByText('Reminder sent');
    await userEvent.selectOptions(screen.getByLabelText('Filter by type'), 'recurring'); await waitFor(() => expect(historyCalls().at(-1)!.query.type).toBe('recurring'));
    await userEvent.click(screen.getByRole('button', { name: 'Problems only' })); await waitFor(() => expect(historyCalls().at(-1)!.query.status).toBe('failed,missed'));
    act(() => setUrl(`${nav.params.toString()}&from=2026-12-01&to=2026-12-31`)); await waitFor(() => expect(historyCalls().at(-1)!.query).toMatchObject({ from: '2026-12-01', to: '2026-12-31', type: 'recurring' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next page' })); await waitFor(() => expect(historyCalls().at(-1)!.query.page).toBe('2'));
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters (4)' })); await waitFor(() => expect(historyCalls().at(-1)!.query).toEqual({}));
  });
  it('warns when the date range is reversed', async () => {
    api([]); act(() => setUrl('from=2027-02-01&to=2027-01-01')); view(<AutomationHistory />);
    expect(await screen.findByText('The start date is after the end date, so nothing can match.')).toBeInTheDocument();
    expect(await screen.findByText('Nothing matches these filters')).toBeInTheDocument(); await settle(client);
    expect(historyCalls().at(-1)!.query).toMatchObject({ from: '2027-02-01', to: '2027-01-01' });
  });
  it('shows empty, no-match and error states', async () => {
    api([]); const v = view(<AutomationHistory />); expect(await screen.findByText('No automation yet')).toBeInTheDocument(); v.unmount();
    api([]); act(() => setUrl('status=failed')); view(<AutomationHistory />); expect(await screen.findByText('Nothing matches these filters')).toBeInTheDocument();
  });
  it('explains an expired session', async () => {
    mockApi((u) => (u.pathname === '/automation/history' ? { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'Your session has ended. Sign in again.' } } } : undefined));
    view(<AutomationHistory />); expect(await screen.findByText('Your session has ended. Sign in again.')).toBeInTheDocument();
  });
  it('creates a missed recurring request only after confirmation, once', async () => {
    api(rows, (u) => (u.pathname === '/recurring-requests/sch1/runs/run1/retry' ? { body: { outcome: 'created' } } : undefined)); view(<AutomationHistory />);
    const button = await screen.findByRole('button', { name: /Create the Monthly bookkeeping, .* request for Patel Traders now/ });
    expect(screen.getAllByRole('button', { name: /Create the/ })).toHaveLength(1); // only the missed run, never reminders or created runs
    await userEvent.click(button); expect(posts('/recurring-requests/sch1/runs/run1/retry')).toHaveLength(0);
    await userEvent.dblClick(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Create request now' }));
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('Request created and sent')); expect(posts('/recurring-requests/sch1/runs/run1/retry')).toHaveLength(1);
  });
  it('offers no retry without the automation permission', async () => {
    api(); view(<AutomationHistory />, without('automation.manage'));
    await screen.findByText('Missed'); expect(screen.queryByRole('button', { name: /Create the/ })).not.toBeInTheDocument();
  });
  it('shows the delivery of the reminder email and offers its retry', async () => {
    const mail: Partial<EmailLog> = { id: 'm1', toEmail: 'owner@patel.example', deliveryStatus: 'failed', status: 'failed', attemptCount: 5, error: 'Mailbox unavailable', canRetry: true, acceptedAt: null, deliveredAt: null };
    api(rows, (u) => (u.pathname === '/email-logs' ? { body: page([mail, { ...mail, id: 'other', toEmail: 'not-this@x.example' }]) } : undefined)); view(<AutomationHistory />);
    await userEvent.click(await screen.findByRole('row', { name: /Reminder 3 days before, Patel Traders, Reminder sent/ }));
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByText('owner@patel.example')).toBeInTheDocument(); expect(within(sheet).queryByText('not-this@x.example')).not.toBeInTheDocument();
    expect(within(sheet).getByText('Mailbox unavailable')).toBeInTheDocument(); expect(within(sheet).getByRole('button', { name: 'Send again' })).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/email-logs')!.query).toMatchObject({ requestId: 'r1' });
  });
  it('drops the previous organization after switching', async () => {
    api([event('old', { clientName: 'Old Firm Client' })]); view(<AutomationHistory />); expect(await screen.findByText(/Old Firm Client/)).toBeInTheDocument();
    api([event('new', { clientName: 'New Firm Client' })]);
    act(() => { client.clear(); client.setQueryData(['me'], { ...me, organization: { ...me.organization!, id: 'o2' } }); }); act(() => setUrl('page=1'));
    expect(await screen.findByText(/New Firm Client/)).toBeInTheDocument(); expect(screen.queryByText(/Old Firm Client/)).not.toBeInTheDocument();
  });
});

describe('recurring schedules', () => {
  const schedule: Recurring = { id: 'sch1', name: 'Monthly bookkeeping', templateId: '11111111-1111-4111-8111-111111111111', templateName: 'Bookkeeping', assignedUserId: null, assignedUserName: null, frequency: 'monthly', generationDay: 31, periodRule: 'previous', dueRule: 'day_of_month', dueValue: 7, startDate: '2027-01-01', endDate: null, timezone: 'Asia/Kolkata', reminderOffsets: [-3, 0], status: 'active', nextRunOn: '2027-01-31', clients: [{ id: '22222222-2222-4222-8222-222222222222', name: 'Patel Traders' }], failedRuns: 0, createdAt: '2026-12-01T00:00:00.000Z' } as Recurring;
  const runs: RecurrenceRun[] = [{ id: 'run1', clientId: 'c1', clientName: 'Patel Traders', periodKey: '2026-11-01_2026-11-30', scheduledFor: '2026-12-01', status: 'missed', trigger: 'schedule', requestId: null, error: 'Not generated: a later period was already due', attempts: 1, createdAt: '2027-01-01T00:00:00.000Z' }];
  const occurrences = [{ runOn: '2027-12-31', periodStart: '2027-11-01', periodEnd: '2027-11-30', dueDate: '2028-01-07', periodKey: 'x', title: 'November 2027' }, { runOn: '2028-02-29', periodStart: '2028-01-01', periodEnd: '2028-01-31', dueDate: '2028-03-07', periodKey: 'y', title: 'January 2028' }];
  const api = (more: (u: URL, init: RequestInit) => { status?: number; body?: unknown } | undefined = () => undefined) => mockApi((u, init) => {
    if (u.pathname === '/recurring-requests' && (init.method ?? 'GET') === 'GET') return { body: page([schedule]) };
    if (u.pathname === '/recurring-requests/sch1') return { body: schedule };
    if (u.pathname === '/recurring-requests/sch1/preview') return { body: occurrences };
    if (u.pathname === '/recurring-requests/sch1/runs') return { body: runs };
    if (u.pathname === '/automation/status') return { body: status() };
    return more(u, init);
  });
  it('asks before running the next request now, and runs it once', async () => {
    api((u) => (u.pathname === '/recurring-requests/sch1/run' ? { body: { created: 1, failed: 0 } } : undefined)); view(<RecurringPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for Monthly bookkeeping' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Run the next one now' }));
    const dialog = await screen.findByRole('alertdialog'); expect(within(dialog).getByText(/emails it to their contacts/)).toBeInTheDocument(); expect(posts('/recurring-requests/sch1/run')).toHaveLength(0);
    await userEvent.dblClick(within(dialog).getByRole('button', { name: 'Create and send now' }));
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('1 request created')); expect(posts('/recurring-requests/sch1/run')).toHaveLength(1);
  });
  it('pauses without a dialog, since nothing is sent', async () => {
    api((u) => (u.pathname === '/recurring-requests/sch1/pause' ? { status: 204 } : undefined)); view(<RecurringPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for Monthly bookkeeping' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Pause' }));
    await waitFor(() => expect(posts('/recurring-requests/sch1/pause')).toHaveLength(1)); expect(toasts.success).toHaveBeenCalledWith('Schedule paused');
  });
  it('shows previews from the backend without shifting dates, and creates a missed run after confirmation', async () => {
    api((u) => (u.pathname === '/recurring-requests/sch1/runs/run1/retry' ? { body: { outcome: 'exists' } } : undefined)); act(() => setUrl('open=sch1')); view(<RecurringPage />);
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByText('31 Dec 2027')).toBeInTheDocument(); expect(within(sheet).getByText('29 Feb 2028')).toBeInTheDocument(); expect(within(sheet).getByText('Due 7 Jan 2028')).toBeInTheDocument();
    expect(within(sheet).getByText('India Standard Time (Asia/Kolkata)')).toBeInTheDocument();
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Create now' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Create request now' }));
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('A request for this period already exists')); expect(posts('/recurring-requests/sch1/runs/run1/retry')).toHaveLength(1);
  });
  it('edits a schedule with the saved timezone kept, and sends the change', async () => {
    api((u, init) => (u.pathname === '/recurring-requests/sch1' && init.method === 'PUT' ? { body: { id: 'sch1' } } : u.pathname === '/request-templates' ? { body: page([{ id: '11111111-1111-4111-8111-111111111111', name: 'Bookkeeping', itemCount: 3 }]) } : undefined)); view(<RecurringPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for Monthly bookkeeping' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit schedule' }));
    expect(await screen.findByLabelText('Timezone')).toHaveValue('Asia/Kolkata');
    expect(screen.getByText(/on the 31st \(the last day in shorter months\) for the previous month's documents/)).toBeInTheDocument();
    const name = screen.getByLabelText('Name'); await userEvent.clear(name); await userEvent.type(name, 'Monthly books');
    await userEvent.click(screen.getByRole('button', { name: 'Save schedule' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({ name: 'Monthly books', timezone: 'Asia/Kolkata', generationDay: 31, clientIds: ['22222222-2222-4222-8222-222222222222'] }));
  });
});

describe('timezones and schedule text', () => {
  it('treats Asia/Calcutta and Asia/Kolkata as the same zone', () => {
    for (const tz of ['Asia/Calcutta', 'Asia/Kolkata']) { expect(timezoneOptions(tz)).toEqual(expect.arrayContaining(['Asia/Calcutta', 'Asia/Kolkata'])); expect(timezoneName(tz)).toBe('India Standard Time'); }
    expect(formatInZone('2027-01-04T03:30:00.000Z', 'Asia/Calcutta')).toBe(formatInZone('2027-01-04T03:30:00.000Z', 'Asia/Kolkata'));
    expect(formatInZone('2027-01-04T03:30:00.000Z', 'Asia/Kolkata')).toBe('4 Jan 2027, 09:00');
  });
  it('shows times in the firm timezone, not the browser one, across a year end', () => {
    setDateFormat('dd MMM yyyy', 'Asia/Calcutta'); expect(dateTime('2026-12-31T20:00:00.000Z')).toBe('1 Jan 2027, 01:30');
    setDateFormat('dd MMM yyyy', 'Asia/Kolkata'); expect(dateTime('2026-12-31T20:00:00.000Z')).toBe('1 Jan 2027, 01:30');
    setDateFormat('dd MMM yyyy', 'UTC'); expect(dateTime('2026-12-31T20:00:00.000Z')).toBe('31 Dec 2026, 20:00');
  });
  it('follows daylight saving without fixed offsets', () => {
    expect(formatInZone('2027-01-15T12:00:00.000Z', 'Europe/London')).toBe('15 Jan 2027, 12:00');
    expect(formatInZone('2027-07-15T12:00:00.000Z', 'Europe/London')).toBe('15 Jul 2027, 13:00');
  });
  it('describes a schedule in plain words and catches invalid days', () => {
    const text = scheduleSummary({ frequency: 'monthly', generationDay: 1, periodRule: 'previous', dueRule: 'day_of_month', dueValue: 7, startDate: '2027-01-01', timezone: 'Asia/Kolkata' }, 9);
    expect(text).toContain("every month, on the 1st for the previous month's documents"); expect(text).toContain('due on the 7th'); expect(text).toContain('09:00 India Standard Time (Asia/Kolkata)');
    expect(scheduleSummary({ frequency: 'monthly', generationDay: 31, dueRule: 'day_of_month', dueValue: 30 }, 9)).toContain('the last day in shorter months');
    expect(scheduleSummary({ frequency: 'weekly', generationDay: 8 }, 9)).toBe('Choose the weekday to send on.');
    expect(scheduleSummary({ frequency: 'monthly', generationDay: 5, dueRule: 'day_of_month', dueValue: 40 }, 9)).toContain('Choose a due day from 1 to 31.');
    expect(scheduleSummary({ frequency: 'weekly', generationDay: 1, periodRule: 'previous', dueRule: 'days_after', dueValue: 3 }, 9)).toContain('every Monday for the previous week');
  });
});
