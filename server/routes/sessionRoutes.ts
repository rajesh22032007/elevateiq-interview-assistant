import { Router } from 'express';
import { createId, getDb, runInTransaction } from '../db.js';
import {
  canCoachSession,
  canEditSessionPractice,
  canViewSession,
  requireAuth,
  type AuthRequest,
} from '../auth.js';
import {
  coachNoteSchema,
  createSessionSchema,
  formatZodError,
  historyQuerySchema,
  updateSessionStatusSchema,
} from '../validation.js';
import { generateTailoredQuestions } from '../questionGenerator.js';
import type {
  AnswerRow,
  CoachNoteRow,
  EvaluationRow,
  FeedbackRow,
  QuestionRow,
  SessionRow,
  SessionStatusHistoryRow,
} from '../types.js';

export const sessionRouter = Router();
sessionRouter.use(requireAuth);

export function hydrateSessionDetail(sessionId: string) {
  const db = getDb();
  const session = db
    .prepare(
      `SELECT s.*, u.name as ownerName, u.email as ownerEmail, u.headline as ownerHeadline
       FROM Session s
       JOIN User u ON u.id = s.ownerId
       WHERE s.id = ?`
    )
    .get(sessionId) as (SessionRow & { ownerName: string; ownerEmail: string; ownerHeadline: string }) | undefined;

  if (!session) return null;

  const questions = db
    .prepare('SELECT * FROM Question WHERE sessionId = ? ORDER BY orderIndex ASC, createdAt ASC')
    .all(sessionId) as unknown as QuestionRow[];

  const answers = db
    .prepare(
      `SELECT a.* FROM Answer a
       JOIN Question q ON q.id = a.questionId
       WHERE q.sessionId = ?`
    )
    .all(sessionId) as unknown as AnswerRow[];

  const evaluations = db
    .prepare(
      `SELECT e.* FROM Evaluation e
       JOIN Answer a ON a.id = e.answerId
       JOIN Question q ON q.id = a.questionId
       WHERE q.sessionId = ?`
    )
    .all(sessionId) as unknown as EvaluationRow[];

  const feedbacks = db
    .prepare(
      `SELECT f.* FROM Feedback f
       JOIN Evaluation e ON e.id = f.evaluationId
       JOIN Answer a ON a.id = e.answerId
       JOIN Question q ON q.id = a.questionId
       WHERE q.sessionId = ?`
    )
    .all(sessionId) as unknown as FeedbackRow[];

  const feedbackByEval = new Map<string, FeedbackRow[]>();
  for (const fb of feedbacks) {
    const arr = feedbackByEval.get(fb.evaluationId) || [];
    arr.push(fb);
    feedbackByEval.set(fb.evaluationId, arr);
  }

  const evalByAnswer = new Map<string, EvaluationRow & { feedback: Array<Omit<FeedbackRow, 'isProtectedTraitFree'> & { isProtectedTraitFree: boolean }> }>();
  for (const ev of evaluations) {
    evalByAnswer.set(ev.answerId, {
      ...ev,
      feedback: (feedbackByEval.get(ev.id) || []).map((f) => ({
        ...f,
        isProtectedTraitFree: Boolean(f.isProtectedTraitFree),
      })),
    });
  }

  const answerByQuestion = new Map<string, ReturnType<typeof mapAnswer>>();
  function mapAnswer(a: AnswerRow) {
    return {
      ...a,
      isDraft: Boolean(a.isDraft),
      evaluation: evalByAnswer.get(a.id) || null,
    };
  }
  for (const a of answers) {
    answerByQuestion.set(a.questionId, mapAnswer(a));
  }

  const hydratedQuestions = questions.map((q) => ({
    ...q,
    isBookmarked: Boolean(q.isBookmarked),
    answer: answerByQuestion.get(q.id) || null,
  }));

  const statusHistory = db
    .prepare(
      `SELECT h.*, u.name as changedByName, u.role as changedByRole
       FROM SessionStatusHistory h
       JOIN User u ON u.id = h.changedBy
       WHERE h.sessionId = ?
       ORDER BY h.changedAt ASC`
    )
    .all(sessionId) as unknown as Array<
    SessionStatusHistoryRow & { changedByName: string; changedByRole: string }
  >;

  const coachNotes = db
    .prepare(
      `SELECT n.*, u.name as coachName, u.headline as coachHeadline
       FROM CoachNote n
       JOIN User u ON u.id = n.coachId
       WHERE n.sessionId = ?
       ORDER BY n.createdAt DESC`
    )
    .all(sessionId) as unknown as Array<CoachNoteRow & { coachName: string; coachHeadline: string }>;

  return {
    ...session,
    isFictional: Boolean(session.isFictional),
    questions: hydratedQuestions,
    statusHistory,
    coachNotes,
  };
}

