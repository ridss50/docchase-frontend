import type { Metadata } from 'next';
import { EmailTemplatesPage } from '@/features/automation/email-templates-page';
export const metadata: Metadata = { title: 'Email templates' };
export default function Page() { return <EmailTemplatesPage />; }
