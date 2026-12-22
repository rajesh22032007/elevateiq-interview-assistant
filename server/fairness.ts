import { PROTECTED_TRAIT_PATTERNS } from '../shared/constants.js';

export interface FairnessCheckResult {
  isClean: boolean;
  detectedTraits: string[];
  matchedTerms: string[];
}

/**
 * Scans evaluator feedback or answer text for protected trait references.
 * Uses strict boundary-matched patterns for age, gender, accent, race/ethnicity,
 * religion, disability, marital status, and sexual orientation.
 */
export function scanForProtectedTraits(text: string): FairnessCheckResult {
  if (!text) {
    return { isClean: true, detectedTraits: [], matchedTerms: [] };
  }

  const detectedTraits = new Set<string>();
  const matchedTerms = new Set<string>();

  for (const { trait, pattern } of PROTECTED_TRAIT_PATTERNS) {
    const freshPattern = new RegExp(pattern.source, pattern.flags);
    const matches = text.match(freshPattern);
    if (matches && matches.length > 0) {
      detectedTraits.add(trait);
      for (const m of matches) {
        matchedTerms.add(m.toLowerCase());
      }
    }
  }

  return {
    isClean: detectedTraits.size === 0,
    detectedTraits: Array.from(detectedTraits),
    matchedTerms: Array.from(matchedTerms),
  };
}

/**
 * Strips any accidental protected-trait references from generated feedback text
 * and ensures a neutral, strictly job-relevant replacement message.
 */
export function sanitizeFeedbackText(text: string, fallback: string): string {
  const check = scanForProtectedTraits(text);
  if (check.isClean) return text.trim();

  let sanitized = text;
  for (const { pattern } of PROTECTED_TRAIT_PATTERNS) {
    const freshPattern = new RegExp(pattern.source, pattern.flags);
    sanitized = sanitized.replace(freshPattern, '[redacted]');
  }

  if (sanitized.includes('[redacted]')) {
    return fallback;
  }
  return sanitized.trim();
}

/**
 * Selects a neutral evidence quote from the candidate's answer that avoids
 * protected traits wherever possible, while remaining an EXACT substring
 * of the submitted answer.
 */
export function pickFairEvidenceQuote(answer: string, preferred: string): string {
  const trimmedAnswer = answer.trim();
  if (!trimmedAnswer) return '';

  const exactPreferred =
    preferred && trimmedAnswer.includes(preferred) && scanForProtectedTraits(preferred).isClean;
  if (exactPreferred) return preferred;

  // Split into sentences and prefer the first clean, informative sentence.
  const sentences = trimmedAnswer
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);

  for (const s of sentences) {
    if (scanForProtectedTraits(s).isClean && trimmedAnswer.includes(s)) {
      return s.slice(0, 220).trim();
    }
  }

  // Fallback: take a clean slice of words that definitely occurs in the answer.
  const words = trimmedAnswer.split(/\s+/);
  for (let start = 0; start < words.length; start++) {
    const slice = words.slice(start, start + 14).join(' ');
    if (slice.length > 0 && trimmedAnswer.includes(slice) && scanForProtectedTraits(slice).isClean) {
      return slice;
    }
  }

  // Last resort: return exact neutral substring indicator only if answer contains solely sensitive terms.
  return trimmedAnswer.slice(0, 80);
}
