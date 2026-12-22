import { Router } from 'express';
import { ensureDefaultRubric, getDb } from '../db.js';
import { requireAuth } from '../auth.js';
import type { RubricRow } from '../types.js';

export const rubricRouter = Router();
rubricRouter.use(requireAuth);

rubricRouter.get('/', (_req, res) => {
  const db = getDb();
  ensureDefaultRubric(db);
  const rows = db.prepare('SELECT * FROM Rubric WHERE isActive = 1 ORDER BY createdAt DESC').all() as unknown as RubricRow[];
  res.json({
    rubrics: rows.map((r) => ({
      id: r.id,
      name: r.name,
      version: r.version,
      criteria: JSON.parse(r.criteriaJson),
      createdAt: r.createdAt,
    })),
  });
});
