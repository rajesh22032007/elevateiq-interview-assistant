import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Search,
  Filter,
  ArrowRight,
  RotateCcw,
  History as HistoryIcon,
  MessageSquare,
  AlertCircle,
  Sparkles,
  CornerDownRight,
  ShieldCheck,
} from 'lucide-react';
import {
  DIFFICULTY_LEVELS,
  JOB_ROLES,
  SESSION_STATUSES,
  STATUS_LABELS,
} from '../../shared/constants';
import { apiRequest, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatDateTime, scoreColorClass } from '../lib/utils';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import { EvidenceFeedbackCard } from '../components/EvidenceBadge';
import type { SessionDetail, SessionSummary } from '../types';

export function HistoryPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [role, setRole] = useState(searchParams.get('role') || '');
  const [difficulty, setDifficulty] = useState(searchParams.get('difficulty') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [dateFrom, setDateFrom] = useState(searchParams.get('dateFrom') || '');
  const [dateTo, setDateTo] = useState(searchParams.get('dateTo') || '');
  const [minScore, setMinScore] = useState(searchParams.get('minScore') || '');
  const [maxScore, setMaxScore] = useState(searchParams.get('maxScore') || '');
  const ownerId = searchParams.get('ownerId') || '';

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SessionDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (role) params.set('role', role);
    if (difficulty) params.set('difficulty', difficulty);
    if (status) params.set('status', status);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    if (minScore) params.set('minScore', minScore);
    if (maxScore) params.set('maxScore', maxScore);
    if (ownerId) params.set('ownerId', ownerId);

    try {
      const qs = params.toString();
      const res = await apiRequest<{ sessions: SessionSummary[] }>(
        `/api/sessions${qs ? `?${qs}` : ''}`,
        { bypassSimulatedFailure: true }
      );
      setSessions(res.sessions);
      if (res.sessions.length > 0 && !selectedId) {
        setSelectedId(res.sessions[0].id);
      } else if (res.sessions.length === 0) {
        setSelectedId(null);
        setDetail(null);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load session history.');
    } finally {
      setLoading(false);
    }
  }, [search, role, difficulty, status, dateFrom, dateTo, minScore, maxScore, ownerId, selectedId]);

  useEffect(() => {
    const t = window.setTimeout(fetchSessions, 200);
    return () => window.clearTimeout(t);
  }, [fetchSessions]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    setDetailLoading(true);
    apiRequest<{ session: SessionDetail }>(`/api/sessions/${selectedId}`, {
      bypassSimulatedFailure: true,
    })
      .then((res) => {
        if (active) setDetail(res.session);
      })
      .catch(() => {
        if (active) setDetail(null);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const resetFilters = () => {
    setSearch('');
    setRole('');
    setDifficulty('');
    setStatus('');
    setDateFrom('');
    setDateTo('');
    setMinScore('');
    setMaxScore('');
    setSearchParams({});
  };

  const hasFilters = Boolean(
    search || role || difficulty || status || dateFrom || dateTo || minScore || maxScore || ownerId
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {user?.role === 'COACH' ? 'Candidate Sessions' : 'Practice History'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Search, filter, and inspect full Q&amp;A threads, evidence-cited rubric breakdowns, and status timelines.
          </p>
        </div>

        {user?.role === 'SEEKER' && (
          <Link
            to="/setup"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            New Session
          </Link>
        )}
      </div>

      {/* Filters Panel */}
      <section className="surface-card space-y-4 p-4 sm:p-5" aria-label="Session filters">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search sessions by role, focus area, candidate, or prompt"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search role, competency, question, or candidate..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <select
            aria-label="Filter by role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Roles</option>
            {JOB_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Levels</option>
            {DIFFICULTY_LEVELS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            {SESSION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <input
            type="date"
            aria-label="Start date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
          />

          <input
            type="date"
            aria-label="End date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
          />

          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={0}
              max={100}
              aria-label="Minimum score"
              placeholder="Min"
              value={minScore}
              onChange={(e) => setMinScore(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
            />
            <span className="text-xs text-slate-400">–</span>
            <input
              type="number"
              min={0}
              max={100}
              aria-label="Maximum score"
              placeholder="Max"
              value={maxScore}
              onChange={(e) => setMaxScore(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={fetchSessions}
            className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton-shimmer h-20 rounded-2xl" />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={hasFilters ? Filter : HistoryIcon}
          title={hasFilters ? 'No sessions match your filters' : 'No practice sessions yet'}
          description={
            hasFilters
              ? 'Try widening your score range, clearing date filters, or searching another keyword.'
              : 'Launch a tailored interview session to start building your evidence-backed history.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
            ) : user?.role === 'SEEKER' ? (
              <Link
                to="/setup"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Start First Session
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Session List */}
          <div className="space-y-2.5 lg:col-span-5">
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedId(s.id)}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  selectedId === s.id
                    ? 'border-indigo-500 bg-white shadow-md ring-1 ring-indigo-500/20'
                    : 'border-slate-200 bg-white hover:border-indigo-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-bold text-slate-900">{s.roleTitle}</h2>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {s.difficulty} · {s.focusArea}
                      {user?.role === 'COACH' ? ` · ${s.ownerName}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      <span>{s.questionCount} Qs / {s.followUpCount} follow-ups</span>
                      <span>{s.answeredCount} evaluated</span>
                      {s.coachNoteCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <MessageSquare className="h-3 w-3" aria-hidden="true" />
                          {s.coachNoteCount}
                        </span>
                      )}
                      <span>{formatDate(s.createdAt)}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`font-display text-xl font-extrabold ${scoreColorClass(s.overallScore)}`}>
                      {s.overallScore === null ? '—' : s.overallScore}
                    </p>
                    <p className="text-[10px] text-slate-400">Score</p>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* Session Detail Preview Panel */}
          <div className="lg:col-span-7">
            <div className="surface-card sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto p-5 sm:p-6">
              {detailLoading ? (
                <div className="space-y-3">
                  <div className="skeleton-shimmer h-16 rounded-xl" />
                  <div className="skeleton-shimmer h-40 rounded-xl" />
                </div>
              ) : !detail ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  Select a session to inspect its full Q&amp;A thread and status timeline.
                </p>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-extrabold text-slate-900">
                          {detail.roleTitle}
                        </h3>
                        <StatusBadge status={detail.status} />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {detail.difficulty} · {detail.focusArea} · {detail.ownerName}
                      </p>
                    </div>
                    <Link
                      to={`/session/${detail.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
                    >
                      Open Workspace
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  {/* Q&A Thread */}
                  <div className="space-y-4">
                    <h4 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                      Q&amp;A Thread &amp; Evidence Breakdown
                    </h4>
                    {detail.questions.map((q) => (
                      <div
                        key={q.id}
                        className={`space-y-2.5 rounded-xl border p-4 ${
                          q.parentQuestionId
                            ? 'ml-4 border-indigo-100 bg-indigo-50/30'
                            : 'border-slate-200 bg-slate-50/40'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {q.parentQuestionId && (
                            <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" aria-hidden="true" />
                          )}
                          <div>
                            <span className="text-[10px] font-bold tracking-wide text-indigo-700 uppercase">
                              {q.category} · {q.competency}
                            </span>
                            <p className="mt-0.5 text-xs font-semibold text-slate-900">{q.prompt}</p>
                          </div>
                        </div>

                        {q.answer ? (
                          <div className="space-y-2.5">
                            <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700">
                              {q.answer.content}
                            </p>
                            {q.answer.evaluation && !q.answer.isDraft && (
                              <div className="space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                    Rubric Score: {q.answer.evaluation.overallScore}/100
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    {q.answer.mode} mode
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 gap-2">
                                  {q.answer.evaluation.feedback.slice(0, 3).map((fb) => (
                                    <EvidenceFeedbackCard key={fb.id} item={fb} />
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 italic">Not answered yet.</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Status Timeline */}
                  <div className="border-t border-slate-100 pt-4">
                    <h4 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                      Status Timeline
                    </h4>
                    <ol className="mt-3 space-y-2.5 border-l-2 border-slate-200 pl-3.5">
                      {detail.statusHistory.map((h) => (
                        <li key={h.id} className="relative text-xs">
                          <span className="absolute -left-[19px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-600" />
                          <span className="font-semibold text-slate-900">{STATUS_LABELS[h.toStatus]}</span>
                          <span className="ml-2 text-slate-500">{h.note}</span>
                          <p className="text-[10px] text-slate-400">
                            {h.changedByName} · {formatDateTime(h.changedAt)}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
