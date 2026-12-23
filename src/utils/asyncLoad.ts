export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface SectionLoadState {
  status: LoadStatus;
  error: string | null;
  updatedAt: number | null;
}

export const INITIAL_SECTION_STATE: SectionLoadState = {
  status: 'idle',
  error: null,
  updatedAt: null,
};

export function createSectionState(
  status: LoadStatus,
  error: string | null = null,
  updatedAt: number | null = null
): SectionLoadState {
  return { status, error, updatedAt };
}

export class RequestTimeoutError extends Error {
  readonly timeoutMs: number;
  readonly label: string;

  constructor(label: string, timeoutMs: number) {
    super(`${label} timed out after ${Math.round(timeoutMs / 1000)}s. Please retry.`);
    this.name = 'RequestTimeoutError';
    this.label = label;
    this.timeoutMs = timeoutMs;
  }
}

/**
 * Races an async operation against a timeout so slow mobile connections
 * transition into a recoverable error state instead of spinning forever.
 */
export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = 'Request'
): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }

  let timerId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      reject(new RequestTimeoutError(label, timeoutMs));
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId !== null) {
      clearTimeout(timerId);
    }
  });
}

export function isCacheFresh(
  updatedAt: number | null | undefined,
  ttlMs: number,
  now = Date.now()
): boolean {
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return false;
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) return false;
  return now - updatedAt >= 0 && now - updatedAt < ttlMs;
}

export interface DeduplicatedCacheEntry<T> {
  value?: T;
  updatedAt: number | null;
  inFlight: Promise<T> | null;
}

export interface DeduplicatedLoader<T> {
  load: (options?: { force?: boolean; now?: number }) => Promise<T>;
  getSnapshot: () => { hasValue: boolean; value?: T; updatedAt: number | null };
  invalidate: () => void;
}

/**
 * Creates a deduplicated, TTL-cached async loader keyed to a single logical resource.
 * Concurrent callers share the same in-flight promise so route changes never spam duplicate reads.
 */
export function createDeduplicatedLoader<T>(
  fetcher: () => Promise<T>,
  ttlMs = 60_000
): DeduplicatedLoader<T> {
  const entry: DeduplicatedCacheEntry<T> = {
    updatedAt: null,
    inFlight: null,
  };

  return {
    load: (options) => {
      const now = options?.now ?? Date.now();
      const force = Boolean(options?.force);

      if (!force && entry.updatedAt !== null && isCacheFresh(entry.updatedAt, ttlMs, now)) {
        return Promise.resolve(entry.value as T);
      }

      if (entry.inFlight) {
        return entry.inFlight;
      }

      const run = fetcher()
        .then((result) => {
          entry.value = result;
          entry.updatedAt = Date.now();
          return result;
        })
        .finally(() => {
          entry.inFlight = null;
        });

      entry.inFlight = run;
      return run;
    },

    getSnapshot: () => ({
      hasValue: entry.updatedAt !== null,
      value: entry.value,
      updatedAt: entry.updatedAt,
    }),

    invalidate: () => {
      entry.updatedAt = null;
      entry.value = undefined;
    },
  };
}

/**
 * Returns true when an async response sequence matches the latest issued sequence.
 */
export function isCurrentRequestSeq(requestSeq: number, latestSeq: number): boolean {
  return requestSeq === latestSeq;
}
