import type { Metadata } from 'next';
import { VerifyEmail } from '@/features/authentication/auth-forms';
export const metadata: Metadata = { title: 'Verify email' };
export default function Page() { return <VerifyEmail />; }
