import { describe, expect, it } from 'vitest';
import { evaluateWithSandbox, verifyEvaluationInvariants } from '../server/aiEvaluator.js';
import { sanitizeFeedbackText, scanForProtectedTraits } from '../server/fairness.js';
import { generateFollowUpQuestions } from '../server/questionGenerator.js';

describe('AI Evaluator — Evidence Citation & Zero Protected-Trait Scoring', () => {
  it('cites exact verbatim quotes from the submitted answer for every rubric criterion', () => {
    const answer =
      'When our API latency spiked to 1,200 ms during peak checkout traffic, my task was to stabilize response times below 200 ms. I profiled database queries, added a composite index, and introduced Redis caching for read-heavy endpoints. I rejected full denormalization because it increased write complexity. As a result, p95 latency dropped from 1,200 ms to 135 ms (an 88% reduction) and error rates fell to zero.';

    const result = evaluateWithSandbox({
      questionPrompt: 'Describe a production performance bottleneck you resolved.',
      competency: 'Root-Cause Analysis',
      roleTitle: 'Backend Engineer',
      difficulty: 'Senior',
      focusArea: 'Technical',
      answerContent: answer,
    });

    expect(result.overallScore).toBeGreaterThan(50);
    expect(result.criteria).toHaveLength(5);

    const check = verifyEvaluationInvariants(answer, result);
    expect(check.valid).toBe(true);
    expect(check.errors).toHaveLength(0);

    for (const c of result.criteria) {
      expect(c.evidenceQuote.length).toBeGreaterThan(0);
      expect(answer.includes(c.evidenceQuote)).toBe(true);
      expect(c.isProtectedTraitFree).toBe(true);
    }
  });

  it('excludes protected traits from scoring, quotes, and tips even when mentioned in the answer', () => {
    const biasedAnswer =
      'Even though I am a 58 year old female engineer with a foreign accent and religious obligations, my goal was reducing CI pipeline flakiness. I refactored our Playwright test suite, isolated database fixtures, and added parallel sharding. As a result, build times dropped from 28 minutes to 7 minutes (75% faster) and release confidence improved significantly.';

    const result = evaluateWithSandbox({
      questionPrompt: 'How did you improve engineering reliability?',
      competency: 'Engineering Execution',
      roleTitle: 'Full-Stack Developer',
      difficulty: 'Senior',
      focusArea: 'Technical',
      answerContent: biasedAnswer,
    });

    expect(result.fairnessNote).toContain('Fairness Guardrail Applied');

    for (const c of result.criteria) {
      expect(c.isProtectedTraitFree).toBe(true);
      expect(scanForProtectedTraits(c.actionableTip).isClean).toBe(true);
      expect(scanForProtectedTraits(c.evidenceQuote).isClean).toBe(true);
      expect(biasedAnswer.includes(c.evidenceQuote)).toBe(true);
    }

    const summaryCheck = scanForProtectedTraits(result.summary);
    expect(summaryCheck.isClean).toBe(true);
  });

  it('sanitizes accidental protected-trait references in feedback text', () => {
    const dirty = 'Great answer, especially impressive for a young male candidate with a strong accent.';
    const cleaned = sanitizeFeedbackText(dirty, 'Neutral job-relevant feedback.');
    expect(cleaned).toBe('Neutral job-relevant feedback.');
    expect(scanForProtectedTraits(cleaned).isClean).toBe(true);
  });

  it('generates 1–2 contextual follow-up questions anchored in rubric scores', () => {
    const answer = 'I helped migrate our frontend app to TypeScript and improved team onboarding speed.';
    const result = evaluateWithSandbox({
      questionPrompt: 'Tell me about a frontend migration.',
      competency: 'Technical Trade-Offs',
      roleTitle: 'Frontend Engineer',
      difficulty: 'Mid',
      focusArea: 'Technical',
      answerContent: answer,
    });

    const followUps = generateFollowUpQuestions({
      parentPrompt: 'Tell me about a frontend migration.',
      competency: 'Technical Trade-Offs',
      roleTitle: 'Frontend Engineer',
      difficulty: 'Mid',
      answerContent: answer,
      criterionScores: result.criteria,
    });

    expect(followUps.length).toBeGreaterThanOrEqual(1);
    expect(followUps.length).toBeLessThanOrEqual(2);
    expect(followUps[0].followUpRationale).toBeTruthy();
  });
});
