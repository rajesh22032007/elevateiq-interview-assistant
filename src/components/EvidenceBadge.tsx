import { Lightbulb, Quote, ShieldCheck } from 'lucide-react';
import { CriterionScoreBar } from './ScoreMeter';
import type { FeedbackItem } from '../types';

export function EvidenceFeedbackCard({ item }: { item: FeedbackItem }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-indigo-200">
      <CriterionScoreBar name={item.criterionName} score={item.score} />

      <div className="mt-3 rounded-lg border border-indigo-100 bg-indigo-50/55 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-indigo-800 uppercase">
            <Quote className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            Cited Evidence Quote
          </span>
          {item.isProtectedTraitFree && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Fairness Verified
            </span>
          )}
        </div>
        <blockquote className="mt-1.5 border-l-2 border-indigo-400 pl-2.5 text-xs leading-relaxed text-slate-700 italic">
          &ldquo;{item.evidenceQuote}&rdquo;
        </blockquote>
      </div>

      <div className="mt-2.5 flex items-start gap-2 text-xs leading-relaxed text-slate-600">
        <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
        <p>
          <span className="font-semibold text-slate-800">Actionable tip:</span> {item.actionableTip}
        </p>
      </div>
    </div>
  );
}
