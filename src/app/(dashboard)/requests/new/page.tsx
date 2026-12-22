import type { Metadata } from 'next';
import { RequestBuilder } from '@/features/requests/request-builder';
export const metadata: Metadata = { title: 'New request' };
export default function Page() { return <RequestBuilder />; }
