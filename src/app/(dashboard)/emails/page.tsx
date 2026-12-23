import type { Metadata } from 'next';
import { EmailsPage } from '@/features/emails/emails-page';
export const metadata: Metadata = { title: 'Email History' };
export default function Page() { return <EmailsPage />; }
