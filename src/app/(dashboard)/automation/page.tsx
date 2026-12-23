import type { Metadata } from 'next';
import { AutomationPage } from '@/features/automation/automation-page';
export const metadata: Metadata = { title: 'Automation History' };
export default function Page() { return <AutomationPage />; }
