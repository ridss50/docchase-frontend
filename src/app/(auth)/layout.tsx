import { Suspense, type ReactNode } from 'react';
import { Logo } from '@/components/common/logo';
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <main className="grid min-h-dvh place-items-center px-4 py-10"><div className="w-full max-w-sm"><Logo className="mb-8" /><Suspense>{children}</Suspense></div></main>;
}
