import type { Metadata } from 'next';
import { TeamPage } from '@/features/settings/team-page';
export const metadata: Metadata = { title: 'Team members' };
export default function Page() { return <TeamPage />; }
