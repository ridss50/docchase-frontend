import type { Metadata } from 'next';
import { ActivityPage } from '@/features/settings/activity-page';
export const metadata: Metadata = { title: 'Activity logs' };
export default function Page() { return <ActivityPage />; }
