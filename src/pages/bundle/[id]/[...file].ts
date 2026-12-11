import type { APIRoute } from 'astro';
import { getCfEnv, type BundleFileRecord, type BundleRecord } from '../../../lib/cf-env';
import { verifyUnlockCookie } from '../../../lib/security';
import {
  inferContentType,
  isSandboxableType,
  isShareExpired,
  normalizeEntryPath,
  parseByteRange,
  purgeBundleAssets,
  SANDBOX_CSP,
} from '../../../lib/shares';

export const prerender = false;

/**
 * Sert un fichier d'un bundle depuis R2 (même Worker, même stockage).
 * Inline par défaut (aperçus image/vidéo/audio/PDF de la page bundle),
 * `?download=1` force le téléchargement. Range supporté pour la vidéo.
 */
export const GET: APIRoute = async ({ params, request, url }) => {
  const bundleId = params.id;
  const rawFile = params.file;
  if (!bundleId || !rawFile) {
    return new Response('Fichier introuvable dans ce bundle.', { status: 404 });
  }
  const filename = normalizeEntryPath(rawFile);
  if (!filename) {
    return new Response('Fichier introuvable dans ce bundle.', { status: 404 });
  }

  try {
    const env = await getCfEnv();
    const bundle = await env.DB.prepare('SELECT * FROM bundles WHERE id = ? LIMIT 1')
      .bind(bundleId)
      .first<BundleRecord>();
    if (!bundle) {
      return new Response('Bundle introuvable ou expiré.', { status: 404 });
    }
    if (isShareExpired(bundle)) {
      await purgeBundleAssets(env, bundle.id).catch(() => {});
      return new Response('Ce bundle a expiré.', { status: 410 });
    }
    if (bundle.password_hash) {
      const unlocked = await verifyUnlockCookie(
        request.headers.get('cookie'),
        bundle.id,
        env.SESSION_SECRET
      );
      if (!unlocked) {
        return new Response('Accès verrouillé. Veuillez saisir le mot de passe.', { status: 401 });
      }
    }

    const fileRow = await env.DB.prepare(
      'SELECT bundle_id, filename, size FROM bundle_files WHERE bundle_id = ? AND filename = ? LIMIT 1'
    )
      .bind(bundle.id, filename)
      .first<BundleFileRecord>();
    if (!fileRow) {
      return new Response('Fichier introuvable dans ce bundle.', { status: 404 });
    }

    const key = `bundles/${bundle.id}/${fileRow.filename}`;
    const total = fileRow.size;
    const rangeParsed = parseByteRange(request.headers.get('range'), total);
    if (rangeParsed && 'unsatisfiable' in rangeParsed) {
      return new Response('Range non satisfiable.', {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }

    const obj = rangeParsed
      ? await env.SHARES_BUCKET.get(key, {
          range: { offset: rangeParsed.start, length: rangeParsed.end - rangeParsed.start + 1 },
        })
      : await env.SHARES_BUCKET.get(key);
    if (!obj) {
      return new Response('Fichier indisponible dans le stockage.', { status: 404 });
    }

    const contentType = inferContentType(fileRow.filename);
    const download = url.searchParams.get('download') === '1';
    const safeName = fileRow.filename.replace(/["\r\n]/g, '_');
    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Disposition': download
        ? `attachment; filename="${safeName}"`
        : `inline; filename="${safeName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
    };
    if (!download && isSandboxableType(contentType)) {
      headers['Content-Security-Policy'] = SANDBOX_CSP;
    }
    if (rangeParsed) {
      headers['Content-Range'] = `bytes ${rangeParsed.start}-${rangeParsed.end}/${total}`;
      headers['Content-Length'] = String(rangeParsed.end - rangeParsed.start + 1);
    }

    return new Response(obj.body as BodyInit, {
      status: rangeParsed ? 206 : 200,
      headers,
    });
  } catch (err) {
    console.error('Bundle file error:', err);
    return new Response('Erreur lors de la lecture du fichier.', { status: 500 });
  }
};
