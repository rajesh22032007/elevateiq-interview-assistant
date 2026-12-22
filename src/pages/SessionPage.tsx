import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Bookmark,
  RefreshCw,
  Mic,
  MicOff,
  Send,
  Save,
  Clock,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  MessageSquarePlus,
  CornerDownRight,
  Bold,
  List,
  Sparkles,
  Plus,
  History,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import {
  MAX_ANSWER_LENGTH,
  MIN_ANSWER_SUBMIT_LENGTH,
  STATUS_LABELS,
  type AnswerMode,
  type SessionStatus,
} from '../../shared/constants';
import {
  apiRequest,
  ApiError,
  clearLocalDraft,
  loadLocalDraft,
  saveLocalDraft,
} from '../lib/api';
import { createSpeechController, type SpeechFallbackInfo } from '../lib/speech';
import {
  cn,
  countWords,
  estimateSpeakingSeconds,
  formatDateTime,
  formatDuration,
} from '../lib/utils';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusBadge } from '../components/StatusBadge';
import { RadialScoreMeter } from '../components/ScoreMeter';
import { EvidenceFeedbackCard } from '../components/EvidenceBadge';
import { WaveformVisualizer } from '../components/WaveformVisualizer';
import { QuestionSkeleton } from '../components/QuestionSkeleton';
import type { Answer, CoachNote, Question, SessionDetail } from '../types';

