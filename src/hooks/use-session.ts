'use client';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { Permission } from '@docchase/shared';
import type { Me } from '@docchase/types';
import { api, setCsrf, type ApiError } from '@/lib/api';
import { setDateFormat } from '@/lib/format';

export const useMe = (): UseQueryResult<Me, ApiError> => useQuery<Me, ApiError>({ queryKey: ['me'], staleTime: 60_000, retry: false, queryFn: async () => { const me = await api.get<Me>('/auth/me'); setCsrf(me.csrfToken); if (me.settings) setDateFormat(me.settings.dateFormat, me.settings.timezone); return me; } });
/** For pages inside the app shell, which only renders once the session is loaded. */
export const useSession = (): Me & { can: (...p: Permission[]) => boolean } => {
  const { data } = useMe();
  if (!data) throw new Error('useSession must be used inside the app shell');
  return { ...data, can: (...p) => p.some((x) => data.permissions.includes(x)) };
};
