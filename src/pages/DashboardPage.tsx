import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  MessageSquare,
  Sparkles,
  TrendingUp,
  Users,
  AlertCircle,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDate, getInitials, scoreColorClass } from '../lib/utils';
import { RadialScoreMeter } from '../components/ScoreMeter';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import type { CoachDashboardData, DashboardData, SeekerDashboardData } from '../types';

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardData>('/api/dashboard', {
        bypassSimulatedFailure: true,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="skeleton-shimmer h-32 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton-shimmer h-24 rounded-2xl" />
          ))}
        </div>
        <div className="skeleton-shimmer h-72 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="surface-card p-8 text-center">
        <AlertCircle className="mx-auto h-9 w-9 text-rose-500" aria-hidden="true" />
        <p className="mt-2 text-sm font-semibold text-slate-800">{error || 'Could not load dashboard'}</p>
        <button
          type="button"
          onClick={load}
          className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (data.role === 'COACH') {
    return <CoachDashboardView data={data} coachName={user?.name || 'Coach'} />;
  }

  return <SeekerDashboardView data={data} userName={user?.name || 'there'} />;
}

function SeekerDashboardView({
  data,
  userName,
}: {
  data: SeekerDashboardData;
  userName: string;
}) {
  const firstName = userName.replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] || 'there';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      {/* Hero Banner */}
      <section className="surface-card overflow-hidden p-6">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Job Seeker Readiness Hub
            </span>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="max-w-xl text-sm text-slate-600">
              Track your structured interview progress, sharpen STAR stories with exact quoted evidence, and start a fresh tailored drill in seconds.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <Link
                to="/setup"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Quick-Start Practice
              </Link>
              <Link
                to="/history"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Review History
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <RadialScoreMeter
            score={data.stats.readinessScore > 0 ? data.stats.readinessScore : null}
            size={132}
            label="Overall Readiness"
          />
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: 'Total Sessions',
            value: data.stats.totalSessions,
            icon: TrendingUp,
            accent: 'text-indigo-600 bg-indigo-50',
          },
          {
            label: 'Completed Reviews',
            value: data.stats.completedSessions,
            icon: CheckCircle2,
            accent: 'text-emerald-600 bg-emerald-50',
          },
          {
            label: 'Answers Evaluated',
            value: data.stats.answeredQuestions,
            icon: ClipboardCheck,
            accent: 'text-slate-700 bg-slate-100',
          },
          {
            label: 'Bookmarked Prompts',
            value: data.stats.bookmarkedQuestions,
            icon: Bookmark,
            accent: 'text-amber-600 bg-amber-50',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-card surface-card-hover p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
              <span className={`rounded-lg p-1.5 ${kpi.accent}`}>
                <kpi.icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="font-display mt-2 text-2xl font-extrabold text-slate-900">{kpi.value}</p>
          </div>
        ))}
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="surface-card p-5 lg:col-span-7">
          <h2 className="font-display text-base font-bold text-slate-900">Score Trend Over Time</h2>
          <p className="text-xs text-slate-500">Weighted HR/ATS rubric score (0–100) across evaluated sessions.</p>
          <div className="mt-4 h-60 w-full">
            {data.progressTrend.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Complete your first evaluated answer to unlock trend analytics.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.progressTrend}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#e2e8f0',
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke="#4f46e5"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#scoreGrad)"
                    name="Rubric Score"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="surface-card p-5 lg:col-span-5">
          <h2 className="font-display text-base font-bold text-slate-900">Rubric Breakdown</h2>
          <p className="text-xs text-slate-500">Average score per competency (1–5 scale).</p>
          <div className="mt-4 h-60 w-full">
            {data.criteriaBreakdown.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Evaluated feedback criteria will appear here.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.criteriaBreakdown} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" domain={[0, 5]} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    type="category"
                    dataKey="criterionName"
                    width={118}
                    tick={{ fontSize: 11, fill: '#334155' }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#e2e8f0',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="avgScore" fill="#4f46e5" radius={[0, 6, 6, 0]} name="Avg Score / 5" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Recent Sessions */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">Recent Practice Sessions</h2>
          <Link to="/history" className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">
            View all sessions →
          </Link>
        </div>

        {data.recentSessions.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="Start your first interview simulation"
            description="Configure a target role, seniority level, and focus area to generate tailored questions."
            action={
              <Link
                to="/setup"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                New Practice Session
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.recentSessions.map((s) => (
              <Link
                key={s.id}
                to={`/session/${s.id}`}
                className="surface-card surface-card-hover flex items-center justify-between gap-4 p-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-sm font-bold text-slate-900">{s.roleTitle}</h3>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {s.difficulty} · {s.focusArea} · Updated {formatDate(s.updatedAt)}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className={`font-display text-xl font-extrabold ${scoreColorClass(s.overallScore)}`}>
                    {s.overallScore === null ? '—' : s.overallScore}
                  </p>
                  <p className="text-[10px] font-medium text-slate-400">Score</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </motion.div>
  );
}

function CoachDashboardView({
  data,
  coachName,
}: {
  data: CoachDashboardData;
  coachName: string;
}) {
  const firstName = coachName.replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] || 'Coach';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <section className="surface-card flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Practice Coach Workbench
          </span>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Hello, {firstName}
          </h1>
          <p className="text-sm text-slate-600">
            Review only your assigned candidates&rsquo; sessions, audit quoted rubric evidence, and leave structured coaching notes.
          </p>
        </div>

        <Link
          to="/candidates"
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
        >
          Manage Candidates
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Assigned Candidates', value: data.stats.assignedCandidates, icon: Users, accent: 'text-indigo-600 bg-indigo-50' },
          { label: 'Pending Reviews', value: data.stats.pendingReviews, icon: ClipboardCheck, accent: 'text-amber-600 bg-amber-50' },
          { label: 'Coach Notes Added', value: data.stats.totalCoachNotes, icon: MessageSquare, accent: 'text-emerald-600 bg-emerald-50' },
          { label: 'Avg Candidate Score', value: data.stats.avgCandidateScore || '—', icon: TrendingUp, accent: 'text-slate-700 bg-slate-100' },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-card surface-card-hover p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
              <span className={`rounded-lg p-1.5 ${kpi.accent}`}>
                <kpi.icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="font-display mt-2 text-2xl font-extrabold text-slate-900">{kpi.value}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="surface-card p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900">Review Queue</h2>
            <Link to="/history" className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">
              Filter all sessions →
            </Link>
          </div>

          <div className="mt-4 space-y-2.5">
            {data.reviewQueue.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No candidate sessions assigned yet.</p>
            ) : (
              data.reviewQueue.map((item) => (
                <Link
                  key={item.id}
                  to={`/session/${item.id}`}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50/30"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{item.ownerName}</span>
                      <StatusBadge status={item.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {item.roleTitle} · {item.difficulty} · {item.focusArea}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-display text-lg font-extrabold ${scoreColorClass(item.overallScore)}`}>
                      {item.overallScore === null ? '—' : item.overallScore}
                    </p>
                    <p className="text-[10px] text-slate-400">{formatDate(item.updatedAt)}</p>
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>

        <section className="surface-card p-5 lg:col-span-5">
          <h2 className="font-display text-base font-bold text-slate-900">Assigned Candidates</h2>
          <div className="mt-4 space-y-3">
            {data.candidates.map((c) => (
              <Link
                key={c.id}
                to={`/history?ownerId=${c.id}`}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-emerald-300 hover:bg-emerald-50/30"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
                  {getInitials(c.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{c.name}</p>
                  <p className="truncate text-xs text-slate-500">{c.headline}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                    {c.sessionCount} sessions · Avg {c.avgScore ?? '—'}
                    {c.pendingReviewCount > 0 ? ` · ${c.pendingReviewCount} pending` : ''}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </motion.div>
  );
}
