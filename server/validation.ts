import { z } from 'zod';
import {
  ANSWER_MODES,
  DIFFICULTY_LEVELS,
  FOCUS_AREAS,
  MAX_ANSWER_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_RESUME_CONTEXT_LENGTH,
  MIN_ANSWER_SUBMIT_LENGTH,
  SESSION_STATUSES,
  USER_ROLES,
} from '../shared/constants.js';

export const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128)
    .regex(/[A-Z]/, 'Password must include an uppercase letter.')
    .regex(/[a-z]/, 'Password must include a lowercase letter.')
    .regex(/[0-9]/, 'Password must include a number.'),
  role: z.enum(USER_ROLES).default('SEEKER'),
  headline: z.string().trim().max(160).optional().default(''),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(180),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const createSessionSchema = z.object({
  roleTitle: z.string().trim().min(2, 'Target role is required.').max(80),
  difficulty: z.enum(DIFFICULTY_LEVELS),
  focusArea: z.enum(FOCUS_AREAS),
  resumeContext: z
    .string()
    .max(MAX_RESUME_CONTEXT_LENGTH, `Resume context cannot exceed ${MAX_RESUME_CONTEXT_LENGTH.toLocaleString()} characters.`)
    .optional()
    .default(''),
  questionCount: z.number().int().min(1).max(6).optional().default(3),
});

export const updateSessionStatusSchema = z.object({
  status: z.enum(SESSION_STATUSES),
  note: z.string().trim().max(500).optional().default(''),
});

export const saveDraftSchema = z.object({
  content: z
    .string()
    .max(MAX_ANSWER_LENGTH, `Answer cannot exceed ${MAX_ANSWER_LENGTH.toLocaleString()} characters.`),
  mode: z.enum(ANSWER_MODES).default('TEXT'),
  transcriptConfidence: z.number().min(0).max(1).nullable().optional(),
});

export const submitAnswerSchema = z.object({
  content: z
    .string()
    .trim()
    .min(
      MIN_ANSWER_SUBMIT_LENGTH,
      `Please provide at least ${MIN_ANSWER_SUBMIT_LENGTH} characters so the rubric can cite concrete evidence.`
    )
    .max(MAX_ANSWER_LENGTH, `Answer cannot exceed ${MAX_ANSWER_LENGTH.toLocaleString()} characters.`),
  mode: z.enum(ANSWER_MODES).default('TEXT'),
  transcriptConfidence: z.number().min(0).max(1).nullable().optional(),
});

export const toggleBookmarkSchema = z.object({
  isBookmarked: z.boolean(),
});

export const generateQuestionsSchema = z.object({
  count: z.number().int().min(1).max(5).optional().default(3),
});

export const coachNoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(5, 'Coach note must be at least 5 characters.')
    .max(MAX_NOTE_LENGTH, `Coach note cannot exceed ${MAX_NOTE_LENGTH.toLocaleString()} characters.`),
});

export const historyQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  role: z.string().trim().max(80).optional(),
  difficulty: z.enum(DIFFICULTY_LEVELS).optional(),
  status: z.enum(SESSION_STATUSES).optional(),
  dateFrom: z.string().trim().optional(),
  dateTo: z.string().trim().optional(),
  minScore: z.coerce.number().min(0).max(100).optional(),
  maxScore: z.coerce.number().min(0).max(100).optional(),
  ownerId: z.string().trim().max(100).optional(),
});

export function formatZodError(error: z.ZodError): { error: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  const firstMessage = error.issues[0]?.message || 'Invalid request input.';
  return { error: firstMessage, fieldErrors };
}
