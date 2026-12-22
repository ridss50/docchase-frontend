import type { Metadata } from 'next';
import { ClientDetailPage } from '@/features/clients/client-detail';
export const metadata: Metadata = { title: 'Client' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <ClientDetailPage id={(await params).id} />; }
