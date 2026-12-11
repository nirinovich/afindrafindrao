import type { APIRoute } from 'astro';
import { getCfEnv } from '../../../lib/cf-env';
import { verifyUnlockCookie } from '../../../lib/security';
import {
  getShareByIdOrSlug,
  incrementShareViews,
  injectDownloadBanner,
  isSandboxableType,
  parseByteRange,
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

    // Range support (Chrome's PDF viewer and media elements issue ranged
    // requests). Only meaningful when the total size is known — the stored
    // file size, not a zip archive's size for its extracted index.html.
    const total = share.is_zip_site ? 0 : share.size;
    const range = parseByteRange(request.headers.get('range'), total);
    if (range && 'unsatisfiable' in range) {
      return new Response('Range non satisfiable.', {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }

    const obj = await env.SHARES_BUCKET.get(
      key,
      range ? { range: { offset: range.start, length: range.end - range.start + 1 } } : undefined
    );
    if (!obj) {
      return new Response('Aperçu introuvable.', { status: 404 });
    }

    const contentType = share.is_zip_site
      ? 'text/html; charset=utf-8'
      : share.content_type || 'application/octet-stream';

    const downloadName = (share.is_zip_site ? 'index.html' : share.filename || 'file').replace(
      /["\\\r\n]/g,
      ''
    );
    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Disposition': `inline; filename="${downloadName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
    };
    if (total > 0) {
      headers['Content-Length'] = String(range ? range.end - range.start + 1 : total);
    }
    if (range) {
      headers['Content-Range'] = `bytes ${range.start}-${range.end}/${total}`;
    }

    if (isSandboxableType(contentType)) {
      headers['Content-Security-Policy'] = SANDBOX_CSP;
    }

    // A ranged chunk is not a new view; only full previews count.
    if (!range) {
      await incrementShareViews(env, share.id);
    }

    // Site zip : barre permanente Afindrafindrao avec téléchargement du .zip source.
    if (share.is_zip_site && !range) {
      const html = new TextDecoder().decode(await obj.arrayBuffer());
      return new Response(injectDownloadBanner(html, share.slug, `/download/${share.id}`), {
        status: 200,
        headers,
      });
    }

    return new Response(obj.body as BodyInit, { status: range ? 206 : 200, headers });
  } catch (err) {
    console.error('Preview error:', err);
    return new Response('Erreur lors de la génération de l’aperçu.', { status: 500 });
  }
};
