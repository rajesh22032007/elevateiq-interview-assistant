import { motion } from 'framer-motion';
import { cn, scoreBarBg, scoreColorClass } from '../lib/utils';

export function RadialScoreMeter({
  score,
  size = 128,
  label = 'Readiness Score',
}: {
  score: number | null;
  size?: number;
  label?: string;
}) {
  const value = score ?? 0;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;

  const strokeColor =
    score === null
      ? '#cbd5e1'
      : value >= 82
      ? '#10b981'
      : value >= 65
      ? '#4f46e5'
      : value >= 50
      ? '#f59e0b'
      : '#e11d48';

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
            fill="none"
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn('font-display text-3xl font-extrabold', scoreColorClass(score))}>
            {score === null ? '—' : score}
          </span>
          <span className="text-[11px] font-medium text-slate-400">out of 100</span>
        </div>
      </div>
      {label && <span className="text-xs font-medium text-slate-600">{label}</span>}
    </div>
  );
}

export function CriterionScoreBar({
  name,
  score,
  maxScore = 5,
}: {
  name: string;
  score: number;
  maxScore?: number;
}) {
  const pct = Math.min(100, Math.max(0, (score / maxScore) * 100));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-800">{name}</span>
        <span className="font-bold text-slate-900">
          {score.toFixed(1)} <span className="font-normal text-slate-400">/ {maxScore}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${name} score`}
        aria-valuenow={score}
        aria-valuemin={0}
        aria-valuemax={maxScore}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          className={cn('h-full rounded-full', scoreBarBg(score))}
        />
      </div>
    </div>
  );
}
