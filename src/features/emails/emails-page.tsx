'use client';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { LayoutTemplate, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { emailsPath } from './email-api';
import { EmailHistory, EmailSummary } from './email-history';

export function EmailsPage() {
  const client = useQueryClient(); const fetching = useIsFetching({ queryKey: [emailsPath] }) > 0;
  return (
    <>
      <PageHeader title="Email History" description="Track email delivery, manage client communication and follow up on document requests." actions={<>
        <Button variant="outline" asChild><Link href="/email-templates"><LayoutTemplate />Templates</Link></Button>
        <Button variant="outline" disabled={fetching} onClick={() => void client.invalidateQueries({ queryKey: [emailsPath] })}><RefreshCw className={cn(fetching && 'animate-spin')} />Refresh</Button>
      </>} />
      <EmailSummary />
      <EmailHistory />
    </>
  );
}
