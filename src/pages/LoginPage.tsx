import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Briefcase,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  UserCheck,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';
import type { UserRole } from '../../shared/constants';

export function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('SEEKER');
  const [headline, setHeadline] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError(null);
    setFieldErrors({});
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ email, name, password, role, headline });
      }
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6f9]">
      <div className="mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-center gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Left Value Proposition Panel */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="space-y-6 lg:col-span-6"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-slate-900 text-white shadow-md">
              <Briefcase className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
                Elevate<span className="text-indigo-600">IQ</span>
              </h1>
              <p className="text-xs font-medium text-slate-500">
                AI Interview Assistant &amp; Evidence-Based Rubric Evaluator
              </p>
            </div>
          </div>

          <h2 className="font-display text-3xl leading-tight font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Practice structured interviews with{' '}
            <span className="text-indigo-600">evidence-cited</span> coaching.
          </h2>

          <p className="max-w-xl text-base leading-relaxed text-slate-600">
            Designed for job seekers and career coaches. Simulate role-specific interviews via text or voice, receive structured HR/ATS rubric evaluations grounded strictly in your quoted words, and track readiness over time.
          </p>

          <ul className="space-y-3 text-sm text-slate-700">
            {[
              { icon: CheckCircle2, text: 'Every rubric score cites exact verbatim snippets from your answer' },
              { icon: ShieldCheck, text: 'Hard fairness guardrails: zero protected-trait scoring or bias' },
              { icon: Sparkles, text: 'Contextual follow-up probes plus resilient text & voice dictation' },
            ].map((item, idx) => (
              <li key={idx} className="flex items-center gap-2.5">
                <item.icon className="h-4.5 w-4.5 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{item.text}</span>
              </li>
            ))}
          </ul>

          {/* Fictional Demo Accounts Card */}
          <div className="surface-card p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-slate-500 uppercase">
              <UserCheck className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              Fictional Sandbox Accounts (Click to Autofill)
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => fillDemo('alex.seeker@demo.local', 'DemoPass123!')}
                className="group rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Job Seeker Demo</span>
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                    SEEKER
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-slate-600">alex.seeker@demo.local</p>
                <p className="font-mono text-[11px] text-slate-500">DemoPass123!</p>
              </button>

              <button
                type="button"
                onClick={() => fillDemo('priya.coach@demo.local', 'CoachPass123!')}
                className="group rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50/50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">Practice Coach Demo</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    COACH
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-slate-600">priya.coach@demo.local</p>
                <p className="font-mono text-[11px] text-slate-500">CoachPass123!</p>
              </button>
            </div>
          </div>
        </motion.div>

        {/* Right Auth Form */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06 }}
          className="lg:col-span-6 lg:pl-6"
        >
          <div className="surface-card mx-auto max-w-md p-6 sm:p-8">
            <div role="tablist" aria-label="Authentication mode" className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setFieldErrors({});
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setFieldErrors({});
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Create Account
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {mode === 'register' && (
                <>
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jordan Taylor"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                    {fieldErrors.name && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="auth-role" className="block text-xs font-semibold text-slate-700">
                      Account Role
                    </label>
                    <select
                      id="auth-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    >
                      <option value="SEEKER">Job Seeker — Practice &amp; evaluate answers</option>
                      <option value="COACH">Practice Coach — Review assigned candidates</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="auth-headline" className="block text-xs font-semibold text-slate-700">
                      Professional Headline <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      id="auth-headline"
                      type="text"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="e.g., Full-Stack Developer · React & Node.js"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Min 8 chars, upper, lower & number' : '••••••••'}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                />
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.password}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span>
                  {submitting
                    ? mode === 'login'
                      ? 'Signing in...'
                      : 'Creating account...'
                    : mode === 'login'
                    ? 'Sign in to ElevateIQ'
                    : 'Create Account'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>

            <p className="mt-4 text-center text-[11px] text-slate-400">
              All seeded demo records are clearly marked as fictional sandbox data and isolated from real accounts.
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
