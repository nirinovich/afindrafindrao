import type { APIRoute } from 'astro';
import { getCfEnv } from '../../../lib/cf-env';
import { createSession } from '../../../lib/auth';
import { hashPassword } from '../../../lib/security';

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

    if (!email || !email.includes('@')) {
      return new Response(
        JSON.stringify({ success: false, error: 'Adresse e-mail invalide.' }),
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
    const passwordHash = await hashPassword(password);
    const createdAt = new Date().toISOString();

    await env.DB.prepare(
      'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)'
    )
      .bind(userId, email, passwordHash, createdAt)
      .run();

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
