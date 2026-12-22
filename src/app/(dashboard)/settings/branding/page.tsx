import type { Metadata } from 'next';
import { BrandingPage } from '@/features/settings/organization-forms';
export const metadata: Metadata = { title: 'Branding' };
export default function Page() { return <BrandingPage />; }
