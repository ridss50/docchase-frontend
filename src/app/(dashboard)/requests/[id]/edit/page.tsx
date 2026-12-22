import type { Metadata } from 'next';
import { EditRequest } from '@/features/requests/request-builder';
export const metadata: Metadata = { title: 'Edit request' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <EditRequest id={(await params).id} />; }
