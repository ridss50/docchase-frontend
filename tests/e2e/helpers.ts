import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const API = process.env.E2E_API_URL ?? 'http://localhost:4100/api/v1'; export const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025'; export const PASSWORD = 'E2e-password-2026';
export const unique = (p: string): string => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
/** Minimal but valid PDF, different every time so duplicate detection stays quiet. */
export const pdf = (text: string): { name: string; mimeType: string; buffer: Buffer } => {
  const stream = `BT /F1 18 Tf 60 740 Td (${text} ${unique('ref')}) Tj ET`; const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const at: number[] = []; objects.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const x = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return { name: `${text.toLowerCase().replace(/\W+/g, '-')}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from(out) };
};
interface Mail { ID: string; Subject: string; Text: string }
/** Reads real messages from Mailpit and waits for the background worker to deliver them. */
export const mail = async (request: APIRequestContext, to: string, subject: RegExp): Promise<Mail> => {
  let found: Mail | undefined;
  await expect.poll(async () => { const list = await (await request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:"${to}"` } })).json() as { messages: Mail[] }; const hit = list.messages.find((m) => subject.test(m.Subject)); if (hit) found = await (await request.get(`${MAILPIT}/api/v1/message/${hit.ID}`)).json() as Mail; return !!found; }, { timeout: 40_000, message: `email to ${to} matching ${subject}` }).toBe(true);
  return found!;
};
export const countMail = async (request: APIRequestContext, to: string, subject: RegExp): Promise<number> => (await (await request.get(`${MAILPIT}/api/v1/search`, { params: { query: `to:"${to}"` } })).json() as { messages: Mail[] }).messages.filter((m) => subject.test(m.Subject)).length;
export const linkIn = (m: Mail): string => /https?:\/\/\S+\/(?:portal\/request\/|accept-invitation#|verify-email#|reset-password#)\S+/.exec(m.Text)![0];

/** Calls the API with the page's own session, for setup steps that are not what the test is about. */
export const call = async <T = Record<string, never>>(page: Page, method: 'GET' | 'POST' | 'PUT' | 'PATCH', path: string, body?: unknown): Promise<T> => page.evaluate(async ({ url, method, body }) => {
  const base = url.split('/api/v1')[0] + '/api/v1'; const me = await (await fetch(`${base}/auth/me`, { credentials: 'include' })).json() as { csrfToken: string };
  const r = await fetch(url, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrfToken }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); const t = await r.text(); if (!r.ok) throw new Error(`${r.status} ${t}`); return t ? JSON.parse(t) : {};
}, { url: `${API}${path}`, method, body }) as Promise<T>;
export const register = async (page: Page, firm: string): Promise<{ email: string }> => {
  const email = `${unique('owner')}@e2e.example`; await page.goto('/register'); await page.getByLabel('Firm name').fill(firm); await page.getByLabel('Your name').fill('Olive Owner'); await page.getByLabel('Work email').fill(email); await page.getByLabel('Password').fill(PASSWORD); await page.getByRole('button', { name: 'Create workspace' }).click(); await page.waitForURL('**/onboarding'); return { email };
};
export const isoIn = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
