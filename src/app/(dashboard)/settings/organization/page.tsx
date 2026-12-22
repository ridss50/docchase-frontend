import type { Metadata } from 'next';
import { OrganizationSettingsPage } from '@/features/settings/organization-forms';
export const metadata: Metadata = { title: 'Organization settings' };
export default function Page() { return <OrganizationSettingsPage />; }
