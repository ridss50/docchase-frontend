import type { Metadata } from 'next';
import { AcceptInvitation } from '@/features/authentication/auth-forms';
export const metadata: Metadata = { title: 'Accept invitation' };
export default function Page() { return <AcceptInvitation />; }
