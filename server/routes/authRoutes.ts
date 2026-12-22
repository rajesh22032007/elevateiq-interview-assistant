import { Router } from 'express';
import { createId, getDb, toSafeUser } from '../db.js';
import {
  clearAuthCookie,
  hashPassword,
  requireAuth,
  setAuthCookie,
  signAuthToken,
  verifyPassword,
  type AuthRequest,
} from '../auth.js';
import { formatZodError, loginSchema, registerSchema } from '../validation.js';
import type { UserRow } from '../types.js';

export const authRouter = Router();

authRouter.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const db = getDb();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const existing = db.prepare('SELECT id FROM User WHERE lower(email) = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const id = createId('user');
  const now = new Date().toISOString();
  const passwordHash = hashPassword(parsed.data.password);

  // Assign newly registered demo seekers to default coach only if explicitly fictional?
  // Security best practice: keep real accounts unassigned by default.
  db.prepare(
    `INSERT INTO User (id, email, name, role, passwordHash, headline, assignedCoachId, isFictional, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, NULL, 0, ?)`
  ).run(id, normalizedEmail, parsed.data.name, parsed.data.role, passwordHash, parsed.data.headline, now);

  const created = db.prepare('SELECT * FROM User WHERE id = ?').get(id) as unknown as UserRow;
  const token = signAuthToken(created.id, created.role);
  setAuthCookie(res, token);

  res.status(201).json({ user: toSafeUser(created), token });
});

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(formatZodError(parsed.error));
    return;
  }

  const db = getDb();
  const normalizedEmail = parsed.data.email.toLowerCase();
  const user = db.prepare('SELECT * FROM User WHERE lower(email) = ?').get(normalizedEmail) as
    | UserRow
    | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signAuthToken(user.id, user.role);
  setAuthCookie(res, token);
  res.json({ user: toSafeUser(user), token });
});

authRouter.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.user });
});
