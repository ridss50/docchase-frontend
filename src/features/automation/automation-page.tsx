'use client';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/common/page';
import { Button } from '@/components/ui/button';
import { useSession } from '@/hooks/use-session';
import { cn } from '@/lib/utils';
import { historyPath, statusPath } from './automation-api';
import { AutomationHistory } from './automation-history';
import { AutomationPreviewButton } from './automation-preview';
import { AutomationStatusPanel } from './automation-status';

export function AutomationPage() {
  const { can } = useSession(); const client = useQueryClient(); const fetching = useIsFetching({ queryKey: [historyPath] }) + useIsFetching({ queryKey: [statusPath] }) > 0;
  if (!can('reminders.manage', 'automation.manage')) return <p className="py-10 text-center text-muted-foreground">You do not have permission to see automation history.</p>;
  return (
    <>
      <PageHeader title="Automation History" description="Automatic and manual reminders and recurring requests: what was planned, what happened and why." actions={<>
        {can('automation.manage') && <AutomationPreviewButton />}
        {can('settings.manage') && <Button variant="outline" asChild><Link href="/settings/organization#automation">Settings</Link></Button>}
        <Button variant="outline" disabled={fetching} onClick={() => { void client.invalidateQueries({ queryKey: [historyPath] }); void client.invalidateQueries({ queryKey: [statusPath] }); }}><RefreshCw className={cn(fetching && 'animate-spin')} />Refresh</Button>
      </>} />
      <div className="mb-4"><AutomationStatusPanel /></div>
      <AutomationHistory />
    </>
  );
}
