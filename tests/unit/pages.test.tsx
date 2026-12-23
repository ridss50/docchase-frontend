import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ClientRow, DocumentRow, PortalRequest } from '@docchase/types';
import { calls, mockApi, nav, page, setUrl, settle, show } from './harness';

jest.mock('next/navigation', () => {
  const { useSyncExternalStore } = jest.requireActual<typeof import('react')>('react');
  const h = jest.requireActual<typeof import('./harness')>('./harness');
  return {
    useRouter: () => ({ push: h.nav.push, back: jest.fn(), replace: (u: string) => queueMicrotask(() => h.setUrl(u.split('?')[1] ?? '')) }), usePathname: () => '/clients',
    useSearchParams: () => useSyncExternalStore((cb: () => void) => { h.nav.listeners.add(cb); return () => h.nav.listeners.delete(cb); }, () => h.nav.params),
  };
});
import { LoginForm, RegisterForm } from '@/features/authentication/auth-forms';
import { ClientsPage } from '@/features/clients/clients-page';
import { PortalPage } from '@/features/portal/portal-page';
import { RequestBuilder } from '@/features/requests/request-builder';
import { ReviewQueue } from '@/features/reviews/review-queue';

const client = (i: number): ClientRow => ({ id: `c${i}`, clientCode: `CL-${i}`, companyName: `Company ${i}`, contactPerson: 'Ann', email: 'a@b.co', phone: null, businessType: null, industry: null, country: null, currency: 'USD', status: 'active', assignedUserId: null, assignedUserName: null, tags: [], openRequests: 1, overdueRequests: 0, missingDocuments: 2, nextDeadline: '2027-01-07', createdAt: '2026-01-01' });
beforeEach(() => { nav.push.mockClear(); act(() => setUrl('')); sessionStorage.clear(); });

