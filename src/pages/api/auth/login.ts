import type { APIRoute } from 'astro';
import { getCfEnv, type UserRecord } from '../../../lib/cf-env';
import { createSession } from '../../../lib/auth';
import {
  DUMMY_PASSWORD_HASH,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  verifyPassword,
} from '../../../lib/security';
import { checkRateLimit, clientIp, rateLimitedResponse, RATE_LIMITS } from '../../../lib/rate-limit';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const env = await getCfEnv();
    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
    };

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password || email.length > MAX_EMAIL_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      return new Response(
        JSON.stringify({ success: false, error: 'E-mail et mot de passe requis.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const rate = await checkRateLimit(
      env.DB,
      `login:${clientIp(request)}:${email}`,
      RATE_LIMITS.login.limit,
      RATE_LIMITS.login.windowMs
    );
    if (!rate.allowed) return rateLimitedResponse(rate.retryAfterSeconds);

    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
      .bind(email)
      .first<UserRecord>();

    // Always run PBKDF2 — against a dummy hash when the account does not
    // exist — so response timing does not reveal registered e-mails.
    const passwordOk = await verifyPassword(password, user ? user.password_hash : DUMMY_PASSWORD_HASH);
    if (!user || !passwordOk) {
      return new Response(
        JSON.stringify({ success: false, error: 'Identifiants incorrects.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const { cookieHeader } = await createSession(env.DB, user.id);

    return new Response(
      JSON.stringify({ success: true, user: { id: user.id, email: user.email } }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': cookieHeader,
        },
      }
    );
  } catch (err) {
    console.error('Login error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Erreur serveur.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
