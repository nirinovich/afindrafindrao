import type { APIRoute } from 'astro';
import { getCfEnv } from '../../../lib/cf-env';
import { verifyUnlockCookie } from '../../../lib/security';
import {
  getShareByIdOrSlug,
  incrementShareViews,
  isSandboxableType,
  purgeIfExpired,
  SANDBOX_CSP,
} from '../../../lib/shares';

export const prerender = false;

export const GET: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) {
    return new Response('Identifiant manquant.', { status: 400 });
  }

  try {
    const env = await getCfEnv();
    const share = await getShareByIdOrSlug(env.DB, id);
    if (!share) {
      return new Response('Partage introuvable.', { status: 404 });
    }

    if (await purgeIfExpired(env, share)) {
      return new Response('Ce partage a expiré.', { status: 410 });
    }

    if (share.password_hash) {
      const unlocked = await verifyUnlockCookie(
        request.headers.get('cookie'),
        share.id,
        env.SESSION_SECRET
      );
      if (!unlocked) {
        return new Response('Accès verrouillé. Veuillez saisir le mot de passe.', { status: 401 });
      }
    }

    const key = share.is_zip_site
      ? `shares/${share.id}/site/index.html`
      : `shares/${share.id}/raw/${share.filename}`;
    const obj = await env.SHARES_BUCKET.get(key);
    if (!obj) {
      return new Response('Aperçu introuvable.', { status: 404 });
    }

    const contentType = share.is_zip_site
      ? 'text/html; charset=utf-8'
      : share.content_type || 'application/octet-stream';

    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
    };

    if (isSandboxableType(contentType)) {
      headers['Content-Security-Policy'] = SANDBOX_CSP;
    }

    await incrementShareViews(env, share.id);
    return new Response(obj.body as BodyInit, { status: 200, headers });
  } catch (err) {
    console.error('Preview error:', err);
    return new Response('Erreur lors de la génération de l’aperçu.', { status: 500 });
  }
};
