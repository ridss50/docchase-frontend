import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PortalItem, PortalRequest } from '@docchase/types';
import { mockApi, settle, show } from './harness';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }), usePathname: () => '/documents', useSearchParams: () => new URLSearchParams() }));
const toasts = { error: jest.fn(), success: jest.fn(), loading: jest.fn((..._a: unknown[]) => 't1'), dismiss: jest.fn() };
jest.mock('sonner', () => ({ toast: Object.assign(jest.fn(), { error: (...a: unknown[]) => toasts.error(...a), success: (...a: unknown[]) => toasts.success(...a), loading: (...a: unknown[]) => toasts.loading(...a), dismiss: (...a: unknown[]) => toasts.dismiss(...a) }), Toaster: () => null }));

import { DocumentPreview } from '@/components/common/document-preview';
import { UploadDialog } from '@/features/documents/upload-dialog';
import { PortalPage } from '@/features/portal/portal-page';
import { api, ApiError, filenameFrom } from '@/lib/api';
import { checkFile, saveFile } from '@/lib/files';

const pdf = (name = 'bank.pdf', size?: number): File => { const f = new File(['%PDF-1.7'], name, { type: 'application/pdf' }); if (size !== undefined) Object.defineProperty(f, 'size', { value: size }); return f; };

/** A fetch that answers every request with one response, recording what was asked. */
/** jsdom has no Response, so this is the small part of one the API client reads. */
const reply = (status: number, body: Blob | string | null, headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300, status, headers: new Headers(headers),
  text: async () => (typeof body === 'string' ? body : ''), json: async () => JSON.parse(typeof body === 'string' ? body : 'x') as unknown,
  blob: async () => (body instanceof Blob ? body : new Blob([body ?? ''])),
});
const respond = (status: number, body: Blob | string | null, headers: Record<string, string> = {}): string[] => {
  const urls: string[] = [];
  globalThis.fetch = (async (input: string) => { urls.push(input); return reply(status, body, headers); }) as unknown as typeof fetch;
  return urls;
};

/** XHR stand-in: each upload waits until the test answers it. */
type Answer = { status: number; responseText?: string } | 'network' | 'abort';
const xhr = { sent: [] as FormData[], answer: [] as ((a: Answer) => void)[], progress: [] as ((e: object) => void)[] };
class FakeXhr {
  upload = { set onprogress(f: (e: object) => void) { xhr.progress.push(f); } };
  withCredentials = false; status = 0; responseText = '';
  onload = (): void => undefined; onerror = (): void => undefined; ontimeout = (): void => undefined; onabort = (): void => undefined;
  open(): void {} setRequestHeader(_k: string, _v: string): void {}
  send(f: FormData): void { xhr.sent.push(f); xhr.answer.push((a) => { if (a === 'network') this.onerror(); else if (a === 'abort') this.onabort(); else { Object.assign(this, a); this.onload(); } }); }
}
beforeEach(() => { xhr.sent.length = 0; xhr.answer.length = 0; xhr.progress.length = 0; Object.assign(globalThis, { XMLHttpRequest: FakeXhr }); Object.values(toasts).forEach((m) => m.mockClear()); });
const ok = { status: 201, responseText: '{"id":"d1"}' };

describe('file checks before upload', () => {
  it('rejects a file type the API does not accept', () => { expect(checkFile(new File(['x'], 'run.exe'))).toMatch(/not an accepted file type/); });
  it('rejects a file over the item limit and the 25 MB ceiling', () => {
    expect(checkFile(pdf('a.pdf', 2 * 1048576), { maxMb: 1 })).toMatch(/The limit is 1 MB/);
    expect(checkFile(pdf('a.pdf', 26 * 1048576), { maxMb: 100 })).toMatch(/The limit is 25 MB/);
  });
  it('rejects an empty file and accepts a valid one', () => { expect(checkFile(pdf('a.pdf', 0))).toMatch(/is empty/); expect(checkFile(pdf())).toBeNull(); });
  it('checks the extension against the formats an item allows', () => { expect(checkFile(new File(['x'], 'scan.png'), { formats: ['pdf'] })).toMatch(/Use PDF/); });
});

describe('API errors', () => {
  it('keeps the message the backend sends', async () => {
    respond(403, JSON.stringify({ error: { code: 'FORBIDDEN', message: 'Only reviewers can do this' } }), { 'Content-Type': 'application/json' });
    await expect(api.get('/documents/d1')).rejects.toMatchObject({ status: 403, message: 'Only reviewers can do this' });
  });
  it('explains a proxy timeout or a sleeping server that sent no error body', async () => {
    respond(504, 'Gateway Timeout');
    await expect(api.get('/documents/d1')).rejects.toMatchObject({ status: 504, message: expect.stringMatching(/temporarily unavailable/) });
  });
  it('explains an expired session', async () => { respond(401, null); await expect(api.get('/documents')).rejects.toMatchObject({ message: expect.stringMatching(/session has ended/) }); });
  it('reports an unreachable API as offline', async () => {
    globalThis.fetch = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;
    await expect(api.get('/documents')).rejects.toMatchObject({ status: 0, code: 'OFFLINE' });
  });
});

