import type { Metadata } from 'next';
import { RemindersPage } from '@/features/automation/reminders-page';
export const metadata: Metadata = { title: 'Reminders' };
export default function Page() { return <RemindersPage />; }
