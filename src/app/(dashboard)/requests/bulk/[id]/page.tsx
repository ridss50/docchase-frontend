import type { Metadata } from 'next';
import { BulkProgress } from '@/features/requests/bulk-progress';
export const metadata: Metadata = { title: 'Bulk request' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <BulkProgress id={(await params).id} />; }
