'use client';
import type { EmailType } from '@docchase/shared';
import type { EmailTemplate } from '@docchase/types';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ErrorState, Loading } from '@/components/common/states';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApi } from '@/hooks/use-api';
import { api, type ApiError } from '@/lib/api';

/**
 * The organization's current template, rendered by the backend with example values (contract §8).
 * The HTML is shown in a sandboxed iframe with no scripts and no same-origin access; it is never
 * inserted into the page. The example link inside it is not a working portal link.
 */
export function EmailPreviewDialog({ type, open, onOpenChange, recipients }: { type: EmailType; open: boolean; onOpenChange: (o: boolean) => void; recipients?: ReactNode }) {
  const templates = useApi<EmailTemplate[]>(open ? '/email-templates' : null); const t = templates.data?.find((x) => x.type === type);
  const preview = useQuery<{ subject: string; html: string }, ApiError>({ queryKey: ['email-preview', type, t?.subject, t?.body], enabled: open && !!t, retry: false, staleTime: 60_000, queryFn: () => api.post('/email-templates/' + type + '/preview', { subject: t!.subject, body: t!.body }) });
  const error = templates.error ?? preview.error;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-2xl">
        <DialogHeader><DialogTitle>Email preview</DialogTitle><DialogDescription>Your current template with example values. When the request is sent, DocChase fills in its documents, due date and a secure link for each contact.</DialogDescription></DialogHeader>
        {error ? <ErrorState error={error} retry={() => { void templates.refetch(); void preview.refetch(); }} /> : !preview.data ? <Loading rows={4} /> : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <dl className="grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1 text-sm">{recipients && <><dt className="text-muted-foreground">To</dt><dd className="min-w-0">{recipients}</dd></>}<dt className="text-muted-foreground">Subject</dt><dd className="min-w-0 font-medium">{preview.data.subject}</dd></dl>
            <iframe title="Email preview" sandbox="" srcDoc={preview.data.html} className="h-[55dvh] w-full flex-1 rounded-md border bg-white" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
