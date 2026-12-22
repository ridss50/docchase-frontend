import { MAX_FILE_SIZE_MB } from '@docchase/shared';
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
/**
 * Used only when the response carries no DocChase error body, which happens when the request
 * never reached the API: the Next.js proxy timed out, or the host was starting up or overloaded.
 */
const fallbackMessage = (status: number, fallback: string): string => {
  if (status === 401) return 'Your session has ended. Sign in again to continue.';
  if (status === 403) return 'You do not have permission to do this.';
  if (status === 404) return 'This file or page is no longer available.';
  if (status === 413) return `This file is too large. The limit is ${MAX_FILE_SIZE_MB} MB.`;
  if (status === 502 || status === 503 || status === 504 || status === 500) return 'The server is temporarily unavailable. Wait a moment and try again.';
  return fallback;
};
const fromBody = (status: number, body: ApiErrorBody | null, fallback: string): ApiError =>
  new ApiError(status, body?.error?.code ?? 'HTTP_ERROR', body?.error?.message ?? fallbackMessage(status, fallback), body?.error?.details);
const toError = async (res: Response): Promise<ApiError> => fromBody(res.status, (await res.json().catch(() => null)) as ApiErrorBody | null, 'The server could not complete this request');
/** Reads the RFC 6266 filename, preferring the UTF-8 form so the original name survives. */
export const filenameFrom = (header: string): string | undefined => {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) { try { return decodeURIComponent(encoded.trim()); } catch { /* fall back to the plain name */ } }
  return /filename="([^"]+)"/i.exec(header)?.[1] ?? /filename=([^;]+)/i.exec(header)?.[1]?.trim();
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
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url; a.download = filenameFrom(header) ?? options.fallbackName ?? 'download'; a.click();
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
      if (xhr.status >= 200 && xhr.status < 300) { resolve(body as T); return; }
      reject(fromBody(xhr.status, body as ApiErrorBody | null, 'The upload failed. Try again.'));
    };
    xhr.onerror = () => reject(new ApiError(0, 'OFFLINE', 'The upload was interrupted. Check your connection and try again.'));
    xhr.ontimeout = xhr.onerror;
    xhr.onabort = () => reject(new ApiError(0, 'ABORTED', 'The upload was cancelled.'));
    xhr.send(form);
  }),
};
