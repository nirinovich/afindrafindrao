import type { APIRoute } from 'astro';
import { getCfEnv } from '../../../lib/cf-env';
import { verifyUnlockCookie } from '../../../lib/security';
import {
  getShareByIdOrSlug,
  incrementShareViews,
  inferContentType,
  injectDownloadBanner,
  isSandboxableType,
  normalizeEntryPath,
  purgeIfExpired,
  SANDBOX_CSP,
} from '../../../lib/shares';

export const prerender = false;

export const GET: APIRoute = async ({ params, request, redirect }) => {
  const slug = params.slug;
  if (!slug) {
    return new Response('Slug manquant.', { status: 400 });
  }

  try {
    const env = await getCfEnv();
    const share = await getShareByIdOrSlug(env.DB, slug);
    if (!share || !share.is_zip_site) {
      return new Response('Site introuvable.', { status: 404 });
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
        return redirect(`/d/${share.id}`, 302);
      }
    }

    const rawPath = params.path ? params.path.replace(/^\/+/, '') : '';
    const wanted = rawPath === '' || rawPath.endsWith('/') ? `${rawPath}index.html` : rawPath;
    const targetPath = normalizeEntryPath(wanted);
    if (!targetPath) {
      return new Response('Ressource introuvable.', { status: 404 });
    }
    const obj = await env.SHARES_BUCKET.get(`shares/${share.id}/site/${targetPath}`);

    if (!obj) {
      return new Response('Ressource introuvable.', { status: 404 });
    }

    const contentType = inferContentType(targetPath);
    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
    };

    if (isSandboxableType(contentType)) {
      headers['Content-Security-Policy'] = SANDBOX_CSP;
    }

    await incrementShareViews(env, share.id);

    // Barre Afindrafindrao permanente en haut des pages du site déployé,
    // avec téléchargement du .zip source. ?raw=1 sert la page telle quelle.
    let isRaw = false;
    try {
      isRaw = new URL(request.url).searchParams.get('raw') === '1';
    } catch {
      isRaw = false;
    }
    if (contentType.startsWith('text/html') && !isRaw) {
      const html = new TextDecoder().decode(await obj.arrayBuffer());
      return new Response(injectDownloadBanner(html, share.slug, `/download/${share.id}`), {
        status: 200,
        headers,
      });
    }

    return new Response(obj.body as BodyInit, { status: 200, headers });
  } catch (err) {
    console.error('Static site serve error:', err);
    return new Response('Erreur serveur.', { status: 500 });
  }
};