// GET /api/sessions — searchable & filterable history respecting authorization
sessionRouter.get('/', (req: AuthRequest, res) => {
  const parsed = historyQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const user = req.user!;
  const q = parsed.data;
  const db = getDb();

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (user.role === 'SEEKER') {
    where.push('s.ownerId = ?');
    params.push(user.id);
  } else {
    where.push('u.assignedCoachId = ?');
    params.push(user.id);
    if (q.ownerId) {
      where.push('s.ownerId = ?');
      params.push(q.ownerId);
    }
  }

  if (q.role) {
    where.push('s.roleTitle = ?');
    params.push(q.role);
  }
  if (q.difficulty) {
    where.push('s.difficulty = ?');
    params.push(q.difficulty);
  }
  if (q.status) {
    where.push('s.status = ?');
    params.push(q.status);
  }
  if (q.dateFrom) {
    where.push('s.createdAt >= ?');
    params.push(q.dateFrom);
  }
  if (q.dateTo) {
    // Include entire end date
    where.push('s.createdAt <= ?');
    params.push(q.dateTo.length === 10 ? `${q.dateTo}T23:59:59.999Z` : q.dateTo);
  }
  if (typeof q.minScore === 'number') {
    where.push('COALESCE(s.overallScore, -1) >= ?');
    params.push(q.minScore);
  }
  if (typeof q.maxScore === 'number') {
    where.push('s.overallScore IS NOT NULL AND s.overallScore <= ?');
    params.push(q.maxScore);
  }
  if (q.search) {
    const like = `%${q.search.toLowerCase()}%`;
    where.push(
      `(lower(s.roleTitle) LIKE ? OR lower(s.focusArea) LIKE ? OR lower(u.name) LIKE ? OR EXISTS (
        SELECT 1 FROM Question qq WHERE qq.sessionId = s.id AND lower(qq.prompt) LIKE ?
      ))`
    );
    params.push(like, like, like, like);
  }

  const sql = `
    SELECT
      s.id, s.ownerId, s.roleTitle, s.difficulty, s.focusArea, s.status,
      s.overallScore, s.isFictional, s.createdAt, s.updatedAt,
      u.name as ownerName, u.email as ownerEmail,
      (SELECT COUNT(*) FROM Question q WHERE q.sessionId = s.id AND q.parentQuestionId IS NULL) as questionCount,
      (SELECT COUNT(*) FROM Question q WHERE q.sessionId = s.id AND q.parentQuestionId IS NOT NULL) as followUpCount,
      (SELECT COUNT(*) FROM Answer a JOIN Question q ON q.id = a.questionId WHERE q.sessionId = s.id AND a.isDraft = 0) as answeredCount,
      (SELECT COUNT(*) FROM CoachNote n WHERE n.sessionId = s.id) as coachNoteCount
    FROM Session s
    JOIN User u ON u.id = s.ownerId
    WHERE ${where.join(' AND ')}
    ORDER BY s.updatedAt DESC
  `;

  const rows = db.prepare(sql).all(...params) as unknown as Array<
    Record<string, unknown> & { isFictional: number }
  >;

  res.json({
    sessions: rows.map((r) => ({ ...r, isFictional: Boolean(r.isFictional) })),
  });
});

// POST /api/sessions — create new practice session (Seekers only)
sessionRouter.post('/', (req: AuthRequest, res) => {
  const user = req.user!;
  if (user.role !== 'SEEKER') {
    res.status(403).json({ error: 'Only Job Seekers can create practice interview sessions.' });
    return;
  }

  const parsed = createSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const db = getDb();
  const sessionId = createId('sess');
  const now = new Date().toISOString();

  const generated = generateTailoredQuestions({
    roleTitle: parsed.data.roleTitle,
    difficulty: parsed.data.difficulty,
    focusArea: parsed.data.focusArea,
    resumeContext: parsed.data.resumeContext,
    count: parsed.data.questionCount,
  });

  runInTransaction(db, () => {
    db.prepare(
      `INSERT INTO Session (id, ownerId, roleTitle, difficulty, focusArea, resumeContext, status, overallScore, isFictional, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, 'IN_PROGRESS', NULL, ?, ?, ?)`
    ).run(
      sessionId,
      user.id,
      parsed.data.roleTitle,
      parsed.data.difficulty,
      parsed.data.focusArea,
      parsed.data.resumeContext,
      user.isFictional ? 1 : 0,
      now,
      now
    );

    db.prepare(
      `INSERT INTO SessionStatusHistory (id, sessionId, fromStatus, toStatus, changedBy, note, changedAt)
       VALUES (?, ?, NULL, 'DRAFT', ?, 'Session configured from role setup.', ?)`
    ).run(createId('hist'), sessionId, user.id, now);

    db.prepare(
      `INSERT INTO SessionStatusHistory (id, sessionId, fromStatus, toStatus, changedBy, note, changedAt)
       VALUES (?, ?, 'DRAFT', 'IN_PROGRESS', ?, ?, ?)`
    ).run(
      createId('hist'),
      sessionId,
      user.id,
      `Generated ${generated.length} tailored interview questions.`,
      new Date(Date.now() + 1).toISOString()
    );

    const insertQ = db.prepare(
      `INSERT INTO Question (id, sessionId, parentQuestionId, prompt, category, competency, estimatedMinutes, orderIndex, isBookmarked, followUpRationale, createdAt)
       VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 0, NULL, ?)`
    );

    generated.forEach((item, idx) => {
      insertQ.run(
        createId('q'),
        sessionId,
        item.prompt,
        item.category,
        item.competency,
        item.estimatedMinutes,
        idx,
        now
      );
    });
  });

  res.status(201).json({ session: hydrateSessionDetail(sessionId) });
});

