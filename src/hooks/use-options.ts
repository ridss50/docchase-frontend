'use client';
import type { RoleKey } from '@docchase/shared';
import type { ClientRow, Page, Template } from '@docchase/types';
import { useMemo, useState } from 'react';
import type { Option } from '@/components/forms/picker';
import { useApi } from './use-api';
import { useDebounced } from './use-url-state';

export const useMembers = (): Option[] => (useApi<{ id: string; name: string; role: RoleKey }[]>('/team/assignable').data ?? []).map((m) => ({ value: m.id, label: m.name, hint: m.role }));
export const useCategories = (): Option[] => (useApi<{ id: string; name: string }[]>('/settings/categories').data ?? []).map((c) => ({ value: c.id, label: c.name }));
export const useTemplates = (): Option[] => (useApi<Page<Template>>('/request-templates', { pageSize: 200 }).data?.data ?? []).map((t) => ({ value: t.id, label: t.name, hint: `${t.itemCount} items` }));
/** Server-side search keeps the picker fast for firms with thousands of clients. */
export const useClientOptions = (): { options: Option[]; onSearch: (q: string) => void } => {
  const [q, setQ] = useState(''); const search = useDebounced(q);
  const { data } = useApi<Page<ClientRow>>('/clients', { pageSize: 50, search }, { keep: true });
  // Stable between renders, so effects may depend on it.
  return useMemo(() => ({ options: (data?.data ?? []).map((c) => ({ value: c.id, label: c.companyName, hint: c.clientCode })), onSearch: setQ }), [data]);
};