describe('forms', () => {
  it('validates before calling the API and labels the errors', async () => {
    mockApi(() => undefined); show(<RegisterForm />);
    await userEvent.type(screen.getByLabelText('Work email'), 'not-an-email'); await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create workspace' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument(); expect(screen.getByText('Use at least 10 characters')).toBeInTheDocument();
    expect(screen.getByLabelText('Work email')).toHaveAccessibleDescription('Enter a valid email address'); expect(calls).toHaveLength(0);
  });
  it('shows the server message when sign-in fails', async () => {
    mockApi(() => ({ status: 401, body: { error: { code: 'INVALID_CREDENTIALS', message: 'The email or password is incorrect' } } })); show(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Work email'), 'a@b.co'); await userEvent.type(screen.getByLabelText('Password'), 'whatever1'); await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is incorrect');
  });
});
describe('client table', () => {
  const api = () => mockApi((u) => (u.pathname === '/clients' ? { body: page([client(1), client(2)], 60, Number(u.searchParams.get('page') ?? 1)) } : undefined));
  const last = () => calls.filter((c) => c.path === '/clients').at(-1)!.query;
  it('searches with a delay and resets to the first page', async () => {
    act(() => setUrl('page=2')); api(); show(<ClientsPage />); await screen.findByText('Company 1');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search clients' }), { target: { value: 'acme' } });
    await waitFor(() => expect(last()).toEqual({ search: 'acme' }));
    await settle(); expect(screen.getByText('Company 1')).toBeInTheDocument();
  });
  it('pages, sorts and filters on the server', async () => {
    api(); show(<ClientsPage />); await screen.findByText('Company 1'); expect(screen.getByText('1–25 of 60')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' })); await waitFor(() => expect(last().page).toBe('2'));
    await userEvent.click(within(screen.getByRole('table')).getByRole('button', { name: 'Client' })); await waitFor(() => expect(last()).toMatchObject({ sort: 'companyName', order: 'asc' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Filter by status' })); await userEvent.click(await screen.findByRole('option', { name: /Inactive/ })); await waitFor(() => expect(last().status).toBe('inactive'));
  });
  it('offers bulk actions for selected rows', async () => {
    api(); show(<ClientsPage />); await screen.findByText('Company 1');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' })); expect(screen.getByText('2 clients selected')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Send request' })); expect(nav.push).toHaveBeenCalledWith('/requests/new?selection=1'); expect(JSON.parse(sessionStorage.getItem('docchase-bulk-clients')!)).toEqual(['c1', 'c2']);
  });
  it('shows loading, error with retry, and empty states', async () => {
    mockApi((u) => (u.pathname === '/clients' ? new Promise<never>(() => undefined) : undefined)); const first = show(<ClientsPage />); expect(first.container.querySelectorAll('[data-slot=skeleton]').length).toBeGreaterThan(5); first.unmount();
    let broken = true; mockApi((u) => (u.pathname === '/clients' ? (broken ? { status: 400, body: { error: { code: 'X', message: 'Something is off' } } } : { body: page([]) }) : undefined)); show(<ClientsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Something is off'); broken = false; await userEvent.click(screen.getByRole('button', { name: 'Try again' })); expect(await screen.findByText('Add your first client')).toBeInTheDocument();
  });
});
describe('request builder', () => {
  it('walks through every step and sends the full payload', async () => {
    act(() => setUrl('clientId=11111111-1111-4111-8111-111111111111'));
    mockApi((u, i) => u.pathname === '/requests' && i.method === 'POST' ? { status: 201, body: { id: 'r1' } } : u.pathname === '/settings/reminder-rules' ? { body: { clientOffsets: [-2, 0], escalationOffset: 5 } } : undefined);
    show(<RequestBuilder />); await userEvent.click(screen.getByRole('button', { name: 'Continue' })); await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Add at least one document');
    await userEvent.click(screen.getByRole('button', { name: 'Start from scratch' })); fireEvent.change(screen.getByRole('textbox', { name: 'Document name' }), { target: { value: 'Bank Statement' } });
    await userEvent.click(screen.getByRole('switch', { name: 'Bank Statement is required' })); expect(screen.getByText('Optional')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' })); await userEvent.click(screen.getByRole('button', { name: 'Continue' })); expect(screen.getByRole('alert')).toHaveTextContent('Title is required');
    fireEvent.change(screen.getByLabelText('Request title'), { target: { value: 'December books' } }); await userEvent.click(screen.getByRole('button', { name: 'Continue' })); expect(screen.getByText('2 days before')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' })); expect(screen.getByLabelText('Client portal preview')).toHaveTextContent('Bank Statement'); await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/requests/r1?emailed=1'));
    expect(calls.find((c) => c.path === '/requests' && c.method === 'POST')!.body).toMatchObject({ clientId: '11111111-1111-4111-8111-111111111111', title: 'December books', send: true, reminderOffsets: [-2, 0], escalationOffset: 5, sections: [{ name: 'Documents', items: [{ name: 'Bank Statement', isRequired: false }] }] });
  });
});
describe('review queue', () => {
  it('lists submissions and opens the first one', async () => {
    const doc = { id: 'd1', displayName: 'Bank Statement', clientName: 'Acme', status: 'under_review', validationStatus: 'warning', extension: 'pdf', periodStart: '2026-12-01', periodEnd: '2026-12-31', uploadedAt: new Date().toISOString() } as DocumentRow;
    mockApi((u) => (u.pathname === '/reviews' ? { body: page([doc]) } : undefined)); show(<ReviewQueue />); expect(await screen.findByText('December 2026')).toBeInTheDocument(); expect(screen.getByText('Warning')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start reviewing' })); expect(nav.push).toHaveBeenCalledWith('/review/d1');
    await settle();
  });
});
describe('client portal', () => {
  const portal = (status: 'pending' | 'uploaded' = 'pending'): PortalRequest => ({
    csrfToken: 'p', firm: { name: 'Firm', brandColor: '#4F46E5', hasLogo: false, phone: null, email: null, website: null, welcomeMessage: '', dateFormat: 'dd MMM yyyy', timezone: 'UTC' }, accountant: null, contactName: 'Casey', companyName: 'Acme', comments: [], history: [],
    request: { id: 'r', title: 'Books', description: '', instructions: '', periodStart: null, periodEnd: null, dueDate: '2027-01-07', daysRemaining: 3, status: 'viewed', submittedAt: null, requiredTotal: 1, submittedCount: 0, approvedCount: 0, missingCount: 1, rejectedCount: 0, submissionPercent: 0, approvalPercent: 0 },
    sections: [{ id: 's', name: 'Bank', items: [{ id: 'i1', name: 'Bank Statement', categoryId: null, categoryName: null, description: '', instructions: '', isRequired: true, acceptedFormats: ['pdf'], maxFileSizeMb: 1, allowMultiple: false, minFiles: 1, exampleFilename: null, position: 0, status, unavailableReason: null, unavailableAt: null, documents: [] }] }],
  });
  it('uploads with progress and reports a failure next to the file', async () => {
    const sent: FormData[] = []; let respond: (x: { status: number; responseText: string }) => void = () => undefined; let progress: (e: object) => void = () => undefined;
    class Xhr { upload = { set onprogress(f: (e: object) => void) { progress = f; } }; withCredentials = false; status = 0; responseText = ''; onload = () => undefined; open() {} setRequestHeader() {} send(f: FormData) { sent.push(f); respond = (r) => { Object.assign(this, r); this.onload(); }; } }
    Object.assign(globalThis, { XMLHttpRequest: Xhr }); mockApi(() => ({ body: portal() })); show(<PortalPage />);
    const input = await screen.findByLabelText('Upload Bank Statement'); await userEvent.upload(input, new File(['%PDF'], 'bank.pdf', { type: 'application/pdf' }));
    act(() => progress({ lengthComputable: true, loaded: 42, total: 100 })); expect(await screen.findByText('42%')).toBeInTheDocument(); expect((sent[0]!.get('file') as File).name).toBe('bank.pdf');
    act(() => respond({ status: 415, responseText: JSON.stringify({ error: { code: 'SIGNATURE_MISMATCH', message: 'The file content does not match' } }) })); expect(await screen.findByText('The file content does not match')).toBeInTheDocument();
  });
  it('rejects oversized files without uploading', async () => {
    mockApi(() => ({ body: portal() })); show(<PortalPage />); const big = new File(['x'], 'big.pdf', { type: 'application/pdf' }); Object.defineProperty(big, 'size', { value: 2 * 1048576 });
    await userEvent.upload(await screen.findByLabelText('Upload Bank Statement'), big); expect(await screen.findByText(/The limit is 1 MB/)).toBeInTheDocument();
  });
  it('explains an ended session', async () => { mockApi(() => ({ status: 401, body: { error: { code: 'PORTAL_SESSION_EXPIRED', message: 'x' } } })); show(<PortalPage />); expect(await screen.findByText('Open your email link again')).toBeInTheDocument(); });
});
