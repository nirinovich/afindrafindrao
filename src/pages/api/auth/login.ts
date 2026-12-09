import type { APIRoute } from 'astro';
import { getCfEnv, type UserRecord } from '../../../lib/cf-env';
import { createSession } from '../../../lib/auth';
import { verifyPassword } from '../../../lib/security';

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

    if (!email || !password) {
      return new Response(
        JSON.stringify({ success: false, error: 'E-mail et mot de passe requis.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
      .bind(email)
      .first<UserRecord>();

    if (!user || !(await verifyPassword(password, user.password_hash))) {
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
