import { STATUS_LABELS, type SessionStatus } from '../../shared/constants';
import { cn } from '../lib/utils';

const STATUS_STYLES: Record<SessionStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  IN_PROGRESS: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  UNDER_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
};

export function StatusBadge({ status }: { status: SessionStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        STATUS_STYLES[status] || STATUS_STYLES.DRAFT
      )}
    >
      {STATUS_LABELS[status] || status}
    </span>
  );
}
