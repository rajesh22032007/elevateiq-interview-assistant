import { Router } from 'express';
import { getDb } from '../db.js';
import { requireAuth, requireRole, type AuthRequest } from '../auth.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);

dashboardRouter.get('/dashboard', (req: AuthRequest, res) => {
  const user = req.user!;
  const db = getDb();

  if (user.role === 'SEEKER') {
    const sessions = db
      .prepare(
        `SELECT id, roleTitle, difficulty, focusArea, status, overallScore, isFictional, createdAt, updatedAt
         FROM Session WHERE ownerId = ? ORDER BY updatedAt DESC`
      )
      .all(user.id) as unknown as Array<{
      id: string;
      roleTitle: string;
      difficulty: string;
      focusArea: string;
      status: string;
      overallScore: number | null;
      isFictional: number;
      createdAt: string;
      updatedAt: string;
    }>;

    const scored = sessions.filter((s) => s.overallScore !== null);
    const readinessScore =
      scored.length > 0
        ? Math.round(scored.reduce((sum, s) => sum + (s.overallScore || 0), 0) / scored.length)
        : 0;

    const answeredRow = db
      .prepare('SELECT COUNT(*) as count FROM Answer WHERE ownerId = ? AND isDraft = 0')
      .get(user.id) as { count: number };

    const bookmarkedRow = db
      .prepare(
        `SELECT COUNT(*) as count FROM Question q
         JOIN Session s ON s.id = q.sessionId
         WHERE s.ownerId = ? AND q.isBookmarked = 1`
      )
      .get(user.id) as { count: number };

    const criteriaAvg = db
      .prepare(
        `SELECT f.criterionName, ROUND(AVG(f.score), 2) as avgScore
         FROM Feedback f
         JOIN Evaluation e ON e.id = f.evaluationId
         JOIN Answer a ON a.id = e.answerId
         WHERE a.ownerId = ?
         GROUP BY f.criterionName
         ORDER BY avgScore DESC`
      )
      .all(user.id) as unknown as Array<{ criterionName: string; avgScore: number }>;

    const progressTrend = [...scored]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((s) => ({
        date: s.createdAt.slice(0, 10),
        score: s.overallScore,
        role: s.roleTitle,
        focusArea: s.focusArea,
      }));

    res.json({
      role: 'SEEKER',
      stats: {
        readinessScore,
        totalSessions: sessions.length,
        completedSessions: sessions.filter((s) => s.status === 'COMPLETED').length,
        answeredQuestions: answeredRow.count,
        bookmarkedQuestions: bookmarkedRow.count,
      },
      criteriaBreakdown: criteriaAvg,
      progressTrend,
      recentSessions: sessions.slice(0, 5).map((s) => ({ ...s, isFictional: Boolean(s.isFictional) })),
    });
    return;
  }

  // COACH dashboard: strictly scoped to assigned candidates
  const candidates = db
    .prepare(
      `SELECT
         u.id, u.name, u.email, u.headline, u.isFictional,
         COUNT(s.id) as sessionCount,
         SUM(CASE WHEN s.status = 'UNDER_REVIEW' THEN 1 ELSE 0 END) as pendingReviewCount,
         ROUND(AVG(s.overallScore), 0) as avgScore,
         MAX(s.updatedAt) as lastActivityAt
       FROM User u
       LEFT JOIN Session s ON s.ownerId = u.id
       WHERE u.assignedCoachId = ? AND u.role = 'SEEKER'
       GROUP BY u.id
       ORDER BY lastActivityAt DESC`
    )
    .all(user.id) as unknown as Array<Record<string, unknown> & { isFictional: number }>;

  const reviewQueue = db
    .prepare(
      `SELECT s.id, s.ownerId, s.roleTitle, s.difficulty, s.focusArea, s.status, s.overallScore, s.isFictional, s.updatedAt,
              u.name as ownerName, u.email as ownerEmail
       FROM Session s
       JOIN User u ON u.id = s.ownerId
       WHERE u.assignedCoachId = ?
       ORDER BY CASE WHEN s.status = 'UNDER_REVIEW' THEN 0 ELSE 1 END, s.updatedAt DESC
       LIMIT 10`
    )
    .all(user.id) as unknown as Array<Record<string, unknown> & { isFictional: number }>;

  const notesRow = db
    .prepare('SELECT COUNT(*) as count FROM CoachNote WHERE coachId = ?')
    .get(user.id) as { count: number };

  res.json({
    role: 'COACH',
    stats: {
      assignedCandidates: candidates.length,
      pendingReviews: reviewQueue.filter((s) => s.status === 'UNDER_REVIEW').length,
      totalCoachNotes: notesRow.count,
      avgCandidateScore:
        candidates.filter((c) => c.avgScore !== null).length > 0
          ? Math.round(
              candidates
                .filter((c) => c.avgScore !== null)
                .reduce((sum, c) => sum + Number(c.avgScore || 0), 0) /
                candidates.filter((c) => c.avgScore !== null).length
            )
          : 0,
    },
    candidates: candidates.map((c) => ({ ...c, isFictional: Boolean(c.isFictional) })),
    reviewQueue: reviewQueue.map((r) => ({ ...r, isFictional: Boolean(r.isFictional) })),
  });
});

dashboardRouter.get('/candidates', requireRole('COACH'), (req: AuthRequest, res) => {
  const db = getDb();
  const candidates = db
    .prepare(
      `SELECT
         u.id, u.name, u.email, u.headline, u.isFictional, u.createdAt,
         COUNT(s.id) as sessionCount,
         SUM(CASE WHEN s.status = 'COMPLETED' THEN 1 ELSE 0 END) as completedCount,
         SUM(CASE WHEN s.status = 'UNDER_REVIEW' THEN 1 ELSE 0 END) as pendingReviewCount,
         ROUND(AVG(s.overallScore), 0) as avgScore,
         MAX(s.updatedAt) as lastActivityAt
       FROM User u
       LEFT JOIN Session s ON s.ownerId = u.id
       WHERE u.assignedCoachId = ? AND u.role = 'SEEKER'
       GROUP BY u.id
       ORDER BY u.name ASC`
    )
    .all(req.user!.id) as unknown as Array<Record<string, unknown> & { isFictional: number }>;

  res.json({
    candidates: candidates.map((c) => ({ ...c, isFictional: Boolean(c.isFictional) })),
  });
});