describe('downloads', () => {
  let created: Blob[]; let revoked: string[]; let clicked: HTMLAnchorElement[];
  beforeEach(() => {
    created = []; revoked = []; clicked = [];
    URL.createObjectURL = (b: Blob) => { created.push(b); return `blob:${created.length}`; };
    URL.revokeObjectURL = (u: string) => { revoked.push(u); };
    jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this); });
  });
  afterEach(() => jest.restoreAllMocks());

  it('reads the original filename, including non-ASCII names', () => {
    expect(filenameFrom(`attachment; filename="Q1_report.pdf"; filename*=UTF-8''Q1%20r%C3%A9sum%C3%A9.pdf`)).toBe('Q1 résumé.pdf');
    expect(filenameFrom('attachment; filename="plain.pdf"')).toBe('plain.pdf');
    expect(filenameFrom('')).toBeUndefined();
  });
  it('saves the file under its original name and releases the object URL', async () => {
    jest.useFakeTimers();
    const urls = respond(200, new Blob(['%PDF']), { 'Content-Disposition': `attachment; filename="bank.pdf"; filename*=UTF-8''Bank%20statement.pdf` });
    await saveFile('/documents/d1/file', { params: { download: 'true' } });
    expect(urls[0]).toContain('/documents/d1/file?download=true');
    expect(clicked[0]!.download).toBe('Bank statement.pdf'); expect(toasts.dismiss).toHaveBeenCalledWith('t1'); expect(toasts.error).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(10_000); }); expect(revoked).toEqual(['blob:1']);
    jest.useRealTimers();
  });
  it('tells the user when the file no longer exists', async () => {
    respond(404, JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Document not found' } }));
    await saveFile('/documents/gone/file');
    expect(toasts.error).toHaveBeenCalledWith('Document not found', { id: 't1' }); expect(clicked).toHaveLength(0); expect(created).toHaveLength(0);
  });
  it('tells the user when the session expired during a download', async () => {
    respond(401, null); await saveFile('/documents/d1/file');
    expect(toasts.error).toHaveBeenCalledWith(expect.stringMatching(/session has ended/), { id: 't1' });
  });
  it('posts the selection for a ZIP export and names the archive', async () => {
    let sent: RequestInit | undefined;
    globalThis.fetch = (async (_u: string, init: RequestInit) => { sent = init; return reply(200, new Blob(['PK']), { 'Content-Disposition': `attachment; filename="documents.zip"; filename*=UTF-8''documents.zip` }); }) as unknown as typeof fetch;
    await api.download('/documents/zip', { body: { ids: ['a', 'b'] } });
    expect(sent!.method).toBe('POST'); expect(JSON.parse(String(sent!.body))).toEqual({ ids: ['a', 'b'] }); expect(sent!.credentials).toBe('include');
    expect(clicked[0]!.download).toBe('documents.zip');
  });
});

describe('upload client', () => {
  it('sends multipart form data with the session and without setting the boundary itself', async () => {
    const headers: Record<string, string> = {};
    FakeXhr.prototype.setRequestHeader = function (k: string, v: string) { headers[k] = v; };
    const done = api.upload('/documents', pdf(), { clientId: 'c1', categoryId: undefined });
    xhr.answer[0]!(ok); await expect(done).resolves.toEqual({ id: 'd1' });
    expect(headers['Content-Type']).toBeUndefined(); expect(headers['X-CSRF-Token']).toBeDefined();
    expect(xhr.sent[0]!.get('clientId')).toBe('c1'); expect(xhr.sent[0]!.has('categoryId')).toBe(false); expect((xhr.sent[0]!.get('file') as File).name).toBe('bank.pdf');
    FakeXhr.prototype.setRequestHeader = function () {};
  });
  it('reports an interrupted upload and a 413 from the proxy', async () => {
    const a = api.upload('/documents', pdf()); xhr.answer[0]!('network'); await expect(a).rejects.toMatchObject({ status: 0, code: 'OFFLINE' });
    const b = api.upload('/documents', pdf()); xhr.answer[1]!({ status: 413, responseText: '<html>Too large</html>' }); await expect(b).rejects.toMatchObject({ status: 413, message: expect.stringMatching(/25 MB/) });
    const c = api.upload('/documents', pdf()); xhr.answer[2]!('abort'); await expect(c).rejects.toBeInstanceOf(ApiError);
  });
});

