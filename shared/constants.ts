export const JOB_ROLES = [
  'Frontend Engineer',
  'Full-Stack Developer',
  'Backend Engineer',
  'Product Manager',
  'HR Specialist',
  'Data Engineer',
  'DevOps Engineer',
  'UX Designer',
] as const;

export type JobRole = (typeof JOB_ROLES)[number];

export const DIFFICULTY_LEVELS = ['Junior', 'Mid', 'Senior', 'Staff'] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

export const FOCUS_AREAS = ['Technical', 'Behavioral', 'System Design', 'HR/Culture'] as const;
export type FocusArea = (typeof FOCUS_AREAS)[number];

export const SESSION_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'UNDER_REVIEW',
  'COMPLETED',
  'ARCHIVED',
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const USER_ROLES = ['SEEKER', 'COACH'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ANSWER_MODES = ['TEXT', 'SPEECH'] as const;
export type AnswerMode = (typeof ANSWER_MODES)[number];

export interface RubricCriterion {
  name: string;
  key: string;
  weight: number;
  description: string;
  maxScore: number;
}

export const DEFAULT_RUBRIC_CRITERIA: RubricCriterion[] = [
  {
    name: 'Relevance',
    key: 'relevance',
    weight: 0.2,
    maxScore: 5,
    description: 'Directly addresses the question prompt, target competency, and role context.',
  },
  {
    name: 'STAR Structure',
    key: 'star_structure',
    weight: 0.2,
    maxScore: 5,
    description: 'Clear Situation, Task, Action, and Result narrative flow with logical sequencing.',
  },
  {
    name: 'Technical Depth',
    key: 'technical_depth',
    weight: 0.25,
    maxScore: 5,
    description: 'Demonstrates sound domain knowledge, trade-off analysis, and practical execution.',
  },
  {
    name: 'Clarity & Conciseness',
    key: 'clarity_conciseness',
    weight: 0.15,
    maxScore: 5,
    description: 'Communicates ideas crisply with well-structured sentences and minimal filler.',
  },
  {
    name: 'Evidence/Impact',
    key: 'evidence_impact',
    weight: 0.2,
    maxScore: 5,
    description: 'Quantifies outcomes, cites specific deliverables, and articulates measurable impact.',
  },
];

export const MAX_RESUME_CONTEXT_LENGTH = 20000;
export const MAX_ANSWER_LENGTH = 15000;
export const MIN_ANSWER_SUBMIT_LENGTH = 25;
export const MAX_NOTE_LENGTH = 4000;
export const ALLOWED_RESUME_EXTENSIONS = ['.txt', '.md'] as const;
export const MAX_RESUME_FILE_BYTES = 20 * 1024; // 20 KB

export const PROTECTED_TRAIT_PATTERNS: Array<{ trait: string; pattern: RegExp }> = [
  { trait: 'age', pattern: /\b(age|years old|elderly|youngster|millennial|boomer|gen z|too old|too young|senior citizen|retiring soon)\b/gi },
  { trait: 'gender', pattern: /\b(gender|male|female|man|woman|boy|girl|he\/him|she\/her|masculine|feminine|pregnant|maternity|paternity|husband|wife)\b/gi },
  { trait: 'accent', pattern: /\b(accent|broken english|native speaker|non-native|foreign sounding|pronunciation bias|mother tongue)\b/gi },
  { trait: 'race_ethnicity', pattern: /\b(race|racial|ethnicity|ethnic|skin color|black|white|asian|hispanic|latino|caucasian|indigenous|nationality|immigrant|citizenship)\b/gi },
  { trait: 'religion', pattern: /\b(religion|religious|christian|muslim|jewish|hindu|buddhist|sikh|atheist|church|mosque|temple|sabbath|hijab)\b/gi },
  { trait: 'disability', pattern: /\b(disability|disabled|handicap|wheelchair|blind|deaf|autistic|adhd|chronic illness|mental health condition)\b/gi },
  { trait: 'marital_status', pattern: /\b(married|single|divorced|widowed|kids|children|family plans|spouse)\b/gi },
  { trait: 'sexual_orientation', pattern: /\b(gay|lesbian|bisexual|heterosexual|queer|lgbtq|sexual orientation|transgender)\b/gi },
];

export const STATUS_LABELS: Record<SessionStatus, string> = {
  DRAFT: 'Draft',
  IN_PROGRESS: 'In Progress',
  UNDER_REVIEW: 'Under Review',
  COMPLETED: 'Completed',
  ARCHIVED: 'Archived',
};
