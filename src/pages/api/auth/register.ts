import type { APIRoute } from 'astro';
import { getCfEnv } from '../../../lib/cf-env';
import { createSession } from '../../../lib/auth';
import { hashPassword, MAX_EMAIL_LENGTH, MAX_PASSWORD_LENGTH } from '../../../lib/security';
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

    if (!email || !email.includes('@') || email.length > MAX_EMAIL_LENGTH) {
      return new Response(
        JSON.stringify({ success: false, error: 'Adresse e-mail invalide.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (password.length > MAX_PASSWORD_LENGTH) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Le mot de passe ne peut pas dépasser ${MAX_PASSWORD_LENGTH} caractères.`,
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (password.length < 8) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Le mot de passe doit contenir au moins 8 caractères.',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const rate = await checkRateLimit(
      env.DB,
      `register:${clientIp(request)}:${email}`,
      RATE_LIMITS.register.limit,
      RATE_LIMITS.register.windowMs
    );
    if (!rate.allowed) return rateLimitedResponse(rate.retryAfterSeconds);

    // Hash before the existence check so timing does not distinguish
    // "e-mail already registered" from a fresh signup. (The explicit 409
    // response remains a deliberate UX tradeoff, now behind throttling.)
    const passwordHash = await hashPassword(password);

    const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
      .bind(email)
      .first<{ id: string }>();

    if (existing) {
      return new Response(
        JSON.stringify({ success: false, error: 'Un compte existe déjà avec cet e-mail.' }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const userId = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const createdAt = new Date().toISOString();

    try {
      await env.DB.prepare(
        'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)'
      )
        .bind(userId, email, passwordHash, createdAt)
        .run();
    } catch (insertErr) {
      // Lost a registration race: the UNIQUE constraint beat the pre-check.
      const msg = insertErr instanceof Error ? insertErr.message : String(insertErr);
      if (/UNIQUE|unique constraint/i.test(msg)) {
        return new Response(
          JSON.stringify({ success: false, error: 'Un compte existe déjà avec cet e-mail.' }),
          { status: 409, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw insertErr;
    }

    const { cookieHeader } = await createSession(env.DB, userId);

    return new Response(
      JSON.stringify({ success: true, user: { id: userId, email } }),
      {
        status: 201,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': cookieHeader,
        },
      }
    );
  } catch (err) {
    console.error('Register error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Erreur serveur.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
