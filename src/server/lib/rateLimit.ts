type Bucket = number[];

const buckets = new Map<string, Bucket>();

export const LOGIN_LIMIT = 10;
export const FORGOT_PASSWORD_LIMIT = 5;
export const RESET_PASSWORD_LIMIT = 10;
export const AUTH_WINDOW_MS = 15 * 60 * 1000;

/** Returns true when the action is allowed. */
export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): boolean {
  const recent = (buckets.get(key) ?? []).filter((timestamp) => now - timestamp < windowMs);
  if (recent.length >= limit) {
    buckets.set(key, recent);
    return false;
  }
  recent.push(now);
  buckets.set(key, recent);
  return true;
}

export function resetRateLimits(): void {
  buckets.clear();
}
