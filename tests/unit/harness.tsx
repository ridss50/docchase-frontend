import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ALL_PERMISSIONS } from '@docchase/shared';
import type { Me, Page } from '@docchase/types';
import { TooltipProvider } from '@/components/ui/tooltip';

/** A URL that behaves like Next's router, so filters and paging can be asserted through it. */
export const nav = { params: new URLSearchParams(), push: jest.fn(), listeners: new Set<() => void>() };
export const setUrl = (q: string): void => { nav.params = new URLSearchParams(q); nav.listeners.forEach((l) => l()); };
export const me: Me = {
  csrfToken: 'token', user: { id: 'u1', email: 'owner@test.example', fullName: 'Olive Owner', jobTitle: null, phone: null, emailVerified: true }, role: 'owner', permissions: ALL_PERMISSIONS, memberships: [], devTools: false,
  organization: { id: 'o1', name: 'Test Firm', businessType: null, companySize: null, contactEmail: null, phone: null, website: null, address: null, brandColor: '#4F46E5', hasLogo: false, onboardingStep: 8, onboardingCompletedAt: '2026-01-01' },
  settings: { timezone: 'UTC', dateFormat: 'dd MMM yyyy', currency: 'USD', financialYearStartMonth: 1, emailSignature: '', portalWelcomeMessage: '', portalTokenTtlDays: 30, defaultMaxFileSizeMb: 25, reminderHour: 9, excludeWeekends: false, maxReminders: 10, ocrEnabled: true, retentionMonths: null, automationEnabled: false, quietHoursStart: null, quietHoursEnd: null, overdueRepeatDays: null },
  preferences: { theme: 'system', mutedNotifications: [] },
};
export const page = <T,>(data: T[], total = data.length, n = 1): Page<T> => ({ data, meta: { page: n, pageSize: 25, total, totalPages: Math.ceil(total / 25) } });

export type Handler = (url: URL, init: RequestInit) => { status?: number; body?: unknown } | undefined | Promise<never>;
export const calls: { method: string; path: string; query: Record<string, string>; body: unknown }[] = [];
/** Only the network is replaced. Components, hooks and the API client run as they do in the app. */
export const mockApi = (handler: Handler): void => {
  calls.length = 0;
  globalThis.fetch = (async (input: string, init: RequestInit = {}) => {
    const url = new URL(input); const path = url.pathname.replace('/api/v1', '');
    calls.push({ method: init.method ?? 'GET', path, query: Object.fromEntries(url.searchParams), body: init.body ? JSON.parse(String(init.body)) : undefined });
    const r: { status?: number; body?: unknown } = (path === '/auth/me' ? { body: me } : await handler(new URL(path + url.search, 'http://x'), init)) ?? { body: path === '/team/assignable' || path.startsWith('/settings/') ? [] : page([]) };
    const status = r.status ?? 200;
    return { ok: status < 400, status, headers: new Headers(), json: async () => r.body, text: async () => (r.body === undefined ? '' : JSON.stringify(r.body)), blob: async () => new Blob() };
  }) as unknown as typeof fetch;
};
let current: QueryClient | undefined;
/**
 * Waits until every request and mutation of the test's query client has finished and React has applied the
 * results. waitFor drains React Query's batched notifications inside React Testing Library's act handling,
 * so a test that ends with this leaves no state update to land after it.
 */
export const settle = async (client: QueryClient | undefined = current): Promise<void> => {
  if (!client) return;
  await waitFor(() => { expect(client.isFetching()).toBe(0); expect(client.isMutating()).toBe(0); });
};
export const show = (ui: ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); current = client;
  client.setQueryData(['me'], me);
  return render(<QueryClientProvider client={client}><TooltipProvider>{ui}</TooltipProvider></QueryClientProvider>);
};
