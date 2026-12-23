import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import type { EmailLog, Me, RequestDetail } from '@docchase/types';
import { calls, me, mockApi, nav, page, setUrl, settle } from './harness';
import { TooltipProvider } from '@/components/ui/tooltip';

jest.mock('next/navigation', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  const h = jest.requireActual<typeof import('./harness')>('./harness');
  return {
    useRouter: () => ({ push: h.nav.push, back: jest.fn(), replace: (u: string) => queueMicrotask(() => h.setUrl(u.split('?')[1] ?? '')) }), usePathname: () => '/emails',
    useSearchParams: () => useSyncExternalStore((cb: () => void) => { h.nav.listeners.add(cb); return () => h.nav.listeners.delete(cb); }, () => h.nav.params),
  };
});
const toasts = { error: jest.fn(), success: jest.fn() };
jest.mock('sonner', () => ({ toast: Object.assign(jest.fn(), { error: (...a: unknown[]) => toasts.error(...a), success: (...a: unknown[]) => toasts.success(...a), loading: jest.fn(), dismiss: jest.fn() }), Toaster: () => null }));

import { ReminderDialog, ResendLinkDialog } from '@/features/emails/email-actions';
import { deliveryTimeline, EmailHistory } from '@/features/emails/email-history';
import { EmailOutcome } from '@/features/emails/email-outcome';
import { EMAIL_STATUS, statusInfo } from '@/features/emails/email-status';
import { EmailsPage } from '@/features/emails/emails-page';

const at = (h: number) => `2026-12-01T${String(h).padStart(2, '0')}:00:00.000Z`;
const email = (id: string, p: Partial<EmailLog> = {}): EmailLog => ({
  id, type: 'document_request', toEmail: `${id}@client.example`, toName: `Person ${id}`, subject: `Subject ${id}`, body: 'Hello\n\n[secure link]', status: 'sent', deliveryStatus: 'accepted', provider: 'resend',
  attemptCount: 1, lastAttemptAt: at(9), acceptedAt: at(9), deliveredAt: null, failedAt: null, error: null, clientName: 'Acme Ltd', requestId: 'r1', requestTitle: 'November books', createdAt: at(9), canRetry: false, ...p,
});
const ROWS = [
  email('a', { deliveryStatus: 'delivered', deliveredAt: at(10) }),
  email('b'),
  email('c', { deliveryStatus: 'bounced', status: 'failed', failedAt: at(11), error: 'Permanent: 550 5.1.1 user unknown' }),
  email('d', { deliveryStatus: 'failed', status: 'failed', failedAt: at(12), attemptCount: 5, lastAttemptAt: at(12), error: 'Mailbox unavailable', canRetry: true, acceptedAt: null, body: '' }),
];
const COUNTS: Record<string, number> = { '': 120, delivered: 90, 'pending,processing,accepted,delayed': 20, 'failed,bounced,complained,suppressed': 8, cancelled: 2 };
/** GET /email-logs answers counts for pageSize=1 queries and rows otherwise; everything else falls through to the handler. */
const emailApi = (rows: EmailLog[] = ROWS, other: (u: URL, init: RequestInit) => { status?: number; body?: unknown } | undefined = () => undefined) => mockApi((u, init) => {
  if (u.pathname === '/email-logs' && (init.method ?? 'GET') === 'GET') {
    if (u.searchParams.get('pageSize') === '1') return { body: page([], COUNTS[u.searchParams.get('deliveryStatus') ?? ''] ?? 0) };
    return { body: page(rows, rows.length, Number(u.searchParams.get('page') ?? 1)) };
  }
  return other(u, init);
});
const listCalls = () => calls.filter((c) => c.path === '/email-logs' && c.query.pageSize !== '1');
const posts = (path: string) => calls.filter((c) => c.method === 'POST' && c.path === path);

let client: QueryClient;
const view = (ui: ReactNode, who: Me = me) => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); client.setQueryData(['me'], who);
  return render(<QueryClientProvider client={client}><TooltipProvider>{ui}</TooltipProvider></QueryClientProvider>);
};
beforeEach(() => { nav.push.mockClear(); act(() => setUrl('')); toasts.error.mockClear(); toasts.success.mockClear(); });

