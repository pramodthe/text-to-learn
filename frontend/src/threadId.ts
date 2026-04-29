const THREAD_PREFIX = "copilot.thread";

export function getOrCreateThreadId(scope: string): string {
  const key = `${THREAD_PREFIX}.${scope}`;
  const fallback = crypto.randomUUID();

  if (typeof window === "undefined") return fallback;

  try {
    const existing = window.localStorage.getItem(key);
    if (existing && existing.trim()) return existing;
    window.localStorage.setItem(key, fallback);
  } catch {
    return fallback;
  }

  return fallback;
}

export function resetThreadId(scope: string): string {
  const key = `${THREAD_PREFIX}.${scope}`;
  const next = crypto.randomUUID();

  if (typeof window === "undefined") return next;

  try {
    window.localStorage.setItem(key, next);
  } catch {
    return next;
  }

  return next;
}
