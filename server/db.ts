import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from './env.js';
import { SCHEMA_SQL } from './schema.js';
import { DEFAULT_RUBRIC_CRITERIA } from '../shared/constants.js';
import type { SafeUser, UserRow } from './types.js';

let dbInstance: DatabaseSync | null = null;

export function createId(prefix = ''): string {
  const id = crypto.randomUUID();
  return prefix ? `${prefix}_${id}` : id;
}

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;

  const targetPath = customPath || env.databasePath;
  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (targetPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA busy_timeout = 5000;');
  }

  db.exec(SCHEMA_SQL);

  ensureDefaultRubric(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function setTestDb(db: DatabaseSync | null): void {
  dbInstance = db;
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
}

export function ensureDefaultRubric(db: DatabaseSync): string {
  const existing = db
    .prepare('SELECT id FROM Rubric WHERE name = ? AND version = ?')
    .get('HR/ATS Structured Rubric', '1.0') as { id: string } | undefined;

  if (existing) return existing.id;

  const id = 'rubric_hr_ats_v1';
  db.prepare(
    `INSERT INTO Rubric (id, name, version, criteriaJson, isActive, createdAt)
     VALUES (?, ?, ?, ?, 1, ?)`
  ).run(id, 'HR/ATS Structured Rubric', '1.0', JSON.stringify(DEFAULT_RUBRIC_CRITERIA), new Date().toISOString());

  return id;
}

export function toSafeUser(user: UserRow): SafeUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    headline: user.headline,
    assignedCoachId: user.assignedCoachId,
    isFictional: Boolean(user.isFictional),
    createdAt: user.createdAt,
  };
}
