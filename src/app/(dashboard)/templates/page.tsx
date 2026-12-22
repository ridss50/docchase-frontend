import type { Metadata } from 'next';
import { TemplatesPage } from '@/features/templates/templates-page';
export const metadata: Metadata = { title: 'Request templates' };
export default function Page() { return <TemplatesPage />; }
