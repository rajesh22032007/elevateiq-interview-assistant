import type { DatabaseSync } from 'node:sqlite';
import { getDb, ensureDefaultRubric, runInTransaction } from './db.js';
import { hashPassword } from './auth.js';
import { evaluateWithSandbox } from './aiEvaluator.js';
import type { AnswerMode, DifficultyLevel, FocusArea, SessionStatus } from '../shared/constants.js';

interface SeedQuestion {
  id: string;
  prompt: string;
  category: string;
  competency: string;
  estimatedMinutes: number;
  isBookmarked?: boolean;
  answer?: {
    id: string;
    mode: AnswerMode;
    content: string;
    transcriptConfidence?: number | null;
    isDraft?: boolean;
  };
  followUp?: {
    id: string;
    prompt: string;
    category: string;
    competency: string;
    estimatedMinutes: number;
    rationale: string;
    answer?: {
      id: string;
      mode: AnswerMode;
      content: string;
      transcriptConfidence?: number | null;
    };
  };
}

export function seedDatabase(db: DatabaseSync): { seeded: boolean; message: string } {
  const existingCoach = db
    .prepare('SELECT id FROM User WHERE email = ?')
    .get('priya.coach@demo.local') as { id: string } | undefined;

  if (existingCoach) {
    return { seeded: false, message: 'Seed data already present (idempotent skip).' };
  }

  const rubricId = ensureDefaultRubric(db);
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 24 * 60 * 60 * 1000).toISOString();

  runInTransaction(db, () => {
    const insertUser = db.prepare(`
      INSERT INTO User (id, email, name, role, passwordHash, headline, assignedCoachId, isFictional, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    // 1. Practice Coach (Fictional Demo Account)
    insertUser.run(
      'user_coach_priya',
      'priya.coach@demo.local',
      'Priya Nair (Demo Coach)',
      'COACH',
      hashPassword('CoachPass123!'),
      'Staff Engineering Career Coach · Former Director of Engineering',
      null,
      daysAgo(45)
    );

    // 2. Primary Job Seeker assigned to Priya (Fictional Demo Account)
    insertUser.run(
      'user_seeker_alex',
      'alex.seeker@demo.local',
      'Alex Rivera (Demo Seeker)',
      'SEEKER',
      hashPassword('DemoPass123!'),
      'Senior Frontend & Full-Stack Engineer · React, TypeScript, Node.js',
      'user_coach_priya',
      daysAgo(40)
    );

    // 3. Secondary Fictional Candidate assigned to Priya (enriches Coach Workbench)
    insertUser.run(
      'user_seeker_maya',
      'maya.seeker@demo.local',
      'Maya Chen (Demo Seeker)',
      'SEEKER',
      hashPassword('DemoPass123!'),
      'Product Manager · B2B SaaS Growth & Platform APIs',
      'user_coach_priya',
      daysAgo(35)
    );

    // 4. Unassigned Fictional Seeker (strictly for authorization boundary verification)
    insertUser.run(
      'user_seeker_jordan',
      'jordan.private@demo.local',
      'Jordan Lee (Unassigned Seeker)',
      'SEEKER',
      hashPassword('PrivatePass123!'),
      'Backend Engineer · Distributed Systems',
      null,
      daysAgo(30)
    );

    const sessions: Array<{
      id: string;
      ownerId: string;
      roleTitle: string;
      difficulty: DifficultyLevel;
      focusArea: FocusArea;
      resumeContext: string;
      status: SessionStatus;
      createdAt: string;
      updatedAt: string;
      history: Array<{ from: SessionStatus | null; to: SessionStatus; by: string; note: string; at: string }>;
      questions: SeedQuestion[];
      coachNotes?: Array<{ id: string; content: string; at: string }>;
    }> = [
      {
        id: 'sess_alex_fe_completed',
        ownerId: 'user_seeker_alex',
        roleTitle: 'Frontend Engineer',
        difficulty: 'Senior',
        focusArea: 'Technical',
        resumeContext:
          'Led React 19 & TypeScript design system migration across 4 product squads. Cut Core Web Vitals LCP from 4.2s to 1.8s via route-level code splitting, caching, and Web Worker offloading.',
        status: 'COMPLETED',
        createdAt: daysAgo(12),
        updatedAt: daysAgo(10),
        history: [
          { from: null, to: 'DRAFT', by: 'user_seeker_alex', note: 'Session configured from role setup.', at: daysAgo(12) },
          { from: 'DRAFT', to: 'IN_PROGRESS', by: 'user_seeker_alex', note: 'Started answering generated questions.', at: daysAgo(12) },
          { from: 'IN_PROGRESS', to: 'UNDER_REVIEW', by: 'user_seeker_alex', note: 'Completed all prompts and requested coach review.', at: daysAgo(11) },
          { from: 'UNDER_REVIEW', to: 'COMPLETED', by: 'user_coach_priya', note: 'Coach reviewed evidence-cited rubric and added notes.', at: daysAgo(10) },
        ],
        questions: [
          {
            id: 'q_alex_fe_1',
            prompt:
              'As a Senior Frontend Engineer, walk through a high-impact production issue or bottleneck you diagnosed involving React. What instrumentation did you use, what trade-offs shaped your fix, and what measurable outcome did it achieve?',
            category: 'Architecture & Debugging',
            competency: 'Root-Cause Analysis',
            estimatedMinutes: 8,
            isBookmarked: true,
            answer: {
              id: 'ans_alex_fe_1',
              mode: 'TEXT',
              content:
                'When our analytics dashboard scaled past 50,000 rows, the primary bottleneck was excessive React re-rendering on filter changes, pushing p95 interaction latency to 1,450 ms. My goal as the frontend lead was to cut interaction latency below 250 ms without rewriting the table stack during Q3. First, I instrumented React Profiler flamegraphs and Web Vitals INP traces in production to isolate three unmemoized context providers triggering full-tree reconciliation. As an alternative, we evaluated moving to a canvas grid, but rejected it because it risked losing WCAG AA keyboard navigation and screen-reader semantics. Instead, I split context state by domain, introduced row virtualization, and debounced server query filters with AbortController cancellation. As a result, p95 INP dropped from 1,450 ms to 180 ms (an 87% reduction), bundle size shrank by 19%, and support tickets about frozen filters fell by 64% over six weeks.',
            },
            followUp: {
              id: 'q_alex_fe_1_fu',
              prompt:
                'If you had to repeat that performance stabilization across three other product squads next quarter, what tooling or architectural guardrail would you standardize first?',
              category: 'Follow-Up · Scale & Repeatability',
              competency: 'Senior Scope Thinking',
              estimatedMinutes: 4,
              rationale: 'Extends strong Root-Cause Analysis and Trade-Off reasoning to cross-team standardization.',
              answer: {
                id: 'ans_alex_fe_1_fu',
                mode: 'SPEECH',
                transcriptConfidence: 0.94,
                content:
                  'First, I would establish automated INP and bundle-size budgets inside CI/CD so regressions fail pull requests before merge. Second, I would document a shared data-table pattern in our TypeScript design system with built-in virtualization and accessibility tests, which lets other squads adopt the fix in under two days instead of re-debugging context trees from scratch. In our pilot with the billing squad, that playbook reduced regression incidents to zero across four releases.',
              },
            },
          },
          {
            id: 'q_alex_fe_2',
            prompt:
              'How do you design your testing, code review, and rollout strategy to reduce regressions when shipping critical Frontend Engineer changes at the Senior level? Share a concrete example and result.',
            category: 'Quality & Testing',
            competency: 'Engineering Execution',
            estimatedMinutes: 7,
            answer: {
              id: 'ans_alex_fe_2',
              mode: 'TEXT',
              content:
                'In our checkout redesign, the situation involved a high-revenue flow where even minor layout bugs blocked conversion. My responsibility was shipping a new TypeScript validation layer safely across 120,000 daily sessions. I paired Playwright accessibility checks and contract tests with feature-flagged canary rollouts starting at 5% traffic, monitoring error rates and drop-off metrics hourly. We avoided a full big-bang deploy because rollback latency would have been too costly. Consequently, we caught two edge-case validation bugs at 5% exposure, resolved them within 40 minutes, and completed the 100% rollout with zero revenue loss and a 9% lift in form completion.',
            },
          },
        ],
        coachNotes: [
          {
            id: 'note_alex_fe_1',
            content:
              'Excellent trade-off clarity on rejecting the canvas grid to preserve WCAG AA accessibility. Keep opening each answer with a 1-line headline metric before diving into profiler mechanics—it makes Staff-level executive communication even sharper.',
            at: daysAgo(10),
          },
        ],
      },
      {
        id: 'sess_alex_beh_review',
        ownerId: 'user_seeker_alex',
        roleTitle: 'Full-Stack Developer',
        difficulty: 'Senior',
        focusArea: 'Behavioral',
        resumeContext:
          'Collaborated with Product, Design, and Platform teams to launch real-time notifications API (Node.js, PostgreSQL, Redis) serving 1.2M monthly active users.',
        status: 'UNDER_REVIEW',
        createdAt: daysAgo(6),
        updatedAt: daysAgo(5),
        history: [
          { from: null, to: 'DRAFT', by: 'user_seeker_alex', note: 'Behavioral mock interview created.', at: daysAgo(6) },
          { from: 'DRAFT', to: 'IN_PROGRESS', by: 'user_seeker_alex', note: 'Started behavioral session.', at: daysAgo(6) },
          { from: 'IN_PROGRESS', to: 'UNDER_REVIEW', by: 'user_seeker_alex', note: 'Submitted for coach feedback.', at: daysAgo(5) },
        ],
        questions: [
          {
            id: 'q_alex_beh_1',
            prompt:
              'Tell me about a time as a Senior Full-Stack Developer when you disagreed with a partner team on a priority or approach involving Redis. How did you navigate the disagreement and what resulted?',
            category: 'Cross-Functional Influence',
            competency: 'Stakeholder Alignment',
            estimatedMinutes: 7,
            isBookmarked: true,
            answer: {
              id: 'ans_alex_beh_1',
              mode: 'TEXT',
              content:
                'During our notifications overhaul, the platform team proposed storing every unread notification strictly in PostgreSQL, while I advocated adding a Redis cache layer to protect peak read latency. My task was to align both teams without delaying our launch by three weeks. I gathered traffic traces showing a 40x read burst every Monday morning and ran a quick load test comparing both approaches. Rather than escalating emotionally, I walked the staff engineer through the latency graph and proposed a phased compromise: ship Postgres first behind a repository interface, while instrumenting cache-hit simulations in staging. Two weeks later, when burst latency crossed our 300 ms SLO, everyone immediately agreed to turn on Redis. Read latency dropped by 72%, and we preserved strong trust across both teams.',
            },
            followUp: {
              id: 'q_alex_beh_1_fu',
              prompt:
                'If you had been unable to run a load test quickly, how would you have resolved the disagreement with incomplete data?',
              category: 'Follow-Up · Influence Without Perfect Data',
              competency: 'Decision Hygiene',
              estimatedMinutes: 4,
              rationale: 'Tests judgment under ambiguity when empirical benchmarks are not yet available.',
            },
          },
        ],
        coachNotes: [
          {
            id: 'note_alex_beh_2',
            content:
              'Really strong conflict-resolution arc—using a phased repository interface turned a disagreement into a reversible two-way door decision. Answer the pending follow-up on handling ambiguity before our Friday sync.',
            at: daysAgo(5),
          },
        ],
      },
      {
        id: 'sess_alex_sd_progress',
        ownerId: 'user_seeker_alex',
        roleTitle: 'Full-Stack Developer',
        difficulty: 'Staff',
        focusArea: 'System Design',
        resumeContext:
          'Architected event-driven webhook delivery pipeline with retries, dead-letter queues, and idempotency keys.',
        status: 'IN_PROGRESS',
        createdAt: daysAgo(2),
        updatedAt: daysAgo(1),
        history: [
          { from: null, to: 'DRAFT', by: 'user_seeker_alex', note: 'Created Staff System Design drill.', at: daysAgo(2) },
          { from: 'DRAFT', to: 'IN_PROGRESS', by: 'user_seeker_alex', note: 'Answered question 1; draft saved on question 2.', at: daysAgo(1) },
        ],
        questions: [
          {
            id: 'q_alex_sd_1',
            prompt:
              'Describe how you architect idempotency, retries, backpressure, and graceful degradation in a distributed service or multi-step workflow. Give a concrete scenario at Staff depth.',
            category: 'Reliability & Failure Handling',
            competency: 'Fault Tolerance',
            estimatedMinutes: 10,
            answer: {
              id: 'ans_alex_sd_1',
              mode: 'TEXT',
              content:
                'In our webhook delivery service, duplicate deliveries happened whenever downstream customers timed out after committing a charge. To prevent double-processing, I introduced deterministic idempotency keys persisted in a unique indexed table and switched retries to exponential backoff with jitter capped at 6 attempts. We isolated slow endpoints in per-tenant queues so one degraded partner could not starve healthy tenants, and routed exhausted events to a dead-letter queue with a self-serve replay API. Duplicate incidents fell by 99.4% and p99 delivery latency stabilized under 1.2 seconds even during partner outages.',
            },
          },
          {
            id: 'q_alex_sd_2',
            prompt:
              'How do you embed authorization checks, audit logging, input validation, and secret isolation into a new architecture before launch? Cite a concrete pattern you implemented.',
            category: 'Security & Governance',
            competency: 'Secure-by-Design',
            estimatedMinutes: 9,
            answer: {
              id: 'ans_alex_sd_2',
              mode: 'TEXT',
              isDraft: true,
              content:
                'We enforce centralized policy middleware at the API boundary so every route checks resource ownership before executing business logic. Still drafting concrete metrics for the audit log rollout...',
            },
          },
        ],
      },
      {
        id: 'sess_maya_pm_completed',
        ownerId: 'user_seeker_maya',
        roleTitle: 'Product Manager',
        difficulty: 'Senior',
        focusArea: 'HR/Culture',
        resumeContext:
          'Owned B2B SaaS onboarding funnel, lifting trial-to-paid conversion from 11% to 17.5% through structured discovery interviews and OKR alignment.',
        status: 'COMPLETED',
        createdAt: daysAgo(9),
        updatedAt: daysAgo(8),
        history: [
          { from: null, to: 'DRAFT', by: 'user_seeker_maya', note: 'Created HR/Culture readiness mock.', at: daysAgo(9) },
          { from: 'DRAFT', to: 'IN_PROGRESS', by: 'user_seeker_maya', note: 'Completed responses.', at: daysAgo(9) },
          { from: 'IN_PROGRESS', to: 'COMPLETED', by: 'user_coach_priya', note: 'Reviewed and calibrated.', at: daysAgo(8) },
        ],
        questions: [
          {
            id: 'q_maya_pm_1',
            prompt:
              'Tell me about a time you helped ensure quieter voices or differing viewpoints were heard during a consequential decision. How did that improve the final outcome?',
            category: 'Inclusive Collaboration',
            competency: 'Psychological Safety',
            estimatedMinutes: 7,
            answer: {
              id: 'ans_maya_pm_1',
              mode: 'TEXT',
              content:
                'When prioritizing our Q2 onboarding roadmap, two vocal executives pushed to launch an AI tour before fixing CSV import failures. My role was facilitating the alignment session so engineering and customer success risks surfaced fairly. I switched the meeting to a silent 6-minute pre-read memo where every contributor wrote anonymous pros, cons, and risk scores before group discussion. That format surfaced critical data from a quiet support lead showing 42% of churned trials failed at CSV mapping. As a result, we sequenced CSV reliability first and shipped the tour three weeks later, boosting trial-to-paid conversion from 11% to 17.5%.',
            },
          },
        ],
        coachNotes: [
          {
            id: 'note_maya_pm_1',
            content:
              'Clear, high-trust facilitation story backed by hard conversion metrics. Great example of psychological safety translating directly into business outcomes.',
            at: daysAgo(8),
          },
        ],
      },
      {
        id: 'sess_jordan_private',
        ownerId: 'user_seeker_jordan',
        roleTitle: 'Backend Engineer',
        difficulty: 'Mid',
        focusArea: 'Technical',
        resumeContext: 'Private unassigned candidate session used to validate strict authorization boundaries.',
        status: 'IN_PROGRESS',
        createdAt: daysAgo(4),
        updatedAt: daysAgo(4),
        history: [
          { from: null, to: 'DRAFT', by: 'user_seeker_jordan', note: 'Private session created.', at: daysAgo(4) },
          { from: 'DRAFT', to: 'IN_PROGRESS', by: 'user_seeker_jordan', note: 'Started practice.', at: daysAgo(4) },
        ],
        questions: [
          {
            id: 'q_jordan_1',
            prompt:
              'Walk through a database indexing decision you made that resolved slow queries under concurrent load.',
            category: 'API & Data Design',
            competency: 'Schema & Interface Design',
            estimatedMinutes: 6,
            answer: {
              id: 'ans_jordan_1',
              mode: 'TEXT',
              content:
                'I analyzed query plans with EXPLAIN ANALYZE on our orders table and discovered sequential scans on status plus createdAt. Adding a composite index cut p95 query time from 620 ms to 14 ms while keeping write amplification under 5%.',
            },
          },
        ],
      },
    ];

    const insertSession = db.prepare(`
      INSERT INTO Session (id, ownerId, roleTitle, difficulty, focusArea, resumeContext, status, overallScore, isFictional, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const insertHistory = db.prepare(`
      INSERT INTO SessionStatusHistory (id, sessionId, fromStatus, toStatus, changedBy, note, changedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const insertQuestion = db.prepare(`
      INSERT INTO Question (id, sessionId, parentQuestionId, prompt, category, competency, estimatedMinutes, orderIndex, isBookmarked, followUpRationale, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertAnswer = db.prepare(`
      INSERT INTO Answer (id, questionId, ownerId, mode, content, isDraft, transcriptConfidence, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertEvaluation = db.prepare(`
      INSERT INTO Evaluation (id, answerId, rubricId, overallScore, status, provider, summary, fairnessNote, evaluatedAt)
      VALUES (?, ?, ?, ?, 'COMPLETED', ?, ?, ?, ?)
    `);

    const insertFeedback = db.prepare(`
      INSERT INTO Feedback (id, evaluationId, criterionName, score, evidenceQuote, actionableTip, isProtectedTraitFree)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);

    const insertCoachNote = db.prepare(`
      INSERT INTO CoachNote (id, sessionId, coachId, content, createdAt, updatedAt)
      VALUES (?, ?, 'user_coach_priya', ?, ?, ?)
    `);

    for (const s of sessions) {
      const evaluatedScores: number[] = [];

      // Insert placeholder session score, update after evaluating answers
      insertSession.run(
        s.id,
        s.ownerId,
        s.roleTitle,
        s.difficulty,
        s.focusArea,
        s.resumeContext,
        s.status,
        null,
        s.createdAt,
        s.updatedAt
      );

      s.history.forEach((h, idx) => {
        insertHistory.run(`hist_${s.id}_${idx}`, s.id, h.from, h.to, h.by, h.note, h.at);
      });

      s.questions.forEach((q, idx) => {
        insertQuestion.run(
          q.id,
          s.id,
          null,
          q.prompt,
          q.category,
          q.competency,
          q.estimatedMinutes,
          idx,
          q.isBookmarked ? 1 : 0,
          null,
          s.createdAt
        );

        if (q.answer) {
          const isDraft = Boolean(q.answer.isDraft);
          insertAnswer.run(
            q.answer.id,
            q.id,
            s.ownerId,
            q.answer.mode,
            q.answer.content,
            isDraft ? 1 : 0,
            q.answer.transcriptConfidence ?? null,
            s.createdAt,
            s.updatedAt
          );

          if (!isDraft) {
            const evalResult = evaluateWithSandbox({
              questionPrompt: q.prompt,
              competency: q.competency,
              roleTitle: s.roleTitle,
              difficulty: s.difficulty,
              focusArea: s.focusArea,
              answerContent: q.answer.content,
            });
            evaluatedScores.push(evalResult.overallScore);
            const evalId = `eval_${q.answer.id}`;
            insertEvaluation.run(
              evalId,
              q.answer.id,
              rubricId,
              evalResult.overallScore,
              evalResult.provider,
              evalResult.summary,
              evalResult.fairnessNote,
              s.updatedAt
            );
            evalResult.criteria.forEach((c, cIdx) => {
              insertFeedback.run(
                `fb_${q.answer!.id}_${cIdx}`,
                evalId,
                c.criterionName,
                c.score,
                c.evidenceQuote,
                c.actionableTip
              );
            });
          }
        }

        if (q.followUp) {
          insertQuestion.run(
            q.followUp.id,
            s.id,
            q.id,
            q.followUp.prompt,
            q.followUp.category,
            q.followUp.competency,
            q.followUp.estimatedMinutes,
            idx * 10 + 1,
            0,
            q.followUp.rationale,
            s.updatedAt
          );

          if (q.followUp.answer) {
            insertAnswer.run(
              q.followUp.answer.id,
              q.followUp.id,
              s.ownerId,
              q.followUp.answer.mode,
              q.followUp.answer.content,
              0,
              q.followUp.answer.transcriptConfidence ?? null,
              s.updatedAt,
              s.updatedAt
            );
            const evalResult = evaluateWithSandbox({
              questionPrompt: q.followUp.prompt,
              competency: q.followUp.competency,
              roleTitle: s.roleTitle,
              difficulty: s.difficulty,
              focusArea: s.focusArea,
              answerContent: q.followUp.answer.content,
            });
            evaluatedScores.push(evalResult.overallScore);
            const evalId = `eval_${q.followUp.answer.id}`;
            insertEvaluation.run(
              evalId,
              q.followUp.answer.id,
              rubricId,
              evalResult.overallScore,
              evalResult.provider,
              evalResult.summary,
              evalResult.fairnessNote,
              s.updatedAt
            );
            evalResult.criteria.forEach((c, cIdx) => {
              insertFeedback.run(
                `fb_${q.followUp!.answer!.id}_${cIdx}`,
                evalId,
                c.criterionName,
                c.score,
                c.evidenceQuote,
                c.actionableTip
              );
            });
          }
        }
      });

      if (evaluatedScores.length > 0) {
        const avg = Math.round(
          evaluatedScores.reduce((sum, score) => sum + score, 0) / evaluatedScores.length
        );
        db.prepare('UPDATE Session SET overallScore = ? WHERE id = ?').run(avg, s.id);
      }

      if (s.coachNotes) {
        for (const n of s.coachNotes) {
          insertCoachNote.run(n.id, s.id, n.content, n.at, n.at);
        }
      }
    }
  });

  return { seeded: true, message: 'Seeded fictional demo accounts and 5 interview sessions.' };
}

// Allow standalone execution: npx tsx server/seed.ts
const invokedDirectly =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('server/seed.ts');

if (invokedDirectly) {
  const db = getDb();
  const res = seedDatabase(db);
  console.log(res.message);
}
