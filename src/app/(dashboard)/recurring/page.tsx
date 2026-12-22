import type { Metadata } from 'next';
import { RecurringPage } from '@/features/automation/recurring-page';
export const metadata: Metadata = { title: 'Recurring requests' };
export default function Page() { return <RecurringPage />; }
