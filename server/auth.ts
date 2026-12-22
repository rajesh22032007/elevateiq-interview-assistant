import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from './env.js';
import { getDb, toSafeUser } from './db.js';
import type { SafeUser, SessionRow, UserRow } from './types.js';
import type { UserRole } from '../shared/constants.js';

export const SESSION_COOKIE_NAME = 'elevateiq_session';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export interface AuthRequest extends Request {
  user?: SafeUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

interface TokenPayload {
  sub: string;
  role: UserRole;
  exp: number;
}

export function signAuthToken(userId: string, role: UserRole): string {
  const payload: TokenPayload = {
    sub: userId,
    role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', env.authSecret).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', env.authSecret)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.sub || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    maxAge: TOKEN_TTL_MS,
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    path: '/',
  });
}

export function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return;
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM User WHERE id = ?').get(payload.sub) as UserRow | undefined;
  if (!user) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }

  req.user = toSafeUser(user);
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

/**
 * Checks whether the current user is allowed to VIEW a session.
 * - SEEKER: only their own sessions.
 * - COACH: only sessions belonging to candidates assigned to this coach (assignedCoachId === coach.id).
 */
export function canViewSession(user: SafeUser, session: SessionRow): boolean {
  if (user.role === 'SEEKER') {
    return session.ownerId === user.id;
  }
  if (user.role === 'COACH') {
    const db = getDb();
    const owner = db
      .prepare('SELECT assignedCoachId FROM User WHERE id = ?')
      .get(session.ownerId) as { assignedCoachId: string | null } | undefined;
    return owner?.assignedCoachId === user.id;
  }
  return false;
}

/**
 * Checks whether the current user is allowed to MODIFY session practice items
 * (generate/regenerate questions, submit answers, save drafts, delete session).
 * Only the owning SEEKER may edit practice answers & questions.
 */
export function canEditSessionPractice(user: SafeUser, session: SessionRow): boolean {
  return user.role === 'SEEKER' && session.ownerId === user.id;
}

/**
 * Checks whether the current user can add coach notes or mark a session reviewed.
 * Only an assigned COACH may post coach notes.
 */
export function canCoachSession(user: SafeUser, session: SessionRow): boolean {
  return user.role === 'COACH' && canViewSession(user, session);
}