export function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [generatingMore, setGeneratingMore] = useState(false);

  // Answer editor state for currently selected question
  const [editorText, setEditorText] = useState('');
  const [answerMode, setAnswerMode] = useState<AnswerMode>('TEXT');
  const [transcriptConfidence, setTranscriptConfidence] = useState<number | null>(null);
  const [interimText, setInterimText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechFallback, setSpeechFallback] = useState<SpeechFallbackInfo | null>(null);

  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'local-only'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);

  // Coach note state
  const [coachNoteInput, setCoachNoteInput] = useState('');
  const [postingNote, setPostingNote] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const speechCtrlRef = useRef<ReturnType<typeof createSpeechController> | null>(null);
  const autosaveTimerRef = useRef<number | null>(null);

  const isOwnerSeeker = user?.role === 'SEEKER' && session?.ownerId === user.id;
  const isCoachViewer = user?.role === 'COACH';

  const loadSession = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<{ session: SessionDetail }>(`/api/sessions/${id}`, {
        bypassSimulatedFailure: true,
      });
      setSession(res.session);
      setActiveQuestionId((prev) =>
        prev && res.session.questions.some((q) => q.id === prev)
          ? prev
          : res.session.questions[0]?.id || null
      );
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'Unable to load session.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const activeQuestion = useMemo(
    () => session?.questions.find((q) => q.id === activeQuestionId) || null,
    [session, activeQuestionId]
  );

  // Stop speech recognition when switching questions or unmounting
  useEffect(() => {
    return () => {
      speechCtrlRef.current?.stop();
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  // Hydrate editor whenever active question changes
  useEffect(() => {
    speechCtrlRef.current?.stop();
    setIsListening(false);
    setInterimText('');
    setActionError(null);
    setSpeechFallback(null);

    if (!activeQuestion) return;

    const localDraft = loadLocalDraft(activeQuestion.id);
    if (localDraft && localDraft.pendingSync && localDraft.content.length > 0) {
      setEditorText(localDraft.content);
      setAnswerMode(localDraft.mode);
      setTranscriptConfidence(localDraft.transcriptConfidence);
      setSaveState('local-only');
    } else if (activeQuestion.answer) {
      setEditorText(activeQuestion.answer.content);
      setAnswerMode(activeQuestion.answer.mode);
      setTranscriptConfidence(activeQuestion.answer.transcriptConfidence);
      setSaveState('saved');
    } else {
      setEditorText(localDraft?.content || '');
      setAnswerMode(localDraft?.mode || 'TEXT');
      setTranscriptConfidence(localDraft?.transcriptConfidence ?? null);
      setSaveState('idle');
    }
  }, [activeQuestion?.id]);

  const persistDraftToServer = useCallback(
    async (questionId: string, content: string, mode: AnswerMode, confidence: number | null) => {
      if (!isOwnerSeeker) return;
      saveLocalDraft(questionId, {
        content,
        mode,
        transcriptConfidence: confidence,
        savedAt: new Date().toISOString(),
        pendingSync: true,
      });

      setSaveState('saving');
      try {
        await apiRequest<{ answer: Answer }>(`/api/questions/${questionId}/draft`, {
          method: 'PUT',
          body: JSON.stringify({ content, mode, transcriptConfidence: confidence }),
        });
        saveLocalDraft(questionId, {
          content,
          mode,
          transcriptConfidence: confidence,
          savedAt: new Date().toISOString(),
          pendingSync: false,
        });
        setSaveState('saved');
      } catch {
        // Optimistic preservation: keep local draft safely!
        setSaveState('local-only');
      }
    },
    [isOwnerSeeker]
  );

  // Debounced autosave
  const handleEditorChange = (nextText: string, modeOverride?: AnswerMode) => {
    setEditorText(nextText);
    const mode = modeOverride || answerMode;
    if (modeOverride) setAnswerMode(modeOverride);
    if (!activeQuestion || !isOwnerSeeker) return;

    saveLocalDraft(activeQuestion.id, {
      content: nextText,
      mode,
      transcriptConfidence,
      savedAt: new Date().toISOString(),
      pendingSync: true,
    });
    setSaveState('saving');

    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      persistDraftToServer(activeQuestion.id, nextText, mode, transcriptConfidence);
    }, 900);
  };

  const toggleVoiceInput = () => {
    if (!isOwnerSeeker) return;
    if (isListening) {
      speechCtrlRef.current?.stop();
      setIsListening(false);
      setInterimText('');
      return;
    }

    setSpeechFallback(null);
    const ctrl = createSpeechController({
      onTranscript: (finalChunk, interim, confidence) => {
        setInterimText(interim);
        if (confidence !== null) setTranscriptConfidence(confidence);
        if (finalChunk) {
          setAnswerMode('SPEECH');
          setEditorText((prev) => {
            const next = prev ? `${prev.trimEnd()} ${finalChunk}` : finalChunk;
            if (activeQuestion) {
              saveLocalDraft(activeQuestion.id, {
                content: next,
                mode: 'SPEECH',
                transcriptConfidence: confidence ?? transcriptConfidence,
                savedAt: new Date().toISOString(),
                pendingSync: true,
              });
              if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
              autosaveTimerRef.current = window.setTimeout(() => {
                persistDraftToServer(activeQuestion.id, next, 'SPEECH', confidence ?? transcriptConfidence);
              }, 900);
            }
            return next;
          });
        }
      },
      onFallback: (info) => {
        setSpeechFallback(info);
        setIsListening(false);
        setInterimText('');
        // Graceful fallback back to text mode while preserving all typed/transcribed text!
        setAnswerMode('TEXT');
      },
      onStateChange: (listening) => setIsListening(listening),
    });

    speechCtrlRef.current = ctrl;
    ctrl.start();
  };

  const insertFormatting = (prefix: string, suffix = '') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = editorText.slice(start, end);
    const next = editorText.slice(0, start) + prefix + selected + suffix + editorText.slice(end);
    handleEditorChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, end + prefix.length);
    });
  };

  const handleSubmitAnswer = async () => {
    if (!activeQuestion || !isOwnerSeeker) return;
    setActionError(null);

    if (editorText.trim().length < MIN_ANSWER_SUBMIT_LENGTH) {
      setActionError(
        `Please enter at least ${MIN_ANSWER_SUBMIT_LENGTH} characters so the rubric can cite concrete evidence.`
      );
      return;
    }

    if (isListening) {
      speechCtrlRef.current?.stop();
      setIsListening(false);
      setInterimText('');
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        answer: Answer;
        followUps: Question[];
        sessionOverallScore: number | null;
      }>(`/api/questions/${activeQuestion.id}/answer`, {
        method: 'POST',
        body: JSON.stringify({
          content: editorText.trim(),
          mode: answerMode,
          transcriptConfidence,
        }),
      });

      clearLocalDraft(activeQuestion.id);
      setSaveState('saved');

      setSession((prev) => {
        if (!prev) return prev;
        const updatedQuestions = prev.questions.map((q) =>
          q.id === activeQuestion.id ? { ...q, answer: res.answer } : q
        );
        const existingIds = new Set(updatedQuestions.map((q) => q.id));
        const newFollowUps = (res.followUps || []).filter((fq) => !existingIds.has(fq.id));
        return {
          ...prev,
          overallScore: res.sessionOverallScore,
          questions: [...updatedQuestions, ...newFollowUps].sort((a, b) => a.orderIndex - b.orderIndex),
        };
      });

      showToast(
        res.followUps.length > 0
          ? `Answer evaluated (${res.answer.evaluation?.overallScore}/100) + ${res.followUps.length} follow-up probe(s) generated!`
          : `Answer evaluated (${res.answer.evaluation?.overallScore}/100)!`,
        'success'
      );
    } catch (err) {
      // Preserve draft locally so user never loses work!
      saveLocalDraft(activeQuestion.id, {
        content: editorText,
        mode: answerMode,
        transcriptConfidence,
        savedAt: new Date().toISOString(),
        pendingSync: true,
      });
      setSaveState('local-only');
      setActionError(
        err instanceof ApiError
          ? err.message
          : 'Evaluation request failed. Your answer draft is safely preserved—please retry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleBookmark = async (question: Question) => {
    if (!isOwnerSeeker) return;
    try {
      const next = !question.isBookmarked;
      await apiRequest(`/api/questions/${question.id}/bookmark`, {
        method: 'PATCH',
        body: JSON.stringify({ isBookmarked: next }),
      });
      setSession((prev) =>
        prev
          ? {
              ...prev,
              questions: prev.questions.map((q) =>
                q.id === question.id ? { ...q, isBookmarked: next } : q
              ),
            }
          : prev
      );
      showToast(next ? 'Question bookmarked.' : 'Bookmark removed.', 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not update bookmark.', 'error');
    }
  };

  const handleRegenerate = async (question: Question) => {
    if (!isOwnerSeeker) return;
    setRegeneratingId(question.id);
    setActionError(null);
    try {
      const res = await apiRequest<{ question: Question }>(`/api/questions/${question.id}/regenerate`, {
        method: 'POST',
      });
      setSession((prev) =>
        prev
          ? {
              ...prev,
              questions: prev.questions.map((q) =>
                q.id === question.id ? { ...q, ...res.question } : q
              ),
            }
          : prev
      );
      showToast('Question regenerated with fresh context.', 'success');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not regenerate question.');
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleGenerateMore = async () => {
    if (!session || !isOwnerSeeker) return;
    setGeneratingMore(true);
    try {
      const res = await apiRequest<{ questions: Question[] }>(
        `/api/sessions/${session.id}/questions/generate`,
        {
          method: 'POST',
          body: JSON.stringify({ count: 2 }),
        }
      );
      setSession((prev) =>
        prev ? { ...prev, questions: [...prev.questions, ...res.questions] } : prev
      );
      if (res.questions[0]) setActiveQuestionId(res.questions[0].id);
      showToast(`Added ${res.questions.length} tailored questions.`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not generate more questions.', 'error');
    } finally {
      setGeneratingMore(false);
    }
  };

  const handleStatusChange = async (nextStatus: SessionStatus, note = '') => {
    if (!session) return;
    try {
      const res = await apiRequest<{ session: SessionDetail }>(`/api/sessions/${session.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, note }),
      });
      setSession(res.session);
      showToast(`Session marked as ${STATUS_LABELS[nextStatus]}.`, 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not update session status.', 'error');
    }
  };

  const handlePostCoachNote = async () => {
    if (!session || !isCoachViewer || coachNoteInput.trim().length < 5) return;
    setPostingNote(true);
    try {
      const res = await apiRequest<{ note: CoachNote }>(`/api/sessions/${session.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ content: coachNoteInput.trim() }),
      });
      setSession((prev) =>
        prev ? { ...prev, coachNotes: [res.note, ...prev.coachNotes] } : prev
      );
      setCoachNoteInput('');
      showToast('Coach note saved to session.', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Could not save coach note.', 'error');
    } finally {
      setPostingNote(false);
    }
  };

  // Organize top-level questions and their follow-up children
  const questionGroups = useMemo(() => {
    if (!session) return [];
    const top = session.questions.filter((q) => !q.parentQuestionId);
    return top.map((parent) => ({
      parent,
      followUps: session.questions.filter((q) => q.parentQuestionId === parent.id),
    }));
  }, [session]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton-shimmer h-28 w-full rounded-2xl" />
        <QuestionSkeleton count={2} />
      </div>
    );
  }

  if (loadError || !session) {
    return (
      <div className="surface-card p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-rose-500" aria-hidden="true" />
        <h1 className="font-display mt-3 text-lg font-bold text-slate-900">
          {loadError || 'Session not found'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          You may not have access to this session, or the connection was interrupted.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={loadSession}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Retry
          </button>
          <Link
            to="/history"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to History
          </Link>
        </div>
      </div>
    );
  }

  const words = countWords(editorText);
  const speakingSec = estimateSpeakingSeconds(words);
  const evaluation = activeQuestion?.answer && !activeQuestion.answer.isDraft ? activeQuestion.answer.evaluation : null;

  return (
    <div className="space-y-6">
      {/* Header Summary Bar */}
      <div className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link
              to="/history"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-indigo-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Sessions
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                {session.roleTitle}
              </h1>
              <StatusBadge status={session.status} />
              {session.isFictional && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                  Demo Record
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {session.difficulty} · {session.focusArea} · Candidate:{' '}
              <span className="font-semibold text-slate-700">{session.ownerName}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isOwnerSeeker && session.status === 'IN_PROGRESS' && (
              <button
                type="button"
                onClick={() => handleStatusChange('UNDER_REVIEW', 'Submitted session for coach review.')}
                className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
              >
                Request Coach Review
              </button>
            )}
            {isOwnerSeeker && session.status !== 'COMPLETED' && (
              <button
                type="button"
                onClick={() => handleStatusChange('COMPLETED', 'Marked practice session completed.')}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Mark Complete
              </button>
            )}
            {isCoachViewer && session.status !== 'COMPLETED' && (
              <button
                type="button"
                onClick={() => handleStatusChange('COMPLETED', 'Reviewed and approved by Practice Coach.')}
                className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Complete Review
              </button>
            )}
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-center">
              <p className="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">Avg Score</p>
              <p className="font-display text-lg font-extrabold text-indigo-700">
                {session.overallScore === null ? '—' : `${session.overallScore}`}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Thread Navigation */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="surface-card p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-slate-900">
                Interview Thread ({session.questions.length})
              </h2>
              {isOwnerSeeker && (
                <button
                  type="button"
                  onClick={handleGenerateMore}
                  disabled={generatingMore}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {generatingMore ? 'Adding...' : 'Add Qs'}
                </button>
              )}
            </div>

            <div className="mt-3 space-y-2.5">
              {questionGroups.map(({ parent, followUps }, idx) => (
                <div key={parent.id} className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveQuestionId(parent.id)}
                    className={cn(
                      'w-full rounded-xl border p-3 text-left transition',
                      activeQuestionId === parent.id
                        ? 'border-indigo-500 bg-indigo-50/70 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-indigo-200'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-indigo-700">
                        Q{idx + 1} · {parent.competency}
                      </span>
                      <div className="flex items-center gap-1">
                        {parent.isBookmarked && (
                          <Bookmark className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-label="Bookmarked" />
                        )}
                        {parent.answer && !parent.answer.isDraft ? (
                          <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            {parent.answer.evaluation?.overallScore ?? '✓'}
                          </span>
                        ) : parent.answer?.isDraft ? (
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Draft
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-700">
                      {parent.prompt}
                    </p>
                  </button>

                  {followUps.map((fu, fIdx) => (
                    <button
                      key={fu.id}
                      type="button"
                      onClick={() => setActiveQuestionId(fu.id)}
                      className={cn(
                        'ml-4 flex w-[calc(100%-1rem)] items-start gap-2 rounded-xl border p-2.5 text-left transition',
                        activeQuestionId === fu.id
                          ? 'border-indigo-500 bg-indigo-50/70'
                          : 'border-slate-200 bg-slate-50/70 hover:border-indigo-200'
                      )}
                    >
                      <CornerDownRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-slate-600 uppercase">
                            Follow-up {idx + 1}.{fIdx + 1}
                          </span>
                          {fu.answer && !fu.answer.isDraft && (
                            <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                              {fu.answer.evaluation?.overallScore ?? '✓'}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">{fu.prompt}</p>
                      </div>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* Status Timeline */}
          <div className="surface-card p-4">
            <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-900">
              <History className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Status Timeline
            </h2>
            <ol className="mt-3 space-y-3 border-l-2 border-slate-200 pl-3.5">
              {session.statusHistory.map((h) => (
                <li key={h.id} className="relative text-xs">
                  <span className="absolute -left-[19px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-600" />
                  <p className="font-semibold text-slate-800">
                    {STATUS_LABELS[h.toStatus]}
                  </p>
                  <p className="text-slate-500">{h.note}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {h.changedByName} · {formatDateTime(h.changedAt)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </aside>

        {/* Right Active Question Workspace */}
        <section className="space-y-5 lg:col-span-8">
          {activeQuestion ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeQuestion.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                {/* Question Prompt Card */}
                <div className="surface-card p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {activeQuestion.category}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {activeQuestion.competency}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        ~{activeQuestion.estimatedMinutes} min
                      </span>
                    </div>

                    {isOwnerSeeker && (
                      <div className="flex items-center gap-1.5">
                        {(!activeQuestion.answer || activeQuestion.answer.isDraft) &&
                          !activeQuestion.parentQuestionId && (
                            <button
                              type="button"
                              onClick={() => handleRegenerate(activeQuestion)}
                              disabled={regeneratingId === activeQuestion.id}
                              aria-label="Regenerate question"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-indigo-700 disabled:opacity-50"
                            >
                              <RefreshCw
                                className={cn('h-3.5 w-3.5', regeneratingId === activeQuestion.id && 'animate-spin')}
                                aria-hidden="true"
                              />
                              Regenerate
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(activeQuestion)}
                          aria-pressed={activeQuestion.isBookmarked}
                          aria-label={activeQuestion.isBookmarked ? 'Remove bookmark' : 'Bookmark question'}
                          className={cn(
                            'rounded-lg border p-1.5 transition',
                            activeQuestion.isBookmarked
                              ? 'border-amber-300 bg-amber-50 text-amber-600'
                              : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                          )}
                        >
                          <Bookmark
                            className={cn('h-4 w-4', activeQuestion.isBookmarked && 'fill-amber-400')}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    )}
                  </div>

                  <h2 className="font-display mt-3.5 text-lg leading-snug font-bold text-slate-900 sm:text-xl">
                    {activeQuestion.prompt}
                  </h2>

                  {activeQuestion.followUpRationale && (
                    <p className="mt-3 flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 text-xs text-indigo-800">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
                      <span>
                        <span className="font-semibold">Why this follow-up:</span>{' '}
                        {activeQuestion.followUpRationale}
                      </span>
                    </p>
                  )}
                </div>

                {/* Answer Editor (Editable for Seeker owner, Read-Only for Coach) */}
                <div className="surface-card p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        {isOwnerSeeker ? 'Your Answer' : 'Candidate Response'}
                      </h3>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        {answerMode === 'SPEECH' ? 'Voice Transcript' : 'Text'}
                      </span>
                      {transcriptConfidence !== null && answerMode === 'SPEECH' && (
                        <span className="text-[11px] font-medium text-emerald-700">
                          {Math.round(transcriptConfidence * 100)}% confidence
                        </span>
                      )}
                    </div>

                    {isOwnerSeeker && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-medium text-slate-500">
                          {saveState === 'saving' && 'Saving draft...'}
                          {saveState === 'saved' && (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Draft synced
                            </span>
                          )}
                          {saveState === 'local-only' && (
                            <span className="inline-flex items-center gap-1 text-amber-700">
                              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                              Saved locally (pending sync)
                            </span>
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Graceful Non-Blocking Speech Fallback Banner */}
                  {speechFallback && (
                    <div
                      role="status"
                      className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                      <div className="flex-1">
                        <p>{speechFallback.message}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSpeechFallback(null)}
                        className="text-amber-700 underline hover:text-amber-950"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}

                  {/* Toolbar & Voice Controls */}
                  {isOwnerSeeker && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-t-xl border border-b-0 border-slate-200 bg-slate-50 px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          aria-label="Bold selected text"
                          onClick={() => insertFormatting('**', '**')}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                        >
                          <Bold className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Insert bullet list item"
                          onClick={() => insertFormatting('\n- ')}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
                        >
                          <List className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <div className="mx-1 h-4 w-px bg-slate-200" />
                        {['Situation:', 'Task:', 'Action:', 'Result:'].map((cue) => (
                          <button
                            key={cue}
                            type="button"
                            onClick={() => insertFormatting(editorText ? `\n${cue} ` : `${cue} `)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 transition hover:border-indigo-300 hover:text-indigo-700"
                          >
                            +{cue.replace(':', '')}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        {isListening && <WaveformVisualizer active={isListening} />}
                        <button
                          type="button"
                          onClick={toggleVoiceInput}
                          aria-pressed={isListening}
                          aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition',
                            isListening
                              ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
                          )}
                        >
                          {isListening ? (
                            <>
                              <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                              Stop Dictation
                            </>
                          ) : (
                            <>
                              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                              Voice Input
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {isOwnerSeeker ? (
                    <textarea
                      ref={textareaRef}
                      aria-label="Interview answer editor"
                      rows={7}
                      value={editorText}
                      onChange={(e) => handleEditorChange(e.target.value)}
                      placeholder="Structure your answer using Situation, Task, Action, and measurable Result. Include concrete metrics and trade-offs..."
                      className="w-full resize-y rounded-b-xl border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                    />
                  ) : (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed whitespace-pre-wrap text-slate-800">
                      {activeQuestion.answer?.content || 'No answer submitted yet.'}
                    </div>
                  )}

                  {isListening && interimText && (
                    <p className="mt-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs text-indigo-700 italic">
                      Listening: {interimText}...
                    </p>
                  )}

                  {actionError && (
                    <div
                      role="alert"
                      className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                    >
                      <span className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                        {actionError}
                      </span>
                      <button
                        type="button"
                        onClick={handleSubmitAnswer}
                        className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        Retry Submit
                      </button>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span className="tabular-nums">
                        <strong className="text-slate-700">{words}</strong> words
                      </span>
                      <span>~{formatDuration(speakingSec)} spoken</span>
                      <span className="hidden tabular-nums sm:inline">
                        {editorText.length.toLocaleString()} / {MAX_ANSWER_LENGTH.toLocaleString()} chars
                      </span>
                    </div>

                    {isOwnerSeeker && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            persistDraftToServer(activeQuestion.id, editorText, answerMode, transcriptConfidence)
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                          Save Draft
                        </button>
                        <button
                          type="button"
                          onClick={handleSubmitAnswer}
                          disabled={submitting}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          {submitting
                            ? 'Evaluating Rubric...'
                            : evaluation
                            ? 'Re-Evaluate Answer'
                            : 'Submit & Evaluate'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Rubric Evaluation Panel */}
                {evaluation && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="surface-card space-y-5 p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
                      <div className="max-w-lg space-y-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          HR/ATS Structured Rubric · Protected-Trait-Free
                        </span>
                        <h3 className="font-display text-lg font-bold text-slate-900">
                          Evidence-Based Evaluation
                        </h3>
                        <p className="text-xs leading-relaxed text-slate-600">{evaluation.summary}</p>
                        <p className="text-[11px] font-medium text-emerald-700">{evaluation.fairnessNote}</p>
                      </div>
                      <RadialScoreMeter score={evaluation.overallScore} size={118} label="Answer Score" />
                    </div>

                    <div className="grid grid-cols-1 gap-3.5">
                      {evaluation.feedback.map((item) => (
                        <EvidenceFeedbackCard key={item.id} item={item} />
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* Coach Notes Section */}
                <div className="surface-card p-5 sm:p-6">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Practice Coach Notes ({session.coachNotes.length})
                    </h3>
                  </div>

                  {isCoachViewer && (
                    <div className="mt-3 space-y-2">
                      <textarea
                        aria-label="Add coach note"
                        rows={3}
                        value={coachNoteInput}
                        onChange={(e) => setCoachNoteInput(e.target.value)}
                        placeholder="Share constructive, evidence-backed coaching feedback for this candidate..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handlePostCoachNote}
                        disabled={postingNote || coachNoteInput.trim().length < 5}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        {postingNote ? 'Posting...' : 'Post Coach Note'}
                      </button>
                    </div>
                  )}

                  {session.coachNotes.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      No coach notes yet for this session.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {session.coachNotes.map((note) => (
                        <div key={note.id} className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-emerald-900">{note.coachName}</span>
                            <span className="text-[11px] text-emerald-700/80">
                              {formatDateTime(note.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{note.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          ) : (
            <div className="surface-card p-8 text-center text-sm text-slate-500">
              Select a question from the thread to begin.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
