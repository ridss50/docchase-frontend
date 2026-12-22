import { PortalExchange } from '@/features/portal/portal-exchange';
export default async function Page({ params }: { params: Promise<{ token: string }> }) { return <PortalExchange token={(await params).token} />; }
