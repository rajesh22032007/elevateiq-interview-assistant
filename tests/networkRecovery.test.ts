import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearLocalDraft,
  loadLocalDraft,
  retryWithBackoff,
  saveLocalDraft,
} from '../src/lib/api.js';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

describe('Network Failure Recovery & Draft Preservation', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('preserves pending drafts locally when sync fails and clears after confirmed submit', () => {
    const qId = 'q_test_resilience';
    saveLocalDraft(qId, {
      content: 'Situation: API outage impacted 12% of checkout requests.',
      mode: 'TEXT',
      transcriptConfidence: null,
      savedAt: '2026-12-22T06:00:00.000Z',
      pendingSync: true,
    });

    const loaded = loadLocalDraft(qId);
    expect(loaded).not.toBeNull();
    expect(loaded?.pendingSync).toBe(true);
    expect(loaded?.content).toContain('12% of checkout requests');

    clearLocalDraft(qId);
    expect(loadLocalDraft(qId)).toBeNull();
  });

  it('recovers transient network errors via retryWithBackoff', async () => {
    let attempts = 0;
    const result = await retryWithBackoff(async () => {
      attempts++;
      if (attempts < 3) {
        throw new Error('ECONNRESET');
      }
      return { ok: true, score: 84 };
    }, 2);

    expect(attempts).toBe(3);
    expect(result).toEqual({ ok: true, score: 84 });
  });

  it('throws final error if retries are exhausted', async () => {
    let attempts = 0;
    await expect(
      retryWithBackoff(async () => {
        attempts++;
        throw new Error('Persistent outage');
      }, 1)
    ).rejects.toThrow('Persistent outage');
    expect(attempts).toBe(2);
  });
});
