import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { getDb, setTestDb } from '../server/db.js';
import { seedDatabase } from '../server/seed.js';
import { createApp } from '../server/app.js';

let server: Server;
let baseUrl: string;

async function jsonRequest(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json()) as Record<string, any>;
  return { status: res.status, data };
}

beforeAll(async () => {
  const memDb = getDb(':memory:');
  setTestDb(memDb);
  seedDatabase(memDb);

  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  setTestDb(null);
});

describe('API Integration — Auth Boundaries, Validation & Full Evaluation Flow', () => {
  let alexToken = '';
  let priyaToken = '';
  let jordanToken = '';

  it('authenticates seeded demo accounts and rejects invalid credentials', async () => {
    const bad = await jsonRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'alex.seeker@demo.local', password: 'WrongPassword!' },
    });
    expect(bad.status).toBe(401);

    const alex = await jsonRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'alex.seeker@demo.local', password: 'DemoPass123!' },
    });
    expect(alex.status).toBe(200);
    expect(alex.data.user.role).toBe('SEEKER');
    alexToken = alex.data.token;

    const priya = await jsonRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'priya.coach@demo.local', password: 'CoachPass123!' },
    });
    expect(priya.status).toBe(200);
    expect(priya.data.user.role).toBe('COACH');
    priyaToken = priya.data.token;

    const jordan = await jsonRequest('/api/auth/login', {
      method: 'POST',
      body: { email: 'jordan.private@demo.local', password: 'PrivatePass123!' },
    });
    expect(jordan.status).toBe(200);
    jordanToken = jordan.data.token;
  });

  it('blocks unauthenticated access to protected endpoints', async () => {
    const res = await jsonRequest('/api/sessions');
    expect(res.status).toBe(401);
  });

  it('enforces strict role & ownership authorization boundaries', async () => {
    // Seeker Alex cannot access unassigned seeker Jordan's session
    const alexReadsJordan = await jsonRequest('/api/sessions/sess_jordan_private', {
      token: alexToken,
    });
    expect(alexReadsJordan.status).toBe(403);

    // Coach Priya CAN view assigned candidate Alex's session
    const priyaReadsAlex = await jsonRequest('/api/sessions/sess_alex_fe_completed', {
      token: priyaToken,
    });
    expect(priyaReadsAlex.status).toBe(200);

    // Coach Priya CANNOT view unassigned seeker Jordan's session
    const priyaReadsJordan = await jsonRequest('/api/sessions/sess_jordan_private', {
      token: priyaToken,
    });
    expect(priyaReadsJordan.status).toBe(403);

    // Seeker Alex CANNOT post coach notes
    const alexPostsNote = await jsonRequest('/api/sessions/sess_alex_fe_completed/notes', {
      method: 'POST',
      token: alexToken,
      body: { content: 'Attempted unauthorized coach note.' },
    });
    expect(alexPostsNote.status).toBe(403);

    // Coach Priya CANNOT submit answers on behalf of a candidate
    const priyaAnswers = await jsonRequest('/api/questions/q_alex_beh_1_fu/answer', {
      method: 'POST',
      token: priyaToken,
      body: {
        mode: 'TEXT',
        content: 'Coach should never be permitted to submit candidate interview answers.',
      },
    });
    expect(priyaAnswers.status).toBe(403);

    // Coach Priya CAN post coach note on assigned candidate Alex's session
    const priyaNote = await jsonRequest('/api/sessions/sess_alex_beh_review/notes', {
      method: 'POST',
      token: priyaToken,
      body: { content: 'Solid framing on the Redis trade-off—quantify staging test duration next.' },
    });
    expect(priyaNote.status).toBe(201);

    // Seeker Jordan still sees only their own session in list
    const jordanList = await jsonRequest('/api/sessions', { token: jordanToken });
    expect(jordanList.status).toBe(200);
    expect(jordanList.data.sessions).toHaveLength(1);
    expect(jordanList.data.sessions[0].id).toBe('sess_jordan_private');
  });

  it('rejects invalid inputs with structured validation errors', async () => {
    const badSession = await jsonRequest('/api/sessions', {
      method: 'POST',
      token: alexToken,
      body: {
        roleTitle: 'A',
        difficulty: 'InvalidLevel',
        focusArea: 'Technical',
      },
    });
    expect(badSession.status).toBe(400);
    expect(badSession.data.fieldErrors).toBeDefined();

    const tooShortAnswer = await jsonRequest('/api/questions/q_alex_beh_1_fu/answer', {
      method: 'POST',
      token: alexToken,
      body: { mode: 'TEXT', content: 'Too short' },
    });
    expect(tooShortAnswer.status).toBe(400);
    expect(tooShortAnswer.data.error).toContain('at least');
  });

  it('completes full lifecycle: create session -> save draft -> submit answer -> evaluate with quotes -> follow-ups -> status history', async () => {
    const created = await jsonRequest('/api/sessions', {
      method: 'POST',
      token: alexToken,
      body: {
        roleTitle: 'Frontend Engineer',
        difficulty: 'Senior',
        focusArea: 'Technical',
        resumeContext: 'React, TypeScript, Core Web Vitals, accessibility testing.',
        questionCount: 2,
      },
    });
    expect(created.status).toBe(201);
    const sessionId = created.data.session.id;
    const firstQ = created.data.session.questions[0];
    expect(firstQ).toBeDefined();

    // Save draft
    const draft = await jsonRequest(`/api/questions/${firstQ.id}/draft`, {
      method: 'PUT',
      token: alexToken,
      body: { mode: 'TEXT', content: 'Initial draft about React profiling...' },
    });
    expect(draft.status).toBe(200);
    expect(draft.data.answer.isDraft).toBe(true);

    // Submit full answer
    const fullAnswer =
      'When our React dashboard slowed down under 30,000 rows, my task was to cut interaction latency below 200 ms. I instrumented profiler traces, evaluated a canvas table alternative, and rejected it to preserve WCAG AA keyboard accessibility. Instead, I introduced row virtualization and split context state. As a result, p95 INP dropped by 81% from 1,100 ms to 210 ms and customer complaints fell by 55%.';
    const submitted = await jsonRequest(`/api/questions/${firstQ.id}/answer`, {
      method: 'POST',
      token: alexToken,
      body: { mode: 'TEXT', content: fullAnswer },
    });
    expect(submitted.status).toBe(201);
    expect(submitted.data.answer.evaluation.overallScore).toBeGreaterThan(50);
    expect(submitted.data.followUps.length).toBeGreaterThanOrEqual(1);

    for (const fb of submitted.data.answer.evaluation.feedback) {
      expect(fullAnswer.includes(fb.evidenceQuote)).toBe(true);
      expect(fb.isProtectedTraitFree).toBe(true);
    }

    // Transition status and confirm history audit trail
    const updatedStatus = await jsonRequest(`/api/sessions/${sessionId}/status`, {
      method: 'PATCH',
      token: alexToken,
      body: { status: 'UNDER_REVIEW', note: 'Ready for Priya to review.' },
    });
    expect(updatedStatus.status).toBe(200);
    expect(updatedStatus.data.session.status).toBe('UNDER_REVIEW');
    expect(updatedStatus.data.session.statusHistory.length).toBeGreaterThanOrEqual(3);
  });
});