// GET /api/sessions/:id — full detail with Q&A, rubric feedback, coach notes & status timeline
sessionRouter.get('/:id', (req: AuthRequest, res) => {
  const db = getDb();
  const session = db.prepare('SELECT * FROM Session WHERE id = ?').get(String(req.params.id)) as
    | SessionRow
    | undefined;

  if (!session) {
    res.status(404).json({ error: 'Interview session not found.' });
    return;
  }
  if (!canViewSession(req.user!, session)) {
    res.status(403).json({ error: 'You do not have permission to view this session.' });
    return;
  }

  res.json({ session: hydrateSessionDetail(session.id) });
});

// PATCH /api/sessions/:id/status — status transitions with audit timeline
sessionRouter.patch('/:id/status', (req: AuthRequest, res) => {
  const db = getDb();
  const session = db.prepare('SELECT * FROM Session WHERE id = ?').get(String(req.params.id)) as
    | SessionRow
    | undefined;

  if (!session) {
    res.status(404).json({ error: 'Interview session not found.' });
    return;
  }
  if (!canEditSessionPractice(req.user!, session) && !canCoachSession(req.user!, session)) {
    res.status(403).json({ error: 'You do not have permission to update this session status.' });
    return;
  }

  const parsed = updateSessionStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const now = new Date().toISOString();
  runInTransaction(db, () => {
    db.prepare('UPDATE Session SET status = ?, updatedAt = ? WHERE id = ?').run(
      parsed.data.status,
      now,
      session.id
    );
    db.prepare(
      `INSERT INTO SessionStatusHistory (id, sessionId, fromStatus, toStatus, changedBy, note, changedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      createId('hist'),
      session.id,
      session.status,
      parsed.data.status,
      req.user!.id,
      parsed.data.note || `Status changed from ${session.status} to ${parsed.data.status}.`,
      now
    );
  });

  res.json({ session: hydrateSessionDetail(session.id) });
});

// DELETE /api/sessions/:id — owner only
sessionRouter.delete('/:id', (req: AuthRequest, res) => {
  const db = getDb();
  const session = db.prepare('SELECT * FROM Session WHERE id = ?').get(String(req.params.id)) as
    | SessionRow
    | undefined;

  if (!session) {
    res.status(404).json({ error: 'Interview session not found.' });
    return;
  }
  if (!canEditSessionPractice(req.user!, session)) {
    res.status(403).json({ error: 'Only the session owner can delete this session.' });
    return;
  }

  db.prepare('DELETE FROM Session WHERE id = ?').run(session.id);
  res.json({ ok: true });
});

// POST /api/sessions/:id/notes — assigned COACH only
sessionRouter.post('/:id/notes', (req: AuthRequest, res) => {
  const db = getDb();
  const session = db.prepare('SELECT * FROM Session WHERE id = ?').get(String(req.params.id)) as
    | SessionRow
    | undefined;

  if (!session) {
    res.status(404).json({ error: 'Interview session not found.' });
    return;
  }
  if (!canCoachSession(req.user!, session)) {
    res.status(403).json({ error: 'Only an assigned Practice Coach can add coach notes.' });
    return;
  }

  const parsed = coachNoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const noteId = createId('note');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO CoachNote (id, sessionId, coachId, content, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(noteId, session.id, req.user!.id, parsed.data.content, now, now);

  db.prepare('UPDATE Session SET updatedAt = ? WHERE id = ?').run(now, session.id);

  res.status(201).json({
    note: {
      id: noteId,
      sessionId: session.id,
      coachId: req.user!.id,
      coachName: req.user!.name,
      coachHeadline: req.user!.headline,
      content: parsed.data.content,
      createdAt: now,
      updatedAt: now,
    },
  });
});
