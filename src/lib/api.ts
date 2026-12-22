export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;
  isNetworkError: boolean;

  constructor(
    message: string,
    status: number,
    options?: { fieldErrors?: Record<string, string>; isNetworkError?: boolean }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = options?.fieldErrors;
    this.isNetworkError = Boolean(options?.isNetworkError);
  }
}

const SIM_FAILURE_KEY = 'elevateiq_simulate_network_failure';
const DRAFT_PREFIX = 'elevateiq_draft_';

export function isSimulatedFailureEnabled(): boolean {
  try {
    return localStorage.getItem(SIM_FAILURE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSimulatedFailureEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SIM_FAILURE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('elevateiq:sim-failure-changed', { detail: enabled }));
  } catch {
    // ignore storage quota errors
  }
}

export interface LocalDraft {
  content: string;
  mode: 'TEXT' | 'SPEECH';
  transcriptConfidence: number | null;
  savedAt: string;
  pendingSync: boolean;
}

export function saveLocalDraft(questionId: string, draft: LocalDraft): void {
  try {
    localStorage.setItem(`${DRAFT_PREFIX}${questionId}`, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalDraft(questionId: string): LocalDraft | null {
  try {
    const raw = localStorage.getItem(`${DRAFT_PREFIX}${questionId}`);
    if (!raw) return null;
    return JSON.parse(raw) as LocalDraft;
  } catch {
    return null;
  }
}

export function clearLocalDraft(questionId: string): void {
  try {
    localStorage.removeItem(`${DRAFT_PREFIX}${questionId}`);
  } catch {
    // ignore storage errors
  }
}

interface RequestOptions extends RequestInit {
  bypassSimulatedFailure?: boolean;
  skipAuthRedirect?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { bypassSimulatedFailure, ...fetchOpts } = options;
  const method = (fetchOpts.method || 'GET').toUpperCase();

  // Simulate transient network failure on write/practice calls when enabled for demo testing
  if (
    !bypassSimulatedFailure &&
    isSimulatedFailureEnabled() &&
    !path.startsWith('/api/auth') &&
    (method !== 'GET' || path.includes('/sessions'))
  ) {
    await new Promise((r) => setTimeout(r, 320));
    throw new ApiError(
      'Simulated network outage: could not reach the server. Your local draft is safely preserved—disable simulation or click Retry.',
      0,
      { isNetworkError: true }
    );
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...fetchOpts,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(fetchOpts.headers || {}),
      },
    });
  } catch {
    throw new ApiError(
      'Network connection interrupted. Your draft is safely preserved locally—please check your connection and retry.',
      0,
      { isNetworkError: true }
    );
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }

  if (!response.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `Request failed (${response.status}).`,
      response.status,
      {
        fieldErrors: data.fieldErrors as Record<string, string> | undefined,
      }
    );
  }

  return data as T;
}

export async function retryWithBackoff<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}
