# ElevateIQ — AI Interview Assistant & Evidence-Based Rubric Evaluator

A production-grade, responsive full-stack web application for structured interview practice, evidence-cited HR/ATS rubric evaluation, and career coaching. Built for two roles: **Job Seekers** and **Practice Coaches**.

---

## Key Features

- **Role & Difficulty Setup (`/setup`)**: Select target role, seniority (`Junior` / `Mid` / `Senior` / `Staff`), interview focus (`Technical` / `Behavioral` / `System Design` / `HR/Culture`), and optional resume/portfolio context (paste or validated `.txt`/`.md` import up to 20 KB). Selections persist automatically.
- **Tailored Question Generation (`/session/:id`)**: Generates role-, level-, and resume-context-aware questions with category, target competency, and estimated minutes. Supports regeneration (before submission) and bookmarking.
- **Rich Text & Resilient Voice Answers**: Markdown-friendly editor with STAR cue helpers, live word count, estimated speaking time, and Web Speech API dictation with animated waveform visualizer. Automatically falls back to the text editor with a non-blocking banner if speech is unsupported, permission is denied, or recognition fails.
- **Mandatory Evidence-Cited & Fair Rubric Evaluation**: Scores 5 structured HR/ATS criteria (`Relevance`, `STAR Structure`, `Technical Depth`, `Clarity & Conciseness`, `Evidence/Impact`).
  - **Evidence Rule**: Every score MUST cite an exact verbatim substring quote from the submitted answer (verified programmatically before persisting).
  - **Fairness Rule**: Hard guardrails prohibit scoring or referencing protected traits (age, gender, accent, race/ethnicity, religion, disability, marital status, sexual orientation). Every `Feedback` record enforces `isProtectedTraitFree = 1`.
- **Contextual Follow-Up Probes**: Automatically generates 1–2 follow-up questions probing the weakest criterion and extending the strongest point inside the same session thread.
- **Searchable Practice History (`/history`)**: Filter by keyword, role, difficulty, status, date range, and score range with an inline detail drawer showing the full Q&A thread, rubric evidence quotes, coach notes, and status timeline.
- **Role-Aware Dashboards & Strict RBAC**:
  - **Job Seeker**: Personal readiness score meter, score trend chart, rubric breakdown bar chart, recent sessions, and quick-start practice.
  - **Practice Coach**: Assigned-candidate roster, review queue, coach notes, and status completion workflow. Server-side authorization prevents viewing or editing unauthorized records.
- **Resilience & Network Failure Simulation**: Toggle **Sim Failure** in the top bar to simulate API outages—drafts continue autosaving locally and retry buttons recover seamlessly without losing a single character.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Recharts, Lucide Icons, React Router v7
- **Backend**: Node.js (v22+/v26+), Express 5, TypeScript, Zod validation, Helmet, CORS, HttpOnly signed cookies (`scrypt` password hashing + HMAC-SHA256 tokens)
- **Database**: SQLite relational schema via Node's built-in `node:sqlite` (`DatabaseSync`) with WAL mode, `PRAGMA foreign_keys = ON`, `CHECK` constraints, indexes, and transactional writes (zero native addon build issues)
- **AI Evaluator**: Deterministic **Sandbox Evaluator** enabled out of the box (no API keys required), with clean server-side isolation for optional external LLM integration via `.env`
- **Testing**: Vitest (unit + full HTTP integration tests against an isolated in-memory SQLite database)

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Optional)
Copy `.env.example` to `.env`. Safe development defaults work immediately out of the box with `AI_PROVIDER=sandbox`.
```bash
cp .env.example .env
```

