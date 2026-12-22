'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, type ApiError } from '@/lib/api';

const TEXT: Record<string, [string, string, boolean]> = {
  LINK_EXPIRED: ['This link has expired', 'For your security, links stop working after a while. Ask your accountant for a new one.', true],
  LINK_REVOKED: ['This link was turned off', 'Your accounting firm replaced it. Look for a newer email, or ask for a new link.', true],
  REQUEST_CANCELLED: ['This request was cancelled', 'Your accounting firm no longer needs these documents. There is nothing for you to do.', false],
  LINK_INVALID: ['This link does not work', 'Check that you opened the complete link from your email.', false],
};
/** Swaps the emailed token for a session cookie, then replaces the address so the token leaves the browser history. */
export function PortalExchange({ token }: { token: string }) {
  const router = useRouter(); const client = useQueryClient(); const started = useRef(false); const [error, setError] = useState<ApiError | null>(null); const [asked, setAsked] = useState(false);
  useEffect(() => { if (started.current) return; started.current = true; api.post('/portal/exchange', { token }).then(() => { client.removeQueries(); router.replace('/portal/documents'); }).catch((e: ApiError) => { history.replaceState(null, '', '/portal/link-problem'); setError(e); }); }, [token, router, client]);
  if (!error) return <p role="status" className="py-24 text-center text-muted-foreground">Opening your secure portal…</p>;
  const [title, text, canAsk] = TEXT[error.code] ?? ['We could not open your portal', error.message, false];
  return <div className="mx-auto max-w-sm py-20 text-center"><h1 className="text-xl font-semibold">{title}</h1><p className="mt-2 text-muted-foreground">{text}</p>{canAsk && (asked ? <p role="status" className="mt-5 rounded-md bg-success/10 px-3 py-2 text-success">Your accounting firm has been told that you need a new link. It will arrive by email.</p> : <Button className="mt-5" onClick={() => void api.post('/portal/request-link', { token }).then(() => setAsked(true)).catch((e: ApiError) => setError(e))}>Ask for a new link</Button>)}</div>;
}
