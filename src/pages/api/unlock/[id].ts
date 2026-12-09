import type { APIRoute } from 'astro';
import { getCfEnv } from '../../../lib/cf-env';
import {
  createUnlockCookieValue,
  getUnlockCookieName,
  verifyPassword,
} from '../../../lib/security';
import { getShareByIdOrSlug, isShareExpired } from '../../../lib/shares';

export const prerender = false;

export const POST: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ success: false, error: 'Identifiant manquant.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const env = await getCfEnv();
    const share = await getShareByIdOrSlug(env.DB, id);
    if (!share) {
      return new Response(JSON.stringify({ success: false, error: 'Partage introuvable.' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (isShareExpired(share)) {
      return new Response(JSON.stringify({ success: false, error: 'Ce partage a expiré.' }), {
        status: 410,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!share.password_hash) {
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    let password = '';
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = (await request.json()) as { password?: string };
      password = typeof body.password === 'string' ? body.password : '';
    } else {
      const form = await request.formData();
      const raw = form.get('password');
      password = typeof raw === 'string' ? raw : '';
    }

    const ok = await verifyPassword(password, share.password_hash);
    if (!ok) {
      return new Response(
        JSON.stringify({ success: false, error: 'Mot de passe incorrect.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const cookieVal = await createUnlockCookieValue(share.id, env.SESSION_SECRET);
    const cookieName = getUnlockCookieName(share.id);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': `${cookieName}=${cookieVal}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`,
      },
    });
  } catch (err) {
    console.error('Unlock error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Erreur serveur.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