describe('staff upload dialog', () => {
  const open = async (): Promise<HTMLElement> => { mockApi(() => undefined); show(<UploadDialog open onOpenChange={() => undefined} clientId="c1" />); return screen.findByLabelText('Files'); };

  it('uploads several files with progress and closes when done', async () => {
    const closed = jest.fn(); mockApi(() => undefined); show(<UploadDialog open onOpenChange={closed} clientId="c1" />);
    await userEvent.upload(await screen.findByLabelText('Files'), [pdf('a.pdf'), pdf('b.pdf')]);
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    await waitFor(() => expect(xhr.answer).toHaveLength(1));
    act(() => xhr.progress[0]!({ lengthComputable: true, loaded: 50, total: 100 }));
    expect(screen.getByRole('progressbar', { name: 'Upload progress' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('button', { name: 'Uploading…' })).toBeDisabled();
    await act(async () => { xhr.answer[0]!(ok); }); await waitFor(() => expect(xhr.answer).toHaveLength(2)); await act(async () => { xhr.answer[1]!(ok); });
    await waitFor(() => expect(closed).toHaveBeenCalledWith(false)); expect(toasts.success).toHaveBeenCalledWith('Documents uploaded');
    expect(xhr.sent.map((f) => (f.get('file') as File).name)).toEqual(['a.pdf', 'b.pdf']);
    await settle();
  });
  it('after a failure, tries again with only the files that were not stored', async () => {
    await userEvent.upload(await open(), [pdf('a.pdf'), pdf('b.pdf')]);
    await userEvent.click(screen.getByRole('button', { name: 'Upload' }));
    await waitFor(() => expect(xhr.answer).toHaveLength(1)); await act(async () => { xhr.answer[0]!(ok); });
    await waitFor(() => expect(xhr.answer).toHaveLength(2)); await act(async () => { xhr.answer[1]!('network'); });
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(expect.stringMatching(/interrupted/)));
    expect(screen.queryByText('a.pdf')).not.toBeInTheDocument(); expect(screen.getByText('b.pdf')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(xhr.answer).toHaveLength(3)); await act(async () => { xhr.answer[2]!(ok); });
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('Documents uploaded')); expect(screen.queryByText('b.pdf')).not.toBeInTheDocument();
    expect(xhr.sent.map((f) => (f.get('file') as File).name)).toEqual(['a.pdf', 'b.pdf', 'b.pdf']);
    await settle();
  });
  it('refuses an oversized file and a wrong file type without uploading', async () => {
    const input = await open();
    await userEvent.upload(input, [pdf('huge.pdf', 26 * 1048576)], { applyAccept: false });
    expect(await screen.findByRole('alert')).toHaveTextContent('huge.pdf is 26.0 MB. The limit is 25 MB.');
    await userEvent.upload(input, [new File(['x'], 'tool.exe', { type: 'application/x-msdownload' })], { applyAccept: false });
    expect(await screen.findByRole('alert')).toHaveTextContent(/tool.exe is not an accepted file type/);
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDisabled(); expect(xhr.sent).toHaveLength(0);
    await settle();
  });
});

