import { Router } from 'express';
import { createId, ensureDefaultRubric, getDb, runInTransaction } from '../db.js';
import { canEditSessionPractice, requireAuth, type AuthRequest } from '../auth.js';
import { formatZodError, saveDraftSchema, submitAnswerSchema } from '../validation.js';
import { evaluateAnswer, verifyEvaluationInvariants } from '../aiEvaluator.js';
import { generateFollowUpQuestions } from '../questionGenerator.js';
import type { AnswerRow, QuestionRow, RubricRow, SessionRow } from '../types.js';
import type { RubricCriterion } from '../../shared/constants.js';

export const answerRouter = Router();
answerRouter.use(requireAuth);

// PUT /api/questions/:id/draft — autosave answer draft
answerRouter.put('/questions/:id/draft', (req: AuthRequest, res) => {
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
    res.status(403).json({ error: 'Only the session owner can save answer drafts.' });
    return;
  }

  const parsed = saveDraftSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const existing = db.prepare('SELECT * FROM Answer WHERE questionId = ?').get(question.id) as
    | AnswerRow
    | undefined;
  const now = new Date().toISOString();

  if (existing) {
    db.prepare(
      `UPDATE Answer
       SET content = ?, mode = ?, transcriptConfidence = ?, isDraft = ?, updatedAt = ?
       WHERE id = ?`
    ).run(
      parsed.data.content,
      parsed.data.mode,
      parsed.data.transcriptConfidence ?? existing.transcriptConfidence,
      existing.isDraft,
      now,
      existing.id
    );
    const updated = db.prepare('SELECT * FROM Answer WHERE id = ?').get(existing.id) as unknown as AnswerRow;
    res.json({ answer: { ...updated, isDraft: Boolean(updated.isDraft) } });
    return;
  }

  const answerId = createId('ans');
  db.prepare(
    `INSERT INTO Answer (id, questionId, ownerId, mode, content, isDraft, transcriptConfidence, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`
  ).run(
    answerId,
    question.id,
    req.user!.id,
    parsed.data.mode,
    parsed.data.content,
    parsed.data.transcriptConfidence ?? null,
    now,
    now
  );

  db.prepare('UPDATE Session SET updatedAt = ? WHERE id = ?').run(now, session.id);
  const created = db.prepare('SELECT * FROM Answer WHERE id = ?').get(answerId) as unknown as AnswerRow;
  res.json({ answer: { ...created, isDraft: Boolean(created.isDraft) } });
});

