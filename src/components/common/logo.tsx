import { cn } from '@/lib/utils';
export const Logo = ({ className, compact = false }: { className?: string; compact?: boolean }) => (
  <span className={cn('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
    <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden><rect width="32" height="32" rx="7" fill="#4F46E5" /><path d="M9 7h9l5 5v13H9z" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" /><path d="m12.5 17.5 2.7 2.7 4.8-5" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    <span className={compact ? 'sr-only' : 'text-base'}>DocChase</span>
  </span>
);
