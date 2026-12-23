'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Filters, sorting and paging live in the URL, so views can be shared, bookmarked and restored with Back. */
export const useUrlState = (): { get: (key: string) => string; all: Record<string, string>; set: (patch: Record<string, string | number | boolean | null | undefined>, keepPage?: boolean) => void } => {
  const router = useRouter(); const path = usePathname(); const params = useSearchParams();
  const latest = useRef(params.toString());
  useEffect(() => { latest.current = params.toString(); }, [params]);
  const all = useMemo(() => Object.fromEntries(params.entries()), [params]);
  const set = useCallback((patch: Record<string, string | number | boolean | null | undefined>, keepPage = false) => {
    const next = new URLSearchParams(latest.current);
    if (!keepPage) next.delete('page');
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === undefined || v === '') next.delete(k); else next.set(k, String(v)); }
    latest.current = next.toString();
    router.replace(latest.current ? `${path}?${latest.current}` : path, { scroll: false });
  }, [router, path]);
  return { get: (k) => all[k] ?? '', all, set };
};
export const useDebounced = <T,>(value: T, ms = 250): T => {
  const [v, setV] = useState(value);
  // No timer when the value is already current, so mounting does not schedule a state update that changes nothing.
  useEffect(() => { if (Object.is(v, value)) return undefined; const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [v, value, ms]);
  return v;
};