// POST /api/questions/:id/answer — submit answer, run evidence-cited rubric evaluation, generate follow-ups
answerRouter.post('/questions/:id/answer', async (req: AuthRequest, res) => {
  try {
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
      res.status(403).json({ error: 'Only the session owner can submit answers.' });
      return;
    }

    const parsed = submitAnswerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const rubricId = ensureDefaultRubric(db);
    const rubric = db.prepare('SELECT * FROM Rubric WHERE id = ?').get(rubricId) as unknown as RubricRow;
    const criteria = JSON.parse(rubric.criteriaJson) as RubricCriterion[];

    const evalOutput = await evaluateAnswer({
      questionPrompt: question.prompt,
      competency: question.competency,
      roleTitle: session.roleTitle,
      difficulty: session.difficulty,
      focusArea: session.focusArea,
      answerContent: parsed.data.content,
      rubricCriteria: criteria,
    });

    const invariants = verifyEvaluationInvariants(parsed.data.content, evalOutput);
    if (!invariants.valid) {
      res.status(500).json({ error: 'Evaluation failed mandatory evidence/fairness invariants.', details: invariants.errors });
      return;
    }

    const now = new Date().toISOString();

    const result = runInTransaction(db, () => {
      const existing = db.prepare('SELECT * FROM Answer WHERE questionId = ?').get(question.id) as
        | AnswerRow
        | undefined;

      let answerId: string;
      if (existing) {
        answerId = existing.id;
        db.prepare(
          `UPDATE Answer
           SET mode = ?, content = ?, isDraft = 0, transcriptConfidence = ?, updatedAt = ?
           WHERE id = ?`
        ).run(
          parsed.data.mode,
          parsed.data.content,
          parsed.data.transcriptConfidence ?? null,
          now,
          answerId
        );
        // Replace prior evaluation on re-submission
        db.prepare('DELETE FROM Evaluation WHERE answerId = ?').run(answerId);
      } else {
        answerId = createId('ans');
        db.prepare(
          `INSERT INTO Answer (id, questionId, ownerId, mode, content, isDraft, transcriptConfidence, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`
        ).run(
          answerId,
          question.id,
          req.user!.id,
          parsed.data.mode,
          parsed.data.content,
          parsed.data.transcriptConfidence ?? null,
          now,
          now
        );
      }

      const evalId = createId('eval');
      db.prepare(
        `INSERT INTO Evaluation (id, answerId, rubricId, overallScore, status, provider, summary, fairnessNote, evaluatedAt)
         VALUES (?, ?, ?, ?, 'COMPLETED', ?, ?, ?, ?)`
      ).run(
        evalId,
        answerId,
        rubricId,
        evalOutput.overallScore,
        evalOutput.provider,
        evalOutput.summary,
        evalOutput.fairnessNote,
        now
      );

      const insertFb = db.prepare(
        `INSERT INTO Feedback (id, evaluationId, criterionName, score, evidenceQuote, actionableTip, isProtectedTraitFree)
         VALUES (?, ?, ?, ?, ?, ?, 1)`
      );
      const feedbackRows = evalOutput.criteria.map((c) => {
        const fbId = createId('fb');
        insertFb.run(fbId, evalId, c.criterionName, c.score, c.evidenceQuote, c.actionableTip);
        return {
          id: fbId,
          evaluationId: evalId,
          ...c,
        };
      });

      // Automatically generate 1–2 follow-up questions only for top-level questions that don't have follow-ups yet
      const existingFollowUps = db
        .prepare('SELECT id FROM Question WHERE parentQuestionId = ?')
        .all(question.id);

      const createdFollowUps: Array<Record<string, unknown>> = [];
      if (!question.parentQuestionId && existingFollowUps.length === 0) {
        const specs = generateFollowUpQuestions({
          parentPrompt: question.prompt,
          competency: question.competency,
          roleTitle: session.roleTitle,
          difficulty: session.difficulty,
          answerContent: parsed.data.content,
          criterionScores: evalOutput.criteria.map((c) => ({
            criterionName: c.criterionName,
            score: c.score,
            evidenceQuote: c.evidenceQuote,
          })),
        });

        const insertFU = db.prepare(
          `INSERT INTO Question (id, sessionId, parentQuestionId, prompt, category, competency, estimatedMinutes, orderIndex, isBookmarked, followUpRationale, createdAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
        );

        specs.forEach((spec, idx) => {
          const fuId = createId('q');
          const orderIndex = question.orderIndex * 10 + idx + 1;
          insertFU.run(
            fuId,
            session.id,
            question.id,
            spec.prompt,
            spec.category,
            spec.competency,
            spec.estimatedMinutes,
            orderIndex,
            spec.followUpRationale || null,
            now
          );
          createdFollowUps.push({
            id: fuId,
            sessionId: session.id,
            parentQuestionId: question.id,
            prompt: spec.prompt,
            category: spec.category,
            competency: spec.competency,
            estimatedMinutes: spec.estimatedMinutes,
            orderIndex,
            isBookmarked: false,
            followUpRationale: spec.followUpRationale || null,
            createdAt: now,
            answer: null,
          });
        });
      }

      // Recalculate session overallScore across all evaluated answers
      const avgRow = db
        .prepare(
          `SELECT AVG(e.overallScore) as avgScore
           FROM Evaluation e
           JOIN Answer a ON a.id = e.answerId
           JOIN Question q ON q.id = a.questionId
           WHERE q.sessionId = ? AND a.isDraft = 0`
        )
        .get(session.id) as { avgScore: number | null };

      const newSessionScore = avgRow.avgScore !== null ? Math.round(avgRow.avgScore) : null;
      db.prepare('UPDATE Session SET overallScore = ?, updatedAt = ? WHERE id = ?').run(
        newSessionScore,
        now,
        session.id
      );

      return {
        answer: {
          id: answerId,
          questionId: question.id,
          ownerId: req.user!.id,
          mode: parsed.data.mode,
          content: parsed.data.content,
          isDraft: false,
          transcriptConfidence: parsed.data.transcriptConfidence ?? null,
          createdAt: existing?.createdAt || now,
          updatedAt: now,
          evaluation: {
            id: evalId,
            answerId,
            rubricId,
            overallScore: evalOutput.overallScore,
            status: 'COMPLETED',
            provider: evalOutput.provider,
            summary: evalOutput.summary,
            fairnessNote: evalOutput.fairnessNote,
            evaluatedAt: now,
            feedback: feedbackRows,
          },
        },
        followUps: createdFollowUps,
        sessionOverallScore: newSessionScore,
      };
    });

    res.status(201).json(result);
  } catch (err) {
    console.error('Answer evaluation error:', err);
    res.status(500).json({ error: 'Unable to evaluate your answer right now. Your draft is preserved—please retry.' });
  }
});
