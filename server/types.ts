import type {
  AnswerMode,
  DifficultyLevel,
  FocusArea,
  SessionStatus,
  UserRole,
} from '../shared/constants.js';

export interface UserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  headline: string;
  assignedCoachId: string | null;
  isFictional: number;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  headline: string;
  assignedCoachId: string | null;
  isFictional: boolean;
  createdAt: string;
}

export interface SessionRow {
  id: string;
  ownerId: string;
  roleTitle: string;
  difficulty: DifficultyLevel;
  focusArea: FocusArea;
  resumeContext: string;
  status: SessionStatus;
  overallScore: number | null;
  isFictional: number;
  createdAt: string;
  updatedAt: string;
}

export interface SessionStatusHistoryRow {
  id: string;
  sessionId: string;
  fromStatus: SessionStatus | null;
  toStatus: SessionStatus;
  changedBy: string;
  note: string;
  changedAt: string;
}

export interface QuestionRow {
  id: string;
  sessionId: string;
  parentQuestionId: string | null;
  prompt: string;
  category: string;
  competency: string;
  estimatedMinutes: number;
  orderIndex: number;
  isBookmarked: number;
  followUpRationale: string | null;
  createdAt: string;
}

export interface AnswerRow {
  id: string;
  questionId: string;
  ownerId: string;
  mode: AnswerMode;
  content: string;
  isDraft: number;
  transcriptConfidence: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface RubricRow {
  id: string;
  name: string;
  version: string;
  criteriaJson: string;
  isActive: number;
  createdAt: string;
}

export interface EvaluationRow {
  id: string;
  answerId: string;
  rubricId: string;
  overallScore: number;
  status: 'COMPLETED' | 'PARTIAL' | 'FAILED';
  provider: string;
  summary: string;
  fairnessNote: string;
  evaluatedAt: string;
}

export interface FeedbackRow {
  id: string;
  evaluationId: string;
  criterionName: string;
  score: number;
  evidenceQuote: string;
  actionableTip: string;
  isProtectedTraitFree: number;
}

export interface CoachNoteRow {
  id: string;
  sessionId: string;
  coachId: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}