describe('delivery statuses', () => {
  it('labels every backend status and never calls an accepted email delivered', () => {
    for (const s of Object.keys(EMAIL_STATUS)) expect(statusInfo(s).label).toBeTruthy();
    expect(statusInfo('accepted').label).toBe('Sent'); expect(statusInfo('delivered').label).toBe('Delivered'); expect(statusInfo('complained').label).toBe('Marked as spam');
    expect(statusInfo('some_new_status').label).toBe('Some new status');
    expect(Object.values(EMAIL_STATUS).some((s) => /read|opened/i.test(s.label))).toBe(false);
  });
  it('builds the timeline only from recorded timestamps', () => {
    expect(deliveryTimeline(ROWS[1]!).map((e) => e.text)).toEqual(['First delivery attempt', 'Accepted by the email provider']);
    expect(deliveryTimeline(ROWS[0]!).map((e) => e.text)).toContain('Delivered to the receiving mail server');
    expect(deliveryTimeline(ROWS[3]!).map((e) => e.text)).toEqual(['First delivery attempt', 'Latest attempt (5 in total)', 'Delivery failed']);
  });
});

describe('email history page', () => {
  it('shows totals from the backend counts and the rows with their delivery status', async () => {
    emailApi(); view(<EmailsPage />);
    const totals = await screen.findByRole('region', { name: 'Email totals' });
    await waitFor(() => expect(within(totals).getByText('120')).toBeInTheDocument());
    expect(within(totals).getByText('90')).toBeInTheDocument(); expect(within(totals).getByText('20')).toBeInTheDocument(); expect(within(totals).getByText('8')).toBeInTheDocument(); expect(within(totals).getByText('75%')).toBeInTheDocument();
    // Each total comes from its own filtered count, never from the rows of one page.
    expect(calls.filter((c) => c.path === '/email-logs' && c.query.pageSize === '1').map((c) => c.query.deliveryStatus ?? '').sort()).toEqual(Object.keys(COUNTS).sort());
    const table = await screen.findByRole('table');
    const badge = (who: string) => within(screen.getByRole('row', { name: new RegExp(`to ${who}@`) })).getAllByText(/^(Delivered|Sent|Bounced|Failed)$/)[0]!.textContent;
    expect(badge('a')).toBe('Delivered'); expect(badge('b')).toBe('Sent'); expect(badge('c')).toBe('Bounced'); expect(badge('d')).toBe('Failed'); expect(table).toBeInTheDocument();
  });
  it('filters on the server and clears the filters', async () => {
    emailApi(); view(<EmailsPage />); await screen.findByRole('table');
    await userEvent.selectOptions(screen.getByLabelText('Filter by email type'), 'overdue_reminder');
    await waitFor(() => expect(listCalls().at(-1)!.query.type).toBe('overdue_reminder'));
    await userEvent.click(screen.getByRole('button', { name: 'Problems only' }));
    await waitFor(() => expect(listCalls().at(-1)!.query.deliveryStatus).toBe('failed,bounced,complained,suppressed'));
    await userEvent.type(screen.getByLabelText('Search email address or subject'), 'maya');
    await waitFor(() => expect(listCalls().at(-1)!.query.search).toBe('maya'));
    expect(listCalls().filter((c) => c.query.search === 'm')).toHaveLength(0); // debounced
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters (3)' }));
    await waitFor(() => expect(listCalls().at(-1)!.query).toEqual({}));
  });
  it('pages through results on the server', async () => {
    mockApi((u) => (u.pathname === '/email-logs' ? { body: page(ROWS, 60, Number(u.searchParams.get('page') ?? 1)) } : undefined)); view(<EmailHistory />);
    await userEvent.click(await screen.findByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(listCalls().at(-1)!.query.page).toBe('2'));
  });
  it('tells an empty history apart from filters with no result', async () => {
    emailApi([]); view(<EmailHistory />);
    expect(await screen.findByText('No emails yet')).toBeInTheDocument();
    act(() => setUrl('deliveryStatus=bounced'));
    expect(await screen.findByText('No emails match these filters')).toBeInTheDocument();
    // The filtered request has to answer too, not only the empty page kept from before it.
    await waitFor(() => expect(listCalls().at(-1)!.query.deliveryStatus).toBe('bounced')); await settle(client);
    expect(screen.getByText('No emails match these filters')).toBeInTheDocument();
  });
  it('recovers from a failed load', async () => {
    let fail = true; mockApi((u) => (u.pathname === '/email-logs' ? (fail ? { status: 503, body: { error: { code: 'INTERNAL', message: 'Service unavailable' } } } : { body: page(ROWS) }) : undefined));
    view(<EmailHistory />);
    expect(await screen.findByText('Service unavailable')).toBeInTheDocument();
    fail = false; await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Person a')).toBeInTheDocument();
  });
  it('explains an expired session', async () => {
    mockApi((u) => (u.pathname === '/email-logs' ? { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'Your session has ended. Sign in again.' } } } : undefined));
    view(<EmailHistory />); expect(await screen.findByText('Your session has ended. Sign in again.')).toBeInTheDocument();
  });
  it('shows no rows of the previous organization after switching', async () => {
    emailApi([email('old', { toName: 'Old Org Person' })]); view(<EmailHistory />);
    expect(await screen.findByText('Old Org Person')).toBeInTheDocument();
    // The organization switcher clears the whole cache; the next load must come from the new organization only.
    emailApi([email('new', { toName: 'New Org Person' })]); act(() => { client.clear(); client.setQueryData(['me'], { ...me, organization: { ...me.organization!, id: 'o2', name: 'Second Firm' } }); });
    act(() => setUrl('page=1'));
    expect(await screen.findByText('New Org Person')).toBeInTheDocument(); expect(screen.queryByText('Old Org Person')).not.toBeInTheDocument();
  });
  it('opens the details with the reason, the real timeline and the redacted message', async () => {
    emailApi(); view(<EmailHistory />);
    await userEvent.click(await screen.findByRole('row', { name: /Subject c/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Permanent: 550 5.1.1 user unknown')).toBeInTheDocument();
    expect(within(sheet).getByText('Bounced', { selector: 'p' })).toBeInTheDocument();
    expect(within(sheet).queryByText('Delivered to the receiving mail server')).not.toBeInTheDocument();
    expect(within(sheet).getByText(/\[secure link\]/)).toBeInTheDocument();
    expect(within(sheet).getByRole('link', { name: 'November books' })).toHaveAttribute('href', '/requests/r1');
  });
});

describe('retrying a failed email', () => {
  it('asks first, sends once however often the button is clicked, and refreshes the history', async () => {
    let answer: () => void = () => undefined;
    emailApi(ROWS, (u, init) => (u.pathname === '/email-logs/d/retry' && init.method === 'POST' ? new Promise<never>((resolve) => { answer = () => resolve({ status: 202, body: { queued: true } } as never); }) as never : undefined));
    view(<EmailHistory />);
    await userEvent.click(await screen.findByRole('button', { name: /Send again: Subject d/ }));
    expect(posts('/email-logs/d/retry')).toHaveLength(0);
    const confirm = await screen.findByRole('alertdialog'); const send = within(confirm).getByRole('button', { name: 'Send again' });
    await userEvent.click(send); await userEvent.click(send).catch(() => undefined);
    expect(within(confirm).getByRole('button', { name: 'Sending…' })).toBeDisabled();
    const before = listCalls().length; act(() => answer());
    await waitFor(() => expect(toasts.success).toHaveBeenCalled()); expect(posts('/email-logs/d/retry')).toHaveLength(1);
    await waitFor(() => expect(listCalls().length).toBeGreaterThan(before));
  });
  it('shows the backend reason when a retry is refused, and keeps the dialog open', async () => {
    emailApi(ROWS, (u) => (u.pathname === '/email-logs/d/retry' ? { status: 429, body: { error: { code: 'RETRY_TOO_SOON', message: 'This email was sent again less than five minutes ago' } } } : undefined));
    view(<EmailHistory />);
    await userEvent.click(await screen.findByRole('button', { name: /Send again: Subject d/ }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith('This email was sent again less than five minutes ago'));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });
  it('offers no retry to a member without permission, or for a bounced email', async () => {
    emailApi(); view(<EmailHistory />, { ...me, permissions: me.permissions.filter((p) => p !== 'requests.manage' && p !== 'automation.manage') });
    await screen.findByText('Person d'); expect(screen.queryByRole('button', { name: /Send again/ })).not.toBeInTheDocument();
  });
  it('never offers a retry for bounced, spam or blocked emails', async () => {
    emailApi([email('x', { deliveryStatus: 'bounced', canRetry: false }), email('y', { deliveryStatus: 'complained' }), email('z', { deliveryStatus: 'suppressed' })]); view(<EmailHistory />);
    await screen.findByText('Person x'); expect(screen.queryByRole('button', { name: /Send again/ })).not.toBeInTheDocument();
  });
});

const request = (p: Partial<RequestDetail> = {}): RequestDetail => ({
  id: 'r1', title: 'November books', clientId: 'c1', clientName: 'Acme Ltd', status: 'sent', dueDate: '2026-11-20', isOverdue: true, remindersPaused: false,
  recipients: [{ id: 'rec1', contactId: 'con1', name: 'Maya Chen', email: 'maya@acme.example', activeLinks: 1, lastAccessAt: null }],
  sections: [{ id: 's1', name: 'Bank', items: [
    { id: 'i1', name: 'Bank statement', isRequired: true, status: 'pending' }, { id: 'i2', name: 'Loan letter', isRequired: true, status: 'approved' }, { id: 'i3', name: 'Receipts', isRequired: true, status: 'rejected' }, { id: 'i4', name: 'Notes', isRequired: false, status: 'pending' },
  ] }], ...p,
} as unknown as RequestDetail);
const reminderApi = (r: RequestDetail, more: (u: URL, init: RequestInit) => { status?: number; body?: unknown } | undefined = () => undefined, blocked: EmailLog[] = []) => mockApi((u, init) => {
  if (u.pathname === '/requests/r1') return { body: r };
  if (u.pathname === '/reminders/r1/history') return { body: [{ id: 'h1', kind: 'manual', audience: 'client', offsetDays: null, scheduledFor: at(8), status: 'sent', pendingCount: 2, note: null, processedAt: '2026-12-01T08:00:00.000Z' }] };
  if (u.pathname === '/email-logs') return { body: page(blocked) };
  return more(u, init);
});

describe('manual reminders', () => {
  it('shows who gets it and what is missing, and sends once', async () => {
    reminderApi(request(), (u) => (u.pathname === '/reminders/r1/send' ? { status: 202, body: { pending: 2 } } : undefined));
    const closed = jest.fn(); view(<ReminderDialog requestId="r1" open onOpenChange={closed} />);
    const dialog = await screen.findByRole('alertdialog');
    expect(await within(dialog).findByText('Acme Ltd')).toBeInTheDocument();
    expect(within(dialog).getByText('Send a reminder to this client for the remaining requested documents?')).toBeInTheDocument();
    expect(within(dialog).getByText(/maya@acme.example/)).toBeInTheDocument(); expect(within(dialog).getByText('November books')).toBeInTheDocument();
    expect(within(dialog).getByText('Bank statement')).toBeInTheDocument(); expect(within(dialog).getByText('Receipts')).toBeInTheDocument();
    expect(within(dialog).queryByText('Loan letter')).not.toBeInTheDocument(); expect(within(dialog).queryByText('Notes')).not.toBeInTheDocument();
    expect(within(dialog).getByText(/days? overdue/)).toBeInTheDocument();
    const send = within(dialog).getByRole('button', { name: 'Send Reminder' }); await userEvent.dblClick(send);
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('Reminder sent for 2 missing documents'));
    expect(posts('/reminders/r1/send')).toHaveLength(1); expect(closed).toHaveBeenCalledWith(false);
  });
  it('cannot be sent for a completed request', async () => {
    reminderApi(request({ status: 'completed' })); view(<ReminderDialog requestId="r1" open onOpenChange={() => undefined} />);
    expect(await screen.findByText('This request is completed, so no reminder is needed.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send Reminder' })).toBeDisabled(); expect(posts('/reminders/r1/send')).toHaveLength(0);
  });
  it('flags a blocked recipient and refuses when every recipient is blocked', async () => {
    reminderApi(request(), undefined, [email('blk', { toEmail: 'maya@acme.example', deliveryStatus: 'suppressed' })]); view(<ReminderDialog requestId="r1" open onOpenChange={() => undefined} />);
    expect(await screen.findByText(/blocked, will not receive it/)).toBeInTheDocument();
    expect(screen.getByText('Every contact of this request has a blocked address.')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Send Reminder' })).toBeDisabled();
  });
  it('shows the rate limit message from the backend and stays open', async () => {
    reminderApi(request(), (u) => (u.pathname === '/reminders/r1/send' ? { status: 429, body: { error: { code: 'TOO_MANY_REMINDERS', message: 'Five reminders were already sent for this request today' } } } : undefined));
    view(<ReminderDialog requestId="r1" open onOpenChange={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Send Reminder' }));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith('Five reminders were already sent for this request today')); expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });
});

describe('resending a document request link', () => {
  it('emails the chosen recipient by recipient id, after confirmation', async () => {
    reminderApi(request(), (u) => (u.pathname === '/requests/r1/links/email' ? { status: 202, body: { queued: true } } : undefined));
    const r = request(); view(<ResendLinkDialog request={r} recipient={r.recipients[0]!} onClose={() => undefined} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Send link' }));
    await waitFor(() => expect(posts('/requests/r1/links/email')).toHaveLength(1)); expect(posts('/requests/r1/links/email')[0]!.body).toEqual({ recipientId: 'rec1' });
  });
  it('will not resend to a blocked address', async () => {
    reminderApi(request(), undefined, [email('blk', { toEmail: 'MAYA@acme.example', deliveryStatus: 'bounced' })]);
    const r = request(); view(<ResendLinkDialog request={r} recipient={r.recipients[0]!} onClose={() => undefined} />);
    expect(await screen.findByText(/this address is blocked/)).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Send link' })).toBeDisabled();
  });
});

describe('email result after sending a request', () => {
  it('reports a failed email and retries only that email, never the request', async () => {
    emailApi([email('f', { deliveryStatus: 'failed', status: 'failed', canRetry: true, error: 'Mailbox unavailable' })], (u) => (u.pathname === '/email-logs/f/retry' ? { status: 202, body: { queued: true } } : undefined));
    view(<EmailOutcome request={request()} onDismiss={() => undefined} />);
    expect(await screen.findByText('Request created, but the email failed for 1 recipient')).toBeInTheDocument(); expect(screen.getByText('Mailbox unavailable')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send again' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Send again' }));
    await waitFor(() => expect(posts('/email-logs/f/retry')).toHaveLength(1));
    expect(calls.filter((c) => c.method === 'POST' && c.path.startsWith('/requests'))).toHaveLength(0);
  });
  it('separates an accepted email from a confirmed delivery', async () => {
    emailApi([email('ok')]); view(<EmailOutcome request={request()} onDismiss={() => undefined} />);
    expect(await screen.findByText('Request sent. The email was accepted for 1 recipient.')).toBeInTheDocument(); expect(screen.getByText(/becomes “Delivered” once the receiving server confirms/)).toBeInTheDocument();
  });
  it('says no email went out when no contact has portal access', async () => {
    emailApi([]); view(<EmailOutcome request={request({ recipients: [] })} onDismiss={() => undefined} />);
    expect(await screen.findByText('Request created, but no email was sent')).toBeInTheDocument();
  });
});
