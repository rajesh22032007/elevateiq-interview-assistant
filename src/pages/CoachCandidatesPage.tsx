import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Search, Users, AlertCircle } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatDate, getInitials, scoreColorClass } from '../lib/utils';
import { EmptyState } from '../components/EmptyState';
import type { CandidateSummary } from '../types';

export function CoachCandidatesPage() {
  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'high'>('all');

  useEffect(() => {
    apiRequest<{ candidates: CandidateSummary[] }>('/api/candidates', {
      bypassSimulatedFailure: true,
    })
      .then((res) => setCandidates(res.candidates))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load candidates.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    return candidates.filter((c) => {
      const q = query.trim().toLowerCase();
      const matchesText =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.headline.toLowerCase().includes(q);
      const matchesFilter =
        filterMode === 'all' ||
        (filterMode === 'pending' && c.pendingReviewCount > 0) ||
        (filterMode === 'high' && (c.avgScore ?? 0) >= 80);
      return matchesText && matchesFilter;
    });
  }, [candidates, query, filterMode]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Assigned Candidates
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Scoped strictly by server-side authorization to job seekers assigned to your coaching roster.
        </p>
      </div>

      <div className="surface-card flex flex-wrap items-center gap-3 p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            aria-label="Filter candidates by name, email, or headline"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search assigned candidates..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'pending', label: 'Pending Review' },
            { id: 'high', label: 'Score 80+' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id as 'all' | 'pending' | 'high')}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                filterMode === tab.id
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div key={i} className="skeleton-shimmer h-36 rounded-2xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No candidates match your filter"
          description="Try clearing the search query or switching filter tabs."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((c) => (
            <div key={c.id} className="surface-card surface-card-hover flex flex-col justify-between p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-sm font-bold text-white">
                    {getInitials(c.name)}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900">{c.name}</h2>
                    <p className="text-xs text-slate-500">{c.email}</p>
                    <p className="mt-1 text-xs text-slate-600">{c.headline}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`font-display text-2xl font-extrabold ${scoreColorClass(c.avgScore)}`}>
                    {c.avgScore ?? '—'}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400 uppercase">Avg Score</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5 text-xs">
                <div className="flex items-center gap-3 text-slate-600">
                  <span>{c.sessionCount} sessions</span>
                  {c.pendingReviewCount > 0 && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200">
                      {c.pendingReviewCount} pending
                    </span>
                  )}
                  {c.lastActivityAt && (
                    <span className="text-slate-400">Active {formatDate(c.lastActivityAt)}</span>
                  )}
                </div>

                <Link
                  to={`/history?ownerId=${c.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  Review Sessions
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
