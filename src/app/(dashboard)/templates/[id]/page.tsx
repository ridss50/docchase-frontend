import type { Metadata } from 'next';
import { TemplateEditor } from '@/features/templates/template-editor';
export const metadata: Metadata = { title: 'Template' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <TemplateEditor id={(await params).id} />; }
