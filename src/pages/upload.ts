import type { APIRoute } from 'astro';
import { MAX_FILE_SIZE } from '../lib/archive';
import { getCfEnv } from '../lib/cf-env';
import { checkRateLimit, clientIp, RATE_LIMITS } from '../lib/rate-limit';
import { createCliTransfer, expiresAtFromMinutes, inferContentType } from '../lib/shares';

export const prerender = false;

function jsonError(status: number, erreur: string): Response {
  return new Response(JSON.stringify({ erreur }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Ancien endpoint du Worker API séparé, conservé pour compatibilité :
 * POST multipart (nom, message, duree, fichier) → { succes, id, lien, expireDansMinutes }.
 */
export const POST: APIRoute = async ({ request, url }) => {
  try {
    const env = await getCfEnv();

    const rate = await checkRateLimit(
      env.DB,
      `cli:${clientIp(request)}`,
      RATE_LIMITS.deploy.limit,
      RATE_LIMITS.deploy.windowMs
    );
    if (!rate.allowed) return jsonError(429, 'Trop de tentatives. Veuillez réessayer plus tard.');

    const formData = await request.formData();
    const expediteurRaw = formData.get('nom');
    const expediteur = typeof expediteurRaw === 'string' && expediteurRaw ? expediteurRaw : 'Anonyme';
    const messageRaw = formData.get('message');
    const message = typeof messageRaw === 'string' ? messageRaw : '';
    const dureeRaw = parseInt(String(formData.get('duree') ?? '60'), 10) || 60;
    const dureeMinutes = Math.min(Math.max(dureeRaw, 1), 10080);
    const file = formData.get('fichier');

    if (!file || !(file instanceof File)) {
      return jsonError(400, 'Aucun fichier sélectionné');
    }
    if (file.size > MAX_FILE_SIZE) {
      return jsonError(413, 'Fichier trop volumineux (25 Mo maximum)');
    }

    const basename = file.name.replace(/\\/g, '/').split('/').pop() || 'fichier.bin';
    const filename = basename.replace(/["\r\n]/g, '_') || 'fichier.bin';
    const bytes = new Uint8Array(await file.arrayBuffer());

    const code = await createCliTransfer(env, {
      bytes,
      filename,
      contentType: inferContentType(filename),
      expediteur,
      message,
      expiresAt: expiresAtFromMinutes(dureeMinutes),
    });

    return new Response(
      JSON.stringify({
        succes: true,
        id: code,
        lien: `${url.origin}/download/${code}`,
        expireDansMinutes: dureeMinutes,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('Upload error:', err);
    return jsonError(500, 'Erreur serveur');
  }
};
