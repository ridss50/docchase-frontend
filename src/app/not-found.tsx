import Link from 'next/link';
import { Button } from '@/components/ui/button';
export default function NotFound() {
  return <main className="grid min-h-dvh place-items-center p-6"><div className="text-center"><h1 className="text-xl font-semibold">This page does not exist</h1><p className="mt-1 text-muted-foreground">The address may be mistyped, or the record was removed.</p><Button asChild className="mt-4"><Link href="/dashboard">Go to dashboard</Link></Button></div></main>;
}
