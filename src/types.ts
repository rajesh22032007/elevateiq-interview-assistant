import type {
  AnswerMode,
  DifficultyLevel,
  FocusArea,
  SessionStatus,
  UserRole,
} from '../shared/constants';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  headline: string;
  assignedCoachId: string | null;
  isFictional: boolean;
  createdAt: string;
}

export interface FeedbackItem {
  id: string;
  evaluationId: string;
  criterionName: string;
  score: number;
  evidenceQuote: string;
  actionableTip: string;
  isProtectedTraitFree: boolean;
}

export interface Evaluation {
  id: string;
  answerId: string;
  rubricId: string;
  overallScore: number;
  status: 'COMPLETED' | 'PARTIAL' | 'FAILED';
  provider: string;
  summary: string;
  fairnessNote: string;
  evaluatedAt: string;
  feedback: FeedbackItem[];
}

export interface Answer {
  id: string;
  questionId: string;
  ownerId: string;
  mode: AnswerMode;
  content: string;
  isDraft: boolean;
  transcriptConfidence: number | null;
  createdAt: string;
  updatedAt: string;
  evaluation: Evaluation | null;
}

export interface Question {
  id: string;
  sessionId: string;
  parentQuestionId: string | null;
  prompt: string;
  category: string;
  competency: string;
  estimatedMinutes: number;
  orderIndex: number;
  isBookmarked: boolean;
  followUpRationale: string | null;
  createdAt: string;
  answer: Answer | null;
}

export interface StatusHistoryItem {
  id: string;
  sessionId: string;
  fromStatus: SessionStatus | null;
  toStatus: SessionStatus;
  changedBy: string;
  changedByName: string;
  changedByRole: UserRole;
  note: string;
  changedAt: string;
}

export interface CoachNote {
  id: string;
  sessionId: string;
  coachId: string;
  coachName: string;
  coachHeadline: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionSummary {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  roleTitle: string;
  difficulty: DifficultyLevel;
  focusArea: FocusArea;
  status: SessionStatus;
  overallScore: number | null;
  isFictional: boolean;
  createdAt: string;
  updatedAt: string;
  questionCount: number;
  followUpCount: number;
  answeredCount: number;
  coachNoteCount: number;
}

export interface SessionDetail {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerHeadline: string;
  roleTitle: string;
  difficulty: DifficultyLevel;
  focusArea: FocusArea;
  resumeContext: string;
  status: SessionStatus;
  overallScore: number | null;
  isFictional: boolean;
  createdAt: string;
  updatedAt: string;
  questions: Question[];
  statusHistory: StatusHistoryItem[];
  coachNotes: CoachNote[];
}

export interface CandidateSummary {
  id: string;
  name: string;
  email: string;
  headline: string;
  isFictional: boolean;
  sessionCount: number;
  completedCount?: number;
  pendingReviewCount: number;
  avgScore: number | null;
  lastActivityAt: string | null;
}

export interface SeekerDashboardData {
  role: 'SEEKER';
  stats: {
    readinessScore: number;
    totalSessions: number;
    completedSessions: number;
    answeredQuestions: number;
    bookmarkedQuestions: number;
  };
  criteriaBreakdown: Array<{ criterionName: string; avgScore: number }>;
  progressTrend: Array<{ date: string; score: number; role: string; focusArea: string }>;
  recentSessions: Array<{
    id: string;
    roleTitle: string;
    difficulty: DifficultyLevel;
    focusArea: FocusArea;
    status: SessionStatus;
    overallScore: number | null;
    isFictional: boolean;
    createdAt: string;
    updatedAt: string;
  }>;
}

export interface CoachDashboardData {
  role: 'COACH';
  stats: {
    assignedCandidates: number;
    pendingReviews: number;
    totalCoachNotes: number;
    avgCandidateScore: number;
  };
  candidates: CandidateSummary[];
  reviewQueue: Array<{
    id: string;
    ownerId: string;
    ownerName: string;
    ownerEmail: string;
    roleTitle: string;
    difficulty: DifficultyLevel;
    focusArea: FocusArea;
    status: SessionStatus;
    overallScore: number | null;
    isFictional: boolean;
    updatedAt: string;
  }>;
}

export type DashboardData = SeekerDashboardData | CoachDashboardData;
