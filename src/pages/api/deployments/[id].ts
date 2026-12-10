import type { APIRoute } from 'astro';
import { getCfEnv, type ShareRecord } from '../../../lib/cf-env';
import { getCurrentUser } from '../../../lib/auth';
import { hashToken, timingSafeEqual } from '../../../lib/security';
import { getShareByIdOrSlug, purgeShareAssets } from '../../../lib/shares';

export const prerender = false;

function extractManageToken(request: Request): string | null {
  const auth = request.headers.get('authorization');
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  const headerToken = request.headers.get('x-manage-token');
  return headerToken ? headerToken.trim() : null;
}

async function authorizeManage(
  request: Request,
  env: Awaited<ReturnType<typeof getCfEnv>>,
  share: ShareRecord
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const user = await getCurrentUser(request, env.DB);
  if (user && share.user_id && timingSafeEqual(share.user_id, user.id)) {
    return { ok: true };
  }

  const token = extractManageToken(request);
  if (!token) {
    return { ok: false, status: 401, error: 'Autorisation requise.' };
  }

  const tokenHash = await hashToken(token);
  if (!timingSafeEqual(tokenHash, share.manage_token_hash)) {
    return { ok: false, status: 403, error: 'Jeton de gestion invalide.' };
  }

  return { ok: true };
}

export const PATCH: APIRoute = async ({ params, request }) => {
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

    const auth = await authorizeManage(request, env, share);
    if (!auth.ok) {
      return new Response(JSON.stringify({ success: false, error: auth.error }), {
        status: auth.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const parsedExpiry = share.expires_at ? Date.parse(share.expires_at) : NaN;
    const baseTime = Number.isFinite(parsedExpiry)
      ? Math.max(Date.now(), parsedExpiry)
      : Date.now();
    const nextExpiresAt = new Date(baseTime + 24 * 60 * 60 * 1000).toISOString();

    await env.DB.prepare('UPDATE shares SET expires_at = ? WHERE id = ?')
      .bind(nextExpiresAt, share.id)
      .run();

    return new Response(JSON.stringify({ success: true, expiresAt: nextExpiresAt }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Extend error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Erreur serveur.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};

export const DELETE: APIRoute = async ({ params, request }) => {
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

    const auth = await authorizeManage(request, env, share);
    if (!auth.ok) {
      return new Response(JSON.stringify({ success: false, error: auth.error }), {
        status: auth.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    await purgeShareAssets(env, share.id);
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Delete error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Erreur serveur.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