### 3. Seed & Run Development Servers
The server automatically runs schema migrations and idempotently seeds fictional demo data on startup. You can also seed explicitly:
```bash
npm run seed
npm run dev
```
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000` (proxied under `/api` in dev)

### 4. Production Build & Start
```bash
npm run build
npm start
```

### 5. Run Verification Tests & Typecheck
```bash
npm run typecheck
npm test
```

---

## Seeded Fictional Demo Accounts

All seeded records carry `isFictional = 1` and are visibly labeled as sandbox demo data to keep them distinct from real user records.

| Role | Name | Email | Password | Access Scope |
| --- | --- | --- | --- | --- |
| `SEEKER` | Alex Rivera (Demo Seeker) | `alex.seeker@demo.local` | `DemoPass123!` | Own sessions (3 seeded) |
| `COACH` | Priya Nair (Demo Coach) | `priya.coach@demo.local` | `CoachPass123!` | Assigned candidates (Alex & Maya) |
| `SEEKER` | Maya Chen (Demo Seeker) | `maya.seeker@demo.local` | `DemoPass123!` | Own session (assigned to Priya) |
| `SEEKER` | Jordan Lee (Unassigned) | `jordan.private@demo.local` | `PrivatePass123!` | Own session only (blocked from Priya) |

---

## Relational Database Schema

```mermaid
erDiagram
    User ||--o{ Session : owns
    User ||--o{ User : coaches
    User ||--o{ Answer : submits
    User ||--o{ CoachNote : writes
    User ||--o{ SessionStatusHistory : changes
    Session ||--o{ Question : contains
    Session ||--o{ SessionStatusHistory : tracks
    Session ||--o{ CoachNote : receives
    Question ||--o{ Question : follow_ups
    Question ||--o| Answer : answered_by
    Answer ||--o| Evaluation : evaluated_by
    Rubric ||--o{ Evaluation : scores_with
    Evaluation ||--|{ Feedback : produces
```

---

## API Endpoints

All endpoints except `/api/health`, `/api/auth/login`, `/api/auth/register`, and `/api/auth/logout` require authentication via signed HttpOnly cookie or `Authorization: Bearer <token>`.

| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check & active AI provider mode |
| `POST` | `/api/auth/register` | Public | Register a new `SEEKER` or `COACH` account |
| `POST` | `/api/auth/login` | Public | Sign in and receive HttpOnly session cookie + token |
| `POST` | `/api/auth/logout` | Public | Clear session cookie |
| `GET` | `/api/auth/me` | Any Auth | Return current authenticated user profile |
| `GET` | `/api/dashboard` | Any Auth | Role-aware dashboard metrics & chart series |
| `GET` | `/api/candidates` | `COACH` | List assigned candidates (`assignedCoachId = coach.id`) |
| `GET` | `/api/rubrics` | Any Auth | List active HR/ATS rubrics & criteria |
| `GET` | `/api/sessions` | Any Auth | Search & filter sessions (`search`, `role`, `difficulty`, `status`, `dateFrom`, `dateTo`, `minScore`, `maxScore`, `ownerId`) |
| `POST` | `/api/sessions` | `SEEKER` | Create session & generate tailored initial questions |
| `GET` | `/api/sessions/:id` | Owner or Assigned Coach | Full session detail, Q&A thread, feedback, coach notes & status timeline |
| `PATCH` | `/api/sessions/:id/status` | Owner or Assigned Coach | Transition status & append audit entry to `SessionStatusHistory` |
| `DELETE` | `/api/sessions/:id` | Owner (`SEEKER`) | Delete session and cascaded records |
| `POST` | `/api/sessions/:id/notes` | Assigned `COACH` | Add coaching note to an assigned candidate's session |
| `POST` | `/api/sessions/:id/questions/generate` | Owner (`SEEKER`) | Append additional tailored questions |
| `POST` | `/api/questions/:id/regenerate` | Owner (`SEEKER`) | Regenerate an unanswered top-level question |
| `PATCH` | `/api/questions/:id/bookmark` | Owner (`SEEKER`) | Toggle question bookmark |
| `PUT` | `/api/questions/:id/draft` | Owner (`SEEKER`) | Autosave text/speech draft |
| `POST` | `/api/questions/:id/answer` | Owner (`SEEKER`) | Submit answer, run evidence-cited evaluation & generate 1–2 follow-up probes |

---

## Security & Fairness Notes

- Passwords are hashed using Node's `crypto.scryptSync` with random 16-byte salts and compared using `crypto.timingSafeEqual`.
- No API keys or server secrets are exposed in client bundles (`vite` only bundles `src/`).
- Every client and server request validates strict length, enum, and file-type limits via Zod.
- Every evaluation passes `verifyEvaluationInvariants()` before writing to the database to guarantee verbatim quote grounding and zero protected-trait scoring.
