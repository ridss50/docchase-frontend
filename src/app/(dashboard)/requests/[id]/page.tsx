import type { Metadata } from 'next';
import { RequestDetailPage } from '@/features/requests/request-detail';
export const metadata: Metadata = { title: 'Request' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <RequestDetailPage id={(await params).id} />; }
