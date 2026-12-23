import { cn } from '@/lib/utils';
import { label } from '@/lib/format';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';
const TONES: Record<Tone, string> = {
  neutral: 'bg-muted text-slate-600 dark:text-muted-foreground', info: 'bg-info/10 text-info', success: 'bg-success/10 text-success', warning: 'bg-warning/10 text-warning', danger: 'bg-destructive/10 text-destructive', accent: 'bg-primary/10 text-link',
};
const MAP: Record<string, [Tone, string?]> = {
  draft: ['neutral'], sent: ['info'], viewed: ['info'], in_progress: ['accent'], submitted: ['warning'], under_review: ['warning'], changes_requested: ['danger'], completed: ['success'], cancelled: ['neutral'],
  pending: ['neutral'], uploaded: ['info'], approved: ['success'], rejected: ['danger'], not_applicable: ['neutral'],
  active: ['success'], inactive: ['neutral'], onboarding: ['info'], archived: ['neutral'], paused: ['warning'], stopped: ['neutral'],
  passed: ['success'], warning: ['warning'], failed: ['danger'], manual_review: ['warning', 'Check by eye'],
  scheduled: ['info'], queued: ['info'], skipped: ['neutral'], missed: ['warning'], succeeded: ['success'], running: ['info'],
  low: ['neutral'], normal: ['neutral'], high: ['warning'], urgent: ['danger'],
};
export const Tag = ({ tone = 'neutral', className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) => (
  <span className={cn('inline-flex h-5 items-center gap-1 rounded px-1.5 text-xs font-medium whitespace-nowrap', TONES[tone], className)}>{children}</span>
);
export const StatusBadge = ({ status, className }: { status: string; className?: string }) => {
  const [tone, text] = MAP[status] ?? ['neutral'];
  return <Tag tone={tone} className={className}><span className="size-1.5 rounded-full bg-current" aria-hidden />{text ?? label(status)}</Tag>;
};
export const Overdue = () => <Tag tone="danger">Overdue</Tag>;
