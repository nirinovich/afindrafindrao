import type { CfEnv } from './cf-env';

/**
 * Fixed-window D1 counters (table `rate_limits`, migration 0003).
 * Keyed by caller-chosen strings (IP + action + identity); never stores
 * raw passwords or tokens.
 */

export interface RateLimitResult {
  allowed: boolean;
  /** Attempts remaining in the current window (0 when blocked). */
  remaining: number;
  retryAfterSeconds: number;
}

interface RateLimitRow {
  count: number;
  window_start: number;
}

export async function checkRateLimit(
  db: CfEnv['DB'],
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): Promise<RateLimitResult> {
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const row = await db
    .prepare('SELECT count, window_start FROM rate_limits WHERE key = ? LIMIT 1')
    .bind(key)
    .first<RateLimitRow>();

  if (!row || row.window_start < windowStart) {
    await db
      .prepare(
        `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
         ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`
      )
      .bind(key, windowStart)
      .run();
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }

  const nextCount = row.count + 1;
  await db
    .prepare('UPDATE rate_limits SET count = ? WHERE key = ?')
    .bind(nextCount, key)
    .run();

  if (nextCount > limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000)),
    };
  }
  return { allowed: true, remaining: limit - nextCount, retryAfterSeconds: 0 };
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}

export function rateLimitedResponse(retryAfterSeconds: number): Response {
  return new Response(
    JSON.stringify({
      success: false,
      error: 'Trop de tentatives. Veuillez réessayer plus tard.',
      code: 'RATE_LIMITED',
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Retry-After': String(retryAfterSeconds),
      },
    }
  );
}

/** Limits: generous for humans, hostile to credential guessing. */
export const RATE_LIMITS = {
  login: { limit: 10, windowMs: 15 * 60 * 1000 },
  register: { limit: 10, windowMs: 15 * 60 * 1000 },
  unlock: { limit: 10, windowMs: 15 * 60 * 1000 },
  deploy: { limit: 30, windowMs: 60 * 60 * 1000 },
} as const;
