import type { APIRoute } from 'astro';
import { MAX_FILE_SIZE } from '../lib/archive';
import { getCfEnv } from '../lib/cf-env';
import { checkRateLimit, clientIp, RATE_LIMITS } from '../lib/rate-limit';
import { createCliTransfer, expiresAtFromMinutes } from '../lib/shares';

export const prerender = false;

function jsonError(status: number, erreur: string): Response {
  return new Response(JSON.stringify({ erreur }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function handleCli({ request, url }: { request: Request; url: URL }): Promise<Response> {
  try {
    const env = await getCfEnv();

    const rate = await checkRateLimit(
      env.DB,
      `cli:${clientIp(request)}`,
      RATE_LIMITS.deploy.limit,
      RATE_LIMITS.deploy.windowMs
    );
    if (!rate.allowed) {
      return new Response('Trop de tentatives. Veuillez réessayer plus tard.', {
        status: 429,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': String(rate.retryAfterSeconds) },
      });
    }

    if (!request.body) {
      return jsonError(400, 'Flux de données vide');
    }

    const declared = Number(request.headers.get('content-length') || 0);
    if (declared > MAX_FILE_SIZE) {
      return jsonError(413, 'Fichier trop volumineux (25 Mo maximum)');
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length === 0) {
      return jsonError(400, 'Flux de données vide');
    }
    if (bytes.length > MAX_FILE_SIZE) {
      return jsonError(413, 'Fichier trop volumineux (25 Mo maximum)');
    }

    const nomParam = url.searchParams.get('nom') || 'transfert-cli.bin';
    const filename = nomParam.replace(/["\\/\r\n]/g, '_') || 'transfert-cli.bin';
    const dureeRaw = parseInt(url.searchParams.get('duree') || '60', 10) || 60;
    const dureeMinutes = Math.min(Math.max(dureeRaw, 1), 10080);
    const expediteur = url.searchParams.get('nom_expediteur') || 'CLI';
    const message = url.searchParams.get('message') || 'Transfert via terminal';

    const code = await createCliTransfer(env, {
      bytes,
      filename,
      contentType: request.headers.get('content-type'),
      expediteur,
      message,
      expiresAt: expiresAtFromMinutes(dureeMinutes),
    });

    return new Response(`${url.origin}/download/${code}\n`, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  } catch (err) {
    console.error('CLI transfer error:', err);
    return jsonError(500, 'Erreur serveur');
  }
}

export const POST: APIRoute = handleCli;
export const PUT: APIRoute = handleCli;
