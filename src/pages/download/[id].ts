import type { APIRoute } from 'astro';
import { getCfEnv } from '../../lib/cf-env';
import { verifyUnlockCookie } from '../../lib/security';
import { getShareByIdOrSlug, incrementShareViews, purgeIfExpired } from '../../lib/shares';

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

    const obj = await env.SHARES_BUCKET.get(`shares/${share.id}/raw/${share.filename}`);
    if (!obj) {
      return new Response('Fichier introuvable dans le stockage.', { status: 404 });
    }

    await incrementShareViews(env, share.id);
    const safeName = share.filename.replace(/["\r\n]/g, '_');
    return new Response(obj.body as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': share.content_type || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('Download error:', err);
    return new Response('Erreur lors du téléchargement.', { status: 500 });
  }
};
