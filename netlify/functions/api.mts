import serverless from 'serverless-http';
import { getDb } from '../../server/db.js';
import { seedDatabase } from '../../server/seed.js';
import { createApp } from '../../server/app.js';

let initialized = false;
let cachedHandler: ReturnType<typeof serverless> | null = null;

function ensureInitialized() {
  if (!initialized) {
    const db = getDb();
    seedDatabase(db);
    initialized = true;
  }
  if (!cachedHandler) {
    const app = createApp();
    cachedHandler = serverless(app);
  }
  return cachedHandler;
}

function normalizePath(value: unknown): string {
  if (typeof value !== 'string') return '';
  if (value.startsWith('/.netlify/functions/api/api/')) {
    return value.slice('/.netlify/functions/api'.length);
  }
  if (value.startsWith('/.netlify/functions/api/')) {
    const rest = value.slice('/.netlify/functions/api'.length);
    return rest.startsWith('/api') ? rest : `/api${rest}`;
  }
  return value;
}

export async function handler(event: Record<string, unknown>, context: Record<string, unknown>) {
  if (typeof event.path === 'string') {
    event.path = normalizePath(event.path);
  }
  if (typeof event.rawPath === 'string') {
    event.rawPath = normalizePath(event.rawPath);
  }
  const fn = ensureInitialized();
  return fn(event, context);
}