describe('document preview', () => {
  let revoked: string[];
  beforeEach(() => { revoked = []; URL.createObjectURL = () => 'blob:preview'; URL.revokeObjectURL = (u: string) => { revoked.push(u); }; });

  it('shows an image fetched with the session and releases it when closed', async () => {
    const urls = respond(200, new Blob(['png']));
    const view = show(<DocumentPreview path="/documents/d1/file" params={{ version: 'v2' }} mimeType="image/png" filename="receipt.png" />);
    expect(await screen.findByRole('img', { name: 'receipt.png' })).toHaveAttribute('src', 'blob:preview');
    expect(urls[0]).toContain('/documents/d1/file?version=v2');
    view.unmount(); expect(revoked).toEqual(['blob:preview']);
  });
  it('loads the chosen version again when the version changes', async () => {
    const urls = respond(200, new Blob(['png']));
    const view = show(<DocumentPreview path="/documents/d1/file" params={{ version: 'v1' }} mimeType="image/png" filename="r.png" />);
    await screen.findByRole('img');
    view.rerender(<DocumentPreview path="/documents/d1/file" params={{ version: 'v2' }} mimeType="image/png" filename="r.png" />);
    await waitFor(() => expect(urls.at(-1)).toContain('version=v2'));
  });
  it('explains a missing file and still offers a download', async () => {
    respond(404, JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Document not found' } }));
    show(<DocumentPreview path="/documents/gone/file" mimeType="application/pdf" filename="gone.pdf" />);
    expect(await screen.findByText('Document not found')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Download' }).length).toBeGreaterThan(0);
  });
  it('offers a download for formats it cannot show, without fetching the file', async () => {
    const urls = respond(200, new Blob(['x']));
    show(<DocumentPreview path="/documents/d1/file" mimeType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" filename="ledger.xlsx" />);
    expect(screen.getByText('No preview for this file type')).toBeInTheDocument(); expect(urls).toHaveLength(0);
  });
});

describe('client portal uploads', () => {
  const item: PortalItem = { id: 'i1', name: 'Bank Statement', categoryId: null, categoryName: null, description: '', instructions: '', isRequired: true, acceptedFormats: ['pdf'], maxFileSizeMb: 25, allowMultiple: false, minFiles: 1, exampleFilename: null, position: 0, status: 'pending', unavailableReason: null, unavailableAt: null, documents: [] };
  const portal: PortalRequest = {
    csrfToken: 'p', firm: { name: 'Firm', brandColor: '#4F46E5', hasLogo: false, phone: null, email: null, website: null, welcomeMessage: '', dateFormat: 'dd MMM yyyy', timezone: 'UTC' }, accountant: null, contactName: 'Casey', companyName: 'Acme', comments: [], history: [],
    request: { id: 'r', title: 'Books', description: '', instructions: '', periodStart: null, periodEnd: null, dueDate: '2027-01-07', daysRemaining: 3, status: 'viewed', submittedAt: null, requiredTotal: 1, submittedCount: 0, approvedCount: 0, missingCount: 1, rejectedCount: 0, submissionPercent: 0, approvalPercent: 0 },
    sections: [{ id: 's', name: 'Bank', items: [item] }],
  };
  it('offers to try again after a dropped connection, and the retry succeeds', async () => {
    mockApi(() => ({ body: portal })); show(<PortalPage />);
    await userEvent.upload(await screen.findByLabelText('Upload Bank Statement'), pdf());
    await waitFor(() => expect(xhr.answer).toHaveLength(1)); await act(async () => { xhr.answer[0]!('network'); });
    expect(await screen.findByText(/upload was interrupted/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(xhr.answer).toHaveLength(2)); expect(xhr.sent[1]!.get('file')).toBe(xhr.sent[0]!.get('file'));
    await act(async () => { xhr.answer[1]!(ok); }); await waitFor(() => expect(screen.queryByText(/upload was interrupted/)).not.toBeInTheDocument());
  });
  it('does not offer a retry when the server rejects the file itself', async () => {
    mockApi(() => ({ body: portal })); show(<PortalPage />);
    await userEvent.upload(await screen.findByLabelText('Upload Bank Statement'), pdf());
    await waitFor(() => expect(xhr.answer).toHaveLength(1));
    await act(async () => { xhr.answer[0]!({ status: 415, responseText: JSON.stringify({ error: { code: 'SIGNATURE_MISMATCH', message: 'The file content does not match' } }) }); });
    expect(await screen.findByText('The file content does not match')).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
  it('refuses a file type the item does not accept before uploading', async () => {
    mockApi(() => ({ body: portal })); show(<PortalPage />);
    await userEvent.upload(await screen.findByLabelText('Upload Bank Statement'), new File(['x'], 'photo.png', { type: 'image/png' }), { applyAccept: false });
    expect(await screen.findByText(/photo.png is not an accepted file type/)).toBeInTheDocument(); expect(xhr.sent).toHaveLength(0);
  });
  it('sends the replaced document id when a client replaces a file', async () => {
    const old = { id: 'old', displayName: 'old', status: 'rejected' as const, currentVersion: 1, versionId: 'v1', originalFilename: 'old.pdf', extension: 'pdf', mimeType: 'application/pdf', sizeBytes: 10, uploadedAt: '2026-12-01T00:00:00Z', rejectionReason: 'unreadable', rejectionInstructions: null, versions: [] };
    const rejected: PortalRequest = { ...portal, sections: [{ id: 's', name: 'Bank', items: [{ ...item, status: 'rejected', documents: [old] }] }] };
    mockApi(() => ({ body: rejected })); show(<PortalPage />);
    await screen.findByText('old.pdf');
    await userEvent.click(screen.getByRole('button', { name: 'Replace' }));
    const hidden = document.querySelectorAll<HTMLInputElement>('input[type=file][hidden]');
    await userEvent.upload(hidden[hidden.length - 1]!, pdf('new.pdf'));
    await waitFor(() => expect(xhr.sent).toHaveLength(1)); expect(xhr.sent[0]!.get('replaceDocumentId')).toBe('old');
  });
});
