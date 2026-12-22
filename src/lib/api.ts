import type { ApiErrorBody } from '@docchase/types';

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
export type Params = Record<string, string | number | boolean | null | undefined | readonly string[]>;

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details: { path: string; message: string }[] = []) { super(message); }
}
let csrfToken = '';
export const setCsrf = (token: string): void => { csrfToken = token; };

export const buildUrl = (path: string, params: Params = {}): string => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)) q.set(k, Array.isArray(v) ? v.join(',') : String(v));
  const s = q.toString();
  return `${API_URL}${path}${s ? `${path.includes('?') ? '&' : '?'}${s}` : ''}`;
};
const toError = async (res: Response): Promise<ApiError> => {
  const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
  return new ApiError(res.status, body?.error.code ?? 'HTTP_ERROR', body?.error.message ?? 'The server could not complete this request', body?.error.details);
};
const request = async (path: string, init: RequestInit = {}, params?: Params): Promise<Response> => {
  let res: Response;
  try {
    res = await fetch(buildUrl(path, params), { ...init, credentials: 'include', headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.method && init.method !== 'GET' ? { 'X-CSRF-Token': csrfToken } : {}), ...init.headers } });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'OFFLINE', 'The DocChase API is not reachable. Check that it is running.');
  }
  if (!res.ok) throw await toError(res);
  return res;
};
const json = async <T>(res: Response): Promise<T> => { const text = await res.text(); return (text ? JSON.parse(text) : undefined) as T; };
const send = (method: string) => async <T = void>(path: string, body?: unknown): Promise<T> => json<T>(await request(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }));

export const api = {
  get: async <T>(path: string, params?: Params, signal?: AbortSignal): Promise<T> => json<T>(await request(path, signal ? { signal } : {}, params)),
  post: send('POST'), put: send('PUT'), patch: send('PATCH'), delete: send('DELETE'),
  blob: async (path: string, params?: Params): Promise<Blob> => (await request(path, {}, params)).blob(),
  /** Fetches a protected file with the session cookie and hands it to the browser as a download. */
  download: async (path: string, options: { params?: Params; body?: unknown; fallbackName?: string } = {}): Promise<void> => {
    const res = await request(path, options.body ? { method: 'POST', body: JSON.stringify(options.body) } : {}, options.params);
    const header = res.headers.get('Content-Disposition') ?? '';
    const name = /filename\*=UTF-8''([^;]+)/.exec(header)?.[1];
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url; a.download = name ? decodeURIComponent(name) : (options.fallbackName ?? 'download'); a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  /** XHR instead of fetch because only XHR reports upload progress. */
  upload: <T>(path: string, file: File, fields: Record<string, string | undefined> = {}, onProgress?: (percent: number) => void): Promise<T> => new Promise((resolve, reject) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v) form.set(k, v);
    form.set('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}${path}`); xhr.withCredentials = true; xhr.setRequestHeader('X-CSRF-Token', csrfToken);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      let body: unknown; try { body = JSON.parse(xhr.responseText || 'null'); } catch { body = null; }
      if (xhr.status < 300) { resolve(body as T); return; }
      const e = (body as ApiErrorBody | null)?.error;
      reject(new ApiError(xhr.status, e?.code ?? 'HTTP_ERROR', e?.message ?? 'Upload failed'));
    };
    xhr.onerror = () => reject(new ApiError(0, 'OFFLINE', 'The upload was interrupted. Check your connection and try again.'));
    xhr.send(form);
  }),
};
