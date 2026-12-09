import type { APIRoute } from 'astro';
import { getCfEnv } from '../../../lib/cf-env';
import { deleteSession } from '../../../lib/auth';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    const env = await getCfEnv();
    const clearCookie = await deleteSession(env.DB, request.headers.get('cookie'));
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': clearCookie,
      },
    });
  } catch (err) {
    console.error('Logout error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Erreur serveur.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
