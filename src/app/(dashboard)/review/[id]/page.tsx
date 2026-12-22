import type { Metadata } from 'next';
import { ReviewScreen } from '@/features/reviews/review-screen';
export const metadata: Metadata = { title: 'Review document' };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <ReviewScreen id={(await params).id} />; }
