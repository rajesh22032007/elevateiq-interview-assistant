import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles,
  Upload,
  FileText,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  ArrowRight,
  Layers,
  Target,
  Sliders,
} from 'lucide-react';
import {
  ALLOWED_RESUME_EXTENSIONS,
  DIFFICULTY_LEVELS,
  FOCUS_AREAS,
  JOB_ROLES,
  MAX_RESUME_CONTEXT_LENGTH,
  MAX_RESUME_FILE_BYTES,
  type DifficultyLevel,
  type FocusArea,
} from '../../shared/constants';
import { apiRequest, ApiError } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { cn } from '../lib/utils';
import type { SessionDetail } from '../types';

const SETUP_DRAFT_KEY = 'elevateiq_setup_draft_v1';

interface SetupDraft {
  roleTitle: string;
  difficulty: DifficultyLevel;
  focusArea: FocusArea;
  resumeContext: string;
  questionCount: number;
}

const DEFAULT_DRAFT: SetupDraft = {
  roleTitle: 'Frontend Engineer',
  difficulty: 'Senior',
  focusArea: 'Technical',
  resumeContext: '',
  questionCount: 3,
};

function loadSetupDraft(): SetupDraft {
  try {
    const raw = localStorage.getItem(SETUP_DRAFT_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw) as Partial<SetupDraft>;
    return {
      roleTitle: parsed.roleTitle || DEFAULT_DRAFT.roleTitle,
      difficulty: DIFFICULTY_LEVELS.includes(parsed.difficulty as DifficultyLevel)
        ? (parsed.difficulty as DifficultyLevel)
        : DEFAULT_DRAFT.difficulty,
      focusArea: FOCUS_AREAS.includes(parsed.focusArea as FocusArea)
        ? (parsed.focusArea as FocusArea)
        : DEFAULT_DRAFT.focusArea,
      resumeContext: typeof parsed.resumeContext === 'string' ? parsed.resumeContext : '',
      questionCount:
        typeof parsed.questionCount === 'number' && parsed.questionCount >= 1 && parsed.questionCount <= 5
          ? parsed.questionCount
          : 3,
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}

export function SetupPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [draft, setDraft] = useState<SetupDraft>(loadSetupDraft);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  // Persist selections automatically across refreshes
  useEffect(() => {
    try {
      localStorage.setItem(SETUP_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota errors
    }
  }, [draft]);

  const handleFileImport = (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_RESUME_EXTENSIONS.includes(ext as (typeof ALLOWED_RESUME_EXTENSIONS)[number])) {
      setUploadError(
        `Unsupported file type "${ext}". Only plain text (${ALLOWED_RESUME_EXTENSIONS.join(', ')}) files are allowed.`
      );
      e.target.value = '';
      return;
    }

    if (file.size > MAX_RESUME_FILE_BYTES) {
      setUploadError(
        `File exceeds maximum size of ${Math.round(MAX_RESUME_FILE_BYTES / 1024)} KB. Please trim or paste key highlights instead.`
      );
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '').slice(0, MAX_RESUME_CONTEXT_LENGTH);
      setDraft((prev) => ({ ...prev, resumeContext: content }));
      setUploadedFileName(file.name);
      showToast(`Imported resume context from ${file.name}`, 'success');
    };
    reader.onerror = () => {
      setUploadError('Could not read the selected file. Please paste the text directly.');
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const nextFieldErrors: Record<string, string> = {};
    if (!draft.roleTitle.trim() || draft.roleTitle.trim().length < 2) {
      nextFieldErrors.roleTitle = 'Please select or enter a target role title.';
    }
    if (draft.resumeContext.length > MAX_RESUME_CONTEXT_LENGTH) {
      nextFieldErrors.resumeContext = `Resume context must be under ${MAX_RESUME_CONTEXT_LENGTH.toLocaleString()} characters.`;
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ session: SessionDetail }>('/api/sessions', {
        method: 'POST',
        body: JSON.stringify(draft),
      });
      showToast('Tailored interview session created!', 'success');
      navigate(`/session/${res.session.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Could not start your session. Your selections are saved—please retry.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setDraft(DEFAULT_DRAFT);
    setUploadedFileName(null);
    setUploadError(null);
    setError(null);
    setFieldErrors({});
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Step 1 · Interview Configuration
          </span>
          <h1 className="font-display mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Configure Your Practice Session
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Selections auto-save as you edit. Questions and rubric context adapt to your role, seniority, and resume highlights.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Defaults
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={handleSubmit}
            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12" noValidate>
        <div className="space-y-6 lg:col-span-8">
          {/* Target Role */}
          <section className="surface-card p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Target className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <h2>Target Job Role</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">Pick a curated role track or enter a custom title.</p>

            <div className="mt-4 flex flex-wrap gap-2">
              {JOB_ROLES.map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, roleTitle: role }))}
                  aria-pressed={draft.roleTitle === role}
                  className={cn(
                    'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition',
                    draft.roleTitle === role
                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40'
                  )}
                >
                  {role}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <label htmlFor="custom-role" className="block text-xs font-semibold text-slate-700">
                Selected / Custom Role Title
              </label>
              <input
                id="custom-role"
                type="text"
                value={draft.roleTitle}
                onChange={(e) => setDraft((prev) => ({ ...prev, roleTitle: e.target.value }))}
                placeholder="e.g., Staff Frontend Engineer"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
              {fieldErrors.roleTitle && (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.roleTitle}</p>
              )}
            </div>
          </section>

          {/* Seniority & Focus */}
          <section className="surface-card grid grid-cols-1 gap-6 p-5 sm:grid-cols-2 sm:p-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Layers className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <h2>Seniority / Difficulty</h2>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {DIFFICULTY_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, difficulty: level }))}
                    aria-pressed={draft.difficulty === level}
                    className={cn(
                      'rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition',
                      draft.difficulty === level
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-600/20'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-200'
                    )}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Sliders className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <h2>Interview Focus</h2>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {FOCUS_AREAS.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, focusArea: area }))}
                    aria-pressed={draft.focusArea === area}
                    className={cn(
                      'rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition',
                      draft.focusArea === area
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-600/20'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-200'
                    )}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Resume / Portfolio Context */}
          <section className="surface-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <FileText className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <h2>Resume or Portfolio Context</h2>
                  <span className="text-xs font-normal text-slate-400">(optional)</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Paste key projects, metrics, or skills so questions weave in your real background.
                </p>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50">
                <Upload className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                Import .txt / .md
                <input
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  onChange={handleFileImport}
                  className="sr-only"
                />
              </label>
            </div>

            {uploadError && (
              <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {uploadError}
              </p>
            )}
            {uploadedFileName && !uploadError && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Loaded: {uploadedFileName}
              </p>
            )}

            <textarea
              id="resume-context"
              aria-label="Resume or portfolio context"
              rows={5}
              value={draft.resumeContext}
              onChange={(e) => setDraft((prev) => ({ ...prev, resumeContext: e.target.value }))}
              placeholder="Example: Built a React + TypeScript analytics dashboard serving 50k rows, reduced INP by 82%, collaborated with Product & Platform teams on Redis caching..."
              className="mt-3 w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs">
              <span className="text-slate-400">
                Protected traits are never used in question generation or scoring.
              </span>
              <span
                className={cn(
                  'font-medium tabular-nums',
                  draft.resumeContext.length > MAX_RESUME_CONTEXT_LENGTH * 0.9
                    ? 'text-rose-600'
                    : 'text-slate-500'
                )}
              >
                {draft.resumeContext.length.toLocaleString()} / {MAX_RESUME_CONTEXT_LENGTH.toLocaleString()}
              </span>
            </div>
            {fieldErrors.resumeContext && (
              <p className="mt-1 text-xs text-rose-600">{fieldErrors.resumeContext}</p>
            )}
          </section>
        </div>

        {/* Sticky Summary Sidebar */}
        <div className="lg:col-span-4">
          <div className="surface-card sticky top-24 space-y-5 p-5 sm:p-6">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">Session Blueprint</h2>
              <p className="mt-0.5 text-xs text-slate-500">Auto-saved locally until launched.</p>
            </div>

            <dl className="space-y-3 border-y border-slate-100 py-4 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Role</dt>
                <dd className="max-w-[60%] truncate font-semibold text-slate-900">{draft.roleTitle || '—'}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Difficulty</dt>
                <dd className="font-semibold text-slate-900">{draft.difficulty}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Focus</dt>
                <dd className="font-semibold text-indigo-700">{draft.focusArea}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Context Attached</dt>
                <dd className="font-semibold text-slate-900">
                  {draft.resumeContext.trim().length > 0 ? 'Yes' : 'None'}
                </dd>
              </div>
            </dl>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="question-count" className="font-semibold text-slate-700">
                  Initial Questions
                </label>
                <span className="font-bold text-indigo-700">{draft.questionCount}</span>
              </div>
              <input
                id="question-count"
                type="range"
                min={1}
                max={5}
                value={draft.questionCount}
                onChange={(e) => setDraft((prev) => ({ ...prev, questionCount: Number(e.target.value) }))}
                className="mt-2 w-full accent-indigo-600"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Each submitted answer also generates 1–2 contextual follow-up questions automatically.
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{submitting ? 'Generating Questions...' : 'Generate Interview Session'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </form>
    </motion.div>
  );
}
