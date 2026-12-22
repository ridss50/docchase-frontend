'use client';
import { ErrorState } from '@/components/common/states';
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) { return <ErrorState error={new Error(error.message || 'Something went wrong on this page.')} retry={reset} />; }
