import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Sparkles,
  History,
  Users,
  LogOut,
  WifiOff,
  Wifi,
  ShieldCheck,
  Briefcase,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  isSimulatedFailureEnabled,
  setSimulatedFailureEnabled,
} from '../lib/api';
import { cn, getInitials } from '../lib/utils';

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [simFailure, setSimFailure] = useState(isSimulatedFailureEnabled);

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      setSimFailure(Boolean(custom.detail));
    };
    window.addEventListener('elevateiq:sim-failure-changed', handler);
    return () => window.removeEventListener('elevateiq:sim-failure-changed', handler);
  }, []);

  const toggleSimFailure = () => {
    const next = !simFailure;
    setSimulatedFailureEnabled(next);
    setSimFailure(next);
    showToast(
      next
        ? 'Network failure simulation ON — drafts will still autosave locally.'
        : 'Network failure simulation OFF — server sync restored.',
      next ? 'info' : 'success'
    );
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems =
    user?.role === 'COACH'
      ? [
          { to: '/', label: 'Workbench', icon: LayoutDashboard },
          { to: '/candidates', label: 'Candidates', icon: Users },
          { to: '/history', label: 'Sessions', icon: History },
        ]
      : [
          { to: '/', label: 'Dashboard', icon: LayoutDashboard },
          { to: '/setup', label: 'New Practice', icon: Sparkles },
          { to: '/history', label: 'History', icon: History },
        ];

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900">
      {/* Top Global Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <NavLink to="/" className="flex items-center gap-2.5 focus:outline-none">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-slate-800 text-white shadow-sm">
                <Briefcase className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="leading-tight">
                <span className="font-display block text-base font-bold tracking-tight text-slate-900">
                  Elevate<span className="text-indigo-600">IQ</span>
                </span>
                <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                  Interview Coach &amp; ATS Rubric
                </span>
              </div>
            </NavLink>
            {user?.isFictional && (
              <span className="hidden items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 md:inline-flex">
                Sandbox Demo Data
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-medium text-emerald-800 lg:flex">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              Zero Protected-Trait Scoring
            </div>

            <button
              type="button"
              onClick={toggleSimFailure}
              aria-pressed={simFailure}
              aria-label="Toggle simulated network failure mode for resilience testing"
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                simFailure
                  ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              )}
              title="Simulate API failures to test optimistic draft preservation & retry recovery"
            >
              {simFailure ? (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Wifi className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {simFailure ? 'Offline Sim: ON' : 'Sim Failure'}
              </span>
            </button>

            <div className="hidden h-6 w-px bg-slate-200 sm:block" />

            <div className="flex items-center gap-2.5">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700"
                aria-hidden="true"
              >
                {user ? getInitials(user.name) : '?'}
              </div>
              <div className="hidden text-left leading-tight md:block">
                <p className="text-xs font-semibold text-slate-900">{user?.name}</p>
                <p className="text-[11px] font-medium text-slate-500">
                  {user?.role === 'COACH' ? 'Practice Coach' : 'Job Seeker'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="rounded-lg border border-transparent p-1.5 text-slate-500 transition hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Non-blocking banner when network simulation is active */}
        {simFailure && (
          <div
            role="alert"
            className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-center text-xs font-medium text-rose-800"
          >
            Simulated network failure mode is active. Write requests will fail so you can verify draft preservation and retry buttons.{' '}
            <button
              type="button"
              onClick={toggleSimFailure}
              className="ml-1 font-semibold underline hover:text-rose-950"
            >
              Restore connection
            </button>
          </div>
        )}
      </header>

      {/* Main Content Shell with Sidebar */}
      <div className="mx-auto flex max-w-7xl gap-6 px-4 pt-6 pb-24 sm:px-6 md:pb-10 lg:px-8">
        {/* Desktop Persistent Sidebar */}
        <aside
          aria-label="Primary navigation"
          className="hidden w-60 shrink-0 md:block"
        >
          <div className="sticky top-24 space-y-4">
            <div className="surface-card p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-indigo-700 text-sm font-bold text-white shadow-sm">
                  {user ? getInitials(user.name) : '?'}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{user?.name}</p>
                  <span className="mt-0.5 inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                    {user?.role === 'COACH' ? 'Practice Coach' : 'Job Seeker'}
                  </span>
                </div>
              </div>
              {user?.headline && (
                <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
                  {user.headline}
                </p>
              )}
            </div>

            <nav className="surface-card p-2">
              <ul className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
                            isActive
                              ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="rounded-2xl border border-slate-200/80 bg-gradient-to-br from-slate-900 to-indigo-950 p-4 text-white shadow-sm">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-200">
                <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                Evidence &amp; Fairness Lock
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Every rubric score cites an exact verbatim snippet from the answer and excludes all protected traits.
              </p>
            </div>
          </div>
        </aside>

        {/* Main View */}
        <main className="min-w-0 flex-1">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      >
        <ul className="flex h-16 items-center justify-around px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to} className="flex-1">
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition',
                      isActive ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-800'
                    )
                  }
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
