export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS User (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SEEKER', 'COACH')),
  passwordHash TEXT NOT NULL,
  headline TEXT NOT NULL DEFAULT '',
  assignedCoachId TEXT REFERENCES User(id) ON DELETE SET NULL,
  isFictional INTEGER NOT NULL DEFAULT 0 CHECK (isFictional IN (0, 1)),
  createdAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_role ON User(role);
CREATE INDEX IF NOT EXISTS idx_user_assigned_coach ON User(assignedCoachId);

CREATE TABLE IF NOT EXISTS Session (
  id TEXT PRIMARY KEY,
  ownerId TEXT NOT NULL REFERENCES User(id) ON DELETE CASCADE,
  roleTitle TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('Junior', 'Mid', 'Senior', 'Staff')),
  focusArea TEXT NOT NULL CHECK (focusArea IN ('Technical', 'Behavioral', 'System Design', 'HR/Culture')),
  resumeContext TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED', 'ARCHIVED')),
  overallScore REAL,
  isFictional INTEGER NOT NULL DEFAULT 0 CHECK (isFictional IN (0, 1)),
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_session_owner ON Session(ownerId);
CREATE INDEX IF NOT EXISTS idx_session_status ON Session(status);
CREATE INDEX IF NOT EXISTS idx_session_role ON Session(roleTitle);
CREATE INDEX IF NOT EXISTS idx_session_created ON Session(createdAt DESC);

CREATE TABLE IF NOT EXISTS SessionStatusHistory (
  id TEXT PRIMARY KEY,
  sessionId TEXT NOT NULL REFERENCES Session(id) ON DELETE CASCADE,
  fromStatus TEXT,
  toStatus TEXT NOT NULL CHECK (toStatus IN ('DRAFT', 'IN_PROGRESS', 'UNDER_REVIEW', 'COMPLETED', 'ARCHIVED')),
  changedBy TEXT NOT NULL REFERENCES User(id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  changedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_status_history_session ON SessionStatusHistory(sessionId, changedAt ASC);

CREATE TABLE IF NOT EXISTS Question (
  id TEXT PRIMARY KEY,
  sessionId TEXT NOT NULL REFERENCES Session(id) ON DELETE CASCADE,
  parentQuestionId TEXT REFERENCES Question(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Core',
  competency TEXT NOT NULL,
  estimatedMinutes INTEGER NOT NULL DEFAULT 5 CHECK (estimatedMinutes BETWEEN 1 AND 30),
  orderIndex INTEGER NOT NULL DEFAULT 0,
  isBookmarked INTEGER NOT NULL DEFAULT 0 CHECK (isBookmarked IN (0, 1)),
  followUpRationale TEXT,
  createdAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_question_session ON Question(sessionId, orderIndex ASC);
CREATE INDEX IF NOT EXISTS idx_question_parent ON Question(parentQuestionId);

CREATE TABLE IF NOT EXISTS Answer (
  id TEXT PRIMARY KEY,
  questionId TEXT NOT NULL UNIQUE REFERENCES Question(id) ON DELETE CASCADE,
  ownerId TEXT NOT NULL REFERENCES User(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('TEXT', 'SPEECH')),
  content TEXT NOT NULL,
  isDraft INTEGER NOT NULL DEFAULT 1 CHECK (isDraft IN (0, 1)),
  transcriptConfidence REAL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_answer_question ON Answer(questionId);
CREATE INDEX IF NOT EXISTS idx_answer_owner ON Answer(ownerId);

CREATE TABLE IF NOT EXISTS Rubric (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  criteriaJson TEXT NOT NULL,
  isActive INTEGER NOT NULL DEFAULT 1 CHECK (isActive IN (0, 1)),
  createdAt TEXT NOT NULL,
  UNIQUE(name, version)
);

CREATE TABLE IF NOT EXISTS Evaluation (
  id TEXT PRIMARY KEY,
  answerId TEXT NOT NULL UNIQUE REFERENCES Answer(id) ON DELETE CASCADE,
  rubricId TEXT NOT NULL REFERENCES Rubric(id) ON DELETE RESTRICT,
  overallScore REAL NOT NULL CHECK (overallScore BETWEEN 0 AND 100),
  status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'PARTIAL', 'FAILED')),
  provider TEXT NOT NULL DEFAULT 'sandbox',
  summary TEXT NOT NULL DEFAULT '',
  fairnessNote TEXT NOT NULL DEFAULT '',
  evaluatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_evaluation_answer ON Evaluation(answerId);

CREATE TABLE IF NOT EXISTS Feedback (
  id TEXT PRIMARY KEY,
  evaluationId TEXT NOT NULL REFERENCES Evaluation(id) ON DELETE CASCADE,
  criterionName TEXT NOT NULL,
  score REAL NOT NULL CHECK (score BETWEEN 1 AND 5),
  evidenceQuote TEXT NOT NULL,
  actionableTip TEXT NOT NULL,
  isProtectedTraitFree INTEGER NOT NULL DEFAULT 1 CHECK (isProtectedTraitFree = 1)
);

CREATE INDEX IF NOT EXISTS idx_feedback_evaluation ON Feedback(evaluationId);

CREATE TABLE IF NOT EXISTS CoachNote (
  id TEXT PRIMARY KEY,
  sessionId TEXT NOT NULL REFERENCES Session(id) ON DELETE CASCADE,
  coachId TEXT NOT NULL REFERENCES User(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_coach_note_session ON CoachNote(sessionId, createdAt DESC);
`;
