import type { DifficultyLevel, FocusArea } from '../shared/constants.js';

export interface GeneratedQuestionSpec {
  prompt: string;
  category: string;
  competency: string;
  estimatedMinutes: number;
  followUpRationale?: string;
}

const STOP_WORDS = new Set([
  'with', 'that', 'this', 'from', 'have', 'were', 'been', 'will', 'your', 'about',
  'into', 'over', 'also', 'more', 'than', 'using', 'built', 'worked', 'team', 'years',
  'experience', 'including', 'across', 'through', 'their', 'which', 'would', 'should',
  'could', 'some', 'very', 'well', 'high', 'based', 'role', 'skills', 'summary',
  'project', 'projects', 'managed', 'led', 'developed', 'created', 'strong', 'good',
]);

export function extractResumeKeywords(resumeContext: string, maxKeywords = 3): string[] {
  if (!resumeContext || resumeContext.trim().length < 15) return [];

  // Prioritize capitalized technology / product / domain terms and hyphenated identifiers.
  const tokenRegex = /\b[A-Za-z][A-Za-z0-9.+#/-]{2,22}\b/g;
  const counts = new Map<string, number>();

  const matches = resumeContext.match(tokenRegex) || [];
  for (const raw of matches) {
    const lower = raw.toLowerCase();
    if (STOP_WORDS.has(lower)) continue;
    if (/^\d+$/.test(lower)) continue;
    const isTechLike = /[A-Z0-9.#+/]/.test(raw.slice(1)) || /^(react|node|sql|aws|api|cicd|kpis|ats|okr|ux|grpc|redis|kafka|next|vue|python|java|docker|kubernetes|terraform|graphql|postgres|typescript)$/i.test(raw);
    const boost = isTechLike ? 3 : 1;
    counts.set(raw, (counts.get(raw) || 0) + boost);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxKeywords)
    .map(([word]) => word);
}

interface TemplateQuestion {
  prompt: (ctx: { role: string; difficulty: DifficultyLevel; focus: FocusArea; keyword: string | null }) => string;
  category: string;
  competency: string;
  baseMinutes: number;
}

const QUESTION_TEMPLATES: Record<FocusArea, TemplateQuestion[]> = {
  Technical: [
    {
      category: 'Architecture & Debugging',
      competency: 'Root-Cause Analysis',
      baseMinutes: 6,
      prompt: ({ role, difficulty, keyword }) =>
        keyword
          ? `As a ${difficulty} ${role}, walk through a high-impact production issue or bottleneck you diagnosed involving ${keyword}. What instrumentation did you use, what trade-offs shaped your fix, and what measurable outcome did it achieve?`
          : `As a ${difficulty} ${role}, walk through a complex production bug or performance bottleneck you diagnosed end to end. What instrumentation did you use, what trade-offs shaped your fix, and what measurable outcome did it achieve?`,
    },
    {
      category: 'Core Engineering',
      competency: 'Technical Trade-Offs',
      baseMinutes: 6,
      prompt: ({ role, difficulty, keyword }) =>
        keyword
          ? `Describe a technical decision you made around ${keyword} as a ${role} where speed, reliability, and maintainability conflicted. How did you evaluate options and align stakeholders at a ${difficulty} scope?`
          : `Describe a technical decision you made as a ${role} where delivery speed, reliability, and maintainability conflicted. How did you compare alternatives and validate the final choice?`,
    },
    {
      category: 'Quality & Testing',
      competency: 'Engineering Execution',
      baseMinutes: 5,
      prompt: ({ role, difficulty }) =>
        `How do you design your testing, code review, and rollout strategy to reduce regressions when shipping critical ${role} changes at the ${difficulty} level? Share a concrete example and result.`,
    },
    {
      category: 'Performance & Reliability',
      competency: 'Optimization',
      baseMinutes: 6,
      prompt: ({ role, keyword }) =>
        keyword
          ? `Tell me about a time you significantly improved performance, cost efficiency, or reliability in a system using ${keyword}. Which baseline metrics did you track before and after?`
          : `Tell me about a time you improved application performance, cost efficiency, or reliability for a ${role} deliverable. What baseline metrics did you capture before and after the change?`,
    },
    {
      category: 'API & Data Design',
      competency: 'Schema & Interface Design',
      baseMinutes: 5,
      prompt: ({ difficulty }) =>
        `Describe a time you designed or refactored a contract, API, or data model expected to evolve over time at ${difficulty} scope. How did you preserve backward compatibility and prevent failure modes?`,
    },
  ],
  Behavioral: [
    {
      category: 'Cross-Functional Influence',
      competency: 'Stakeholder Alignment',
      baseMinutes: 5,
      prompt: ({ role, difficulty, keyword }) =>
        keyword
          ? `Tell me about a time as a ${difficulty} ${role} when you disagreed with a partner team on a priority or approach involving ${keyword}. How did you navigate the disagreement and what resulted?`
          : `Tell me about a time as a ${difficulty} ${role} when you disagreed with a stakeholder or peer on an important priority. How did you build alignment and what was the outcome?`,
    },
    {
      category: 'Ambiguity & Ownership',
      competency: 'Bias for Action',
      baseMinutes: 5,
      prompt: ({ difficulty }) =>
        `Describe a high-ambiguity initiative where requirements shifted midway through execution. What steps did you take to clarify scope, communicate risks, and deliver measurable value at ${difficulty} expectations?`,
    },
    {
      category: 'Growth & Accountability',
      competency: 'Learning Agility',
      baseMinutes: 4,
      prompt: () =>
        `Share a situation where a decision or rollout did not go as planned. How did you take ownership, communicate transparently, and change your process afterward?`,
    },
    {
      category: 'Leadership & Mentoring',
      competency: 'Raising the Bar',
      baseMinutes: 5,
      prompt: ({ difficulty }) =>
        `Give an example of how you elevated team effectiveness, mentored a colleague, or improved an onboarding/delivery process appropriate for a ${difficulty} contributor.`,
    },
    {
      category: 'Prioritization',
      competency: 'Execution Under Pressure',
      baseMinutes: 5,
      prompt: ({ role }) =>
        `Walk through a tight deadline or competing set of ${role} deliverables where you had to say no or renegotiate scope. What criteria guided your decision and what impact did it have?`,
    },
  ],
  'System Design': [
    {
      category: 'Scalable Architecture',
      competency: 'System Decomposition',
      baseMinutes: 8,
      prompt: ({ role, difficulty, keyword }) =>
        keyword
          ? `Design a resilient, observable platform workflow relevant to a ${difficulty} ${role} that incorporates ${keyword}. Outline requirements, core components, bottlenecks, data flow, and how you would phase delivery.`
          : `Design a resilient, observable workflow relevant to a ${difficulty} ${role} that handles a 10x traffic spike without losing data. Cover requirements, component boundaries, bottlenecks, and trade-offs.`,
    },
    {
      category: 'Reliability & Failure Handling',
      competency: 'Fault Tolerance',
      baseMinutes: 7,
      prompt: ({ difficulty }) =>
        `Describe how you architect idempotency, retries, backpressure, and graceful degradation in a distributed service or multi-step workflow. Give a concrete scenario at ${difficulty} depth.`,
    },
    {
      category: 'Data & Caching Strategy',
      competency: 'Storage & Consistency',
      baseMinutes: 7,
      prompt: ({ keyword }) =>
        keyword
          ? `Walk through how you would model consistency, caching, and invalidation for a read-heavy feature incorporating ${keyword}. What SLIs/SLOs would tell you the design is working?`
          : `Walk through how you choose between caching layers, relational storage, and asynchronous queues for a read-heavy feature. What SLIs/SLOs and trade-offs guide your decision?`,
    },
    {
      category: 'Security & Governance',
      competency: 'Secure-by-Design',
      baseMinutes: 6,
      prompt: () =>
        `How do you embed authorization checks, audit logging, input validation, and secret isolation into a new architecture before launch? Cite a concrete pattern you implemented.`,
    },
  ],
  'HR/Culture': [
    {
      category: 'Role Motivation',
      competency: 'Values & Alignment',
      baseMinutes: 4,
      prompt: ({ role, difficulty, keyword }) =>
        keyword
          ? `Looking at your background with ${keyword}, what makes this ${difficulty} ${role} opportunity the right next chapter for your growth, and how do you measure success in your first 90 days?`
          : `What attracts you to a ${difficulty} ${role} role at this stage of your career, and what concrete outcomes would define a successful first 90 days for you?`,
    },
    {
      category: 'Inclusive Collaboration',
      competency: 'Psychological Safety',
      baseMinutes: 5,
      prompt: () =>
        `Tell me about a time you helped ensure quieter voices or differing viewpoints were heard during a consequential decision. How did that improve the final outcome?`,
    },
    {
      category: 'Feedback & Coaching',
      competency: 'Self-Awareness',
      baseMinutes: 4,
      prompt: () =>
        `Describe constructive feedback you received that changed how you collaborate or communicate with stakeholders. What specific habit did you build, and how did you measure improvement?`,
    },
    {
      category: 'Conflict Resolution',
      competency: 'Constructive Candor',
      baseMinutes: 5,
      prompt: () =>
        `Walk through a time when interpersonal tension or unclear ownership slowed down a team goal. How did you address the issue professionally and restore momentum?`,
    },
  ],
};

function difficultyTimeAdjust(difficulty: DifficultyLevel): number {
  switch (difficulty) {
    case 'Junior':
      return 0;
    case 'Mid':
      return 1;
    case 'Senior':
      return 2;
    case 'Staff':
      return 3;
  }
}

export function generateTailoredQuestions(params: {
  roleTitle: string;
  difficulty: DifficultyLevel;
  focusArea: FocusArea;
  resumeContext?: string;
  count?: number;
  excludePrompts?: string[];
}): GeneratedQuestionSpec[] {
  const count = Math.min(Math.max(params.count ?? 3, 1), 6);
  const pool = QUESTION_TEMPLATES[params.focusArea] || QUESTION_TEMPLATES.Behavioral;
  const keywords = extractResumeKeywords(params.resumeContext || '', 4);
  const excluded = new Set((params.excludePrompts || []).map((p) => p.toLowerCase().trim()));
  const timeBump = difficultyTimeAdjust(params.difficulty);

  const available = pool.filter((tpl, idx) => {
    const candidate = tpl.prompt({
      role: params.roleTitle,
      difficulty: params.difficulty,
      focus: params.focusArea,
      keyword: keywords[idx % Math.max(keywords.length, 1)] || null,
    });
    return !excluded.has(candidate.toLowerCase().trim());
  });

  const source = available.length >= count ? available : pool;
  const selected: GeneratedQuestionSpec[] = [];

  for (let i = 0; i < count; i++) {
    const tpl = source[i % source.length];
    const keyword = keywords.length > 0 ? keywords[i % keywords.length] : null;
    selected.push({
      prompt: tpl.prompt({
        role: params.roleTitle,
        difficulty: params.difficulty,
        focus: params.focusArea,
        keyword,
      }),
      category: tpl.category,
      competency: tpl.competency,
      estimatedMinutes: Math.min(tpl.baseMinutes + timeBump, 15),
    });
  }

  return selected;
}

export function generateFollowUpQuestions(params: {
  parentPrompt: string;
  competency: string;
  roleTitle: string;
  difficulty: DifficultyLevel;
  answerContent: string;
  criterionScores: Array<{ criterionName: string; score: number; evidenceQuote: string }>;
}): GeneratedQuestionSpec[] {
  const sorted = [...params.criterionScores].sort((a, b) => a.score - b.score);
  const weakest = sorted[0];
  const strongest = sorted[sorted.length - 1];
  const followUps: GeneratedQuestionSpec[] = [];

  // 1. Always probe the weakest criterion constructively.
  if (weakest) {
    const weaknessPrompts: Record<string, { prompt: string; category: string; competency: string; rationale: string }> = {
      'Evidence/Impact': {
        prompt: `You mentioned "${weakest.evidenceQuote.slice(0, 90)}" — what specific before/after metrics, adoption figures, or time/cost savings proved that your approach succeeded?`,
        category: 'Follow-Up · Metrics Probe',
        competency: 'Quantified Impact',
        rationale: `Probes measurable outcomes to strengthen Evidence/Impact (scored ${weakest.score}/5).`,
      },
      'STAR Structure': {
        prompt: `To sharpen the narrative around "${weakest.evidenceQuote.slice(0, 90)}", what was the exact baseline problem (Situation) and your personal responsibility (Task) versus the broader team's work?`,
        category: 'Follow-Up · Structure Probe',
        competency: 'Individual Ownership',
        rationale: `Clarifies Situation/Task boundaries to strengthen STAR Structure (scored ${weakest.score}/5).`,
      },
      'Technical Depth': {
        prompt: `Building on "${weakest.evidenceQuote.slice(0, 90)}", what alternative approach did you seriously consider and reject, and what failure mode or edge case did your final design have to handle?`,
        category: 'Follow-Up · Depth Probe',
        competency: 'Trade-Off Analysis',
        rationale: `Explores engineering trade-offs and edge cases to deepen Technical Depth (scored ${weakest.score}/5).`,
      },
      'Clarity & Conciseness': {
        prompt: `If you had 30 seconds to brief an executive on the outcome you described in "${weakest.evidenceQuote.slice(0, 90)}", how would you summarize the key decision and impact in two sentences?`,
        category: 'Follow-Up · Executive Summary',
        competency: 'Concise Communication',
        rationale: `Practices crisp synthesis to improve Clarity & Conciseness (scored ${weakest.score}/5).`,
      },
      Relevance: {
        prompt: `Connecting back to ${params.competency} for a ${params.difficulty} ${params.roleTitle}, how does what you shared in "${weakest.evidenceQuote.slice(0, 90)}" directly prepare you for the core responsibilities of this role?`,
        category: 'Follow-Up · Role Fit Probe',
        competency: params.competency,
        rationale: `Re-anchors the example tightly to the prompt competency (Relevance scored ${weakest.score}/5).`,
      },
    };

    const chosen = weaknessPrompts[weakest.criterionName] || weaknessPrompts['Evidence/Impact'];
    followUps.push({
      prompt: chosen.prompt,
      category: chosen.category,
      competency: chosen.competency,
      estimatedMinutes: 3,
      followUpRationale: chosen.rationale,
    });
  }

  // 2. Second follow-up expands on the strongest point or tests scale/repeatability.
  if (strongest && strongest.criterionName !== weakest?.criterionName) {
    followUps.push({
      prompt: `Your strongest signal was around "${strongest.evidenceQuote.slice(0, 90)}" — if you had to repeat that approach across three times the scope or hand it off to a new team next quarter, what would you standardize or change first?`,
      category: 'Follow-Up · Scale & Repeatability',
      competency: `${params.difficulty} Scope Thinking`,
      estimatedMinutes: 4,
      followUpRationale: `Extends your strongest dimension (${strongest.criterionName}: ${strongest.score}/5) to test repeatability at ${params.difficulty} scope.`,
    });
  }

  return followUps.slice(0, 2);
}
