'use client';
import { keepPreviousData, useMutation, useQuery, useQueryClient, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, type ApiError, type Params } from '@/lib/api';

export const useApi = <T,>(path: string | null, params?: Params, options: { refetchInterval?: number | false | ((data: T | undefined) => number | false); keep?: boolean } = {}): UseQueryResult<T, ApiError> => {
  const { refetchInterval } = options;
  return useQuery<T, ApiError>({
    queryKey: [path, params ?? {}], queryFn: ({ signal }) => api.get<T>(path!, params, signal), enabled: path !== null,
    ...(options.keep ? { placeholderData: keepPreviousData } : {}),
    ...(refetchInterval === undefined ? {} : { refetchInterval: typeof refetchInterval === 'function' ? (q) => refetchInterval(q.state.data) : refetchInterval }),
  });
};
/** Every change refreshes whatever is on screen, so lists, counters and the dashboard cannot go stale. */
export const useAction = <I = void, O = unknown>(fn: (input: I) => Promise<O>, options: { success?: string | ((out: O, input: I) => string | null); onSuccess?: (out: O, input: I) => void; onError?: (e: ApiError) => boolean | void } = {}): UseMutationResult<O, ApiError, I> => {
  const client = useQueryClient();
  return useMutation<O, ApiError, I>({
    mutationFn: fn,
    onSuccess: (out, input) => {
      void client.invalidateQueries();
      const message = typeof options.success === 'function' ? options.success(out, input) : options.success;
      if (message) toast.success(message);
      options.onSuccess?.(out, input);
    },
    onError: (e) => { if (options.onError?.(e) !== true) toast.error(e.message); },
  });
};
