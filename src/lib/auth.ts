import type { CfEnv, UserRecord } from './cf-env';
import { generateToken, hashToken } from './security';

export const SESSION_COOKIE_NAME = 'af_session';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

function parseCookies(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) result[key] = val;
  }
  return result;
}

export async function createSession(
  db: CfEnv['DB'],
  userId: string
): Promise<{ rawToken: string; cookieHeader: string }> {
  const rawToken = generateToken();
  const tokenHash = await hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  await db
    .prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(tokenHash, userId, expiresAt, now.toISOString())
    .run();

  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const cookieHeader = `${SESSION_COOKIE_NAME}=${rawToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
  return { rawToken, cookieHeader };
}

export async function deleteSession(db: CfEnv['DB'], cookieHeader: string | null): Promise<string> {
  const cookies = parseCookies(cookieHeader);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (rawToken) {
    const tokenHash = await hashToken(rawToken);
    await db.prepare('DELETE FROM sessions WHERE id = ?').bind(tokenHash).run();
  }
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

export async function getCurrentUser(
  request: Request,
  db: CfEnv['DB']
): Promise<Pick<UserRecord, 'id' | 'email' | 'created_at' | 'plan'> | null> {
  const cookies = parseCookies(request.headers.get('cookie'));
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = await hashToken(rawToken);
  const row = await db
    .prepare(
      `SELECT u.id, u.email, u.created_at, u.plan, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ?
       LIMIT 1`
    )
    .bind(tokenHash)
    .first<{ id: string; email: string; created_at: string; plan?: string | null; expires_at: string }>();

  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE id = ?').bind(tokenHash).run();
    return null;
  }

  return { id: row.id, email: row.email, created_at: row.created_at, plan: row.plan ?? 'free' };
}
