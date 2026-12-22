import { Router } from 'express';
import { createId, getDb } from '../db.js';
import { canEditSessionPractice, requireAuth, type AuthRequest } from '../auth.js';
import { formatZodError, generateQuestionsSchema, toggleBookmarkSchema } from '../validation.js';
import { generateTailoredQuestions } from '../questionGenerator.js';
import type { QuestionRow, SessionRow } from '../types.js';

export const questionRouter = Router();
questionRouter.use(requireAuth);

// POST /api/sessions/:id/questions/generate — append tailored questions
questionRouter.post('/sessions/:id/questions/generate', (req: AuthRequest, res) => {
  const db = getDb();
  const session = db.prepare('SELECT * FROM Session WHERE id = ?').get(String(req.params.id)) as
    | SessionRow
    | undefined;

  if (!session) {
    res.status(404).json({ error: 'Interview session not found.' });
    return;
  }
  if (!canEditSessionPractice(req.user!, session)) {
    res.status(403).json({ error: 'Only the session owner can generate questions.' });
    return;
  }

  const parsed = generateQuestionsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const existing = db
    .prepare('SELECT prompt, orderIndex FROM Question WHERE sessionId = ? ORDER BY orderIndex ASC')
    .all(session.id) as unknown as Array<{ prompt: string; orderIndex: number }>;

  const nextOrder = existing.reduce((max, row) => Math.max(max, row.orderIndex), -1) + 1;
  const specs = generateTailoredQuestions({
    roleTitle: session.roleTitle,
    difficulty: session.difficulty,
    focusArea: session.focusArea,
    resumeContext: session.resumeContext,
    count: parsed.data.count,
    excludePrompts: existing.map((e) => e.prompt),
  });

  const now = new Date().toISOString();
  const insertStmt = db.prepare(
    `INSERT INTO Question (id, sessionId, parentQuestionId, prompt, category, competency, estimatedMinutes, orderIndex, isBookmarked, followUpRationale, createdAt)
     VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 0, NULL, ?)`
  );

  const created = specs.map((item, idx) => {
    const id = createId('q');
    insertStmt.run(
      id,
      session.id,
      item.prompt,
      item.category,
      item.competency,
      item.estimatedMinutes,
      nextOrder + idx,
      now
    );
    return {
      id,
      sessionId: session.id,
      parentQuestionId: null,
      prompt: item.prompt,
      category: item.category,
      competency: item.competency,
      estimatedMinutes: item.estimatedMinutes,
      orderIndex: nextOrder + idx,
      isBookmarked: false,
      followUpRationale: null,
      createdAt: now,
      answer: null,
    };
  });

  db.prepare('UPDATE Session SET updatedAt = ? WHERE id = ?').run(now, session.id);
  res.status(201).json({ questions: created });
});

// POST /api/questions/:id/regenerate — replace an unanswered question prompt
questionRouter.post('/questions/:id/regenerate', (req: AuthRequest, res) => {
  const db = getDb();
  const question = db.prepare('SELECT * FROM Question WHERE id = ?').get(String(req.params.id)) as
    | QuestionRow
    | undefined;

  if (!question) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }

  const session = db.prepare('SELECT * FROM Session WHERE id = ?').get(question.sessionId) as unknown as SessionRow;
  if (!canEditSessionPractice(req.user!, session)) {
    res.status(403).json({ error: 'Only the session owner can regenerate questions.' });
    return;
  }

  const submitted = db
    .prepare('SELECT id FROM Answer WHERE questionId = ? AND isDraft = 0')
    .get(question.id);
  if (submitted) {
    res.status(409).json({ error: 'Cannot regenerate a question that already has an evaluated answer.' });
    return;
  }

  const existingPrompts = db
    .prepare('SELECT prompt FROM Question WHERE sessionId = ?')
    .all(session.id) as unknown as Array<{ prompt: string }>;

  const [replacement] = generateTailoredQuestions({
    roleTitle: session.roleTitle,
    difficulty: session.difficulty,
    focusArea: session.focusArea,
    resumeContext: session.resumeContext,
    count: 1,
    excludePrompts: existingPrompts.map((e) => e.prompt),
  });

  db.prepare(
    `UPDATE Question
     SET prompt = ?, category = ?, competency = ?, estimatedMinutes = ?
     WHERE id = ?`
  ).run(
    replacement.prompt,
    replacement.category,
    replacement.competency,
    replacement.estimatedMinutes,
    question.id
  );

  const updated = db.prepare('SELECT * FROM Question WHERE id = ?').get(question.id) as unknown as QuestionRow;
  res.json({ question: { ...updated, isBookmarked: Boolean(updated.isBookmarked) } });
});

// PATCH /api/questions/:id/bookmark — toggle bookmark
questionRouter.patch('/questions/:id/bookmark', (req: AuthRequest, res) => {
  const db = getDb();
  const question = db.prepare('SELECT * FROM Question WHERE id = ?').get(String(req.params.id)) as
    | QuestionRow
    | undefined;

  if (!question) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }

  const session = db.prepare('SELECT * FROM Session WHERE id = ?').get(question.sessionId) as unknown as SessionRow;
  if (!canEditSessionPractice(req.user!, session)) {
    res.status(403).json({ error: 'Only the session owner can bookmark questions.' });
    return;
  }

  const parsed = toggleBookmarkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  db.prepare('UPDATE Question SET isBookmarked = ? WHERE id = ?').run(
    parsed.data.isBookmarked ? 1 : 0,
    question.id
  );

  res.json({ id: question.id, isBookmarked: parsed.data.isBookmarked });
});
