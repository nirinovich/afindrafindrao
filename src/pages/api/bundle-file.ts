import type { APIRoute } from 'astro';
import { inferContentType } from '../../lib/shares';

export const prerender = false;

/**
 * Same-origin proxy for bundle file previews/downloads.
 * The external bundle API serves every file as text/plain, which breaks
 * inline image rendering. This route re-serves with the correct
 * extension-derived content type. SSRF guard: only https URLs on the
 * bundle API host under /bundle/ are proxied.
 */
const ALLOWED_HOST = 'afindrafindrao-api.nikita-andrianaritsalama.workers.dev';

export const GET: APIRoute = async ({ url }) => {
  const raw = url.searchParams.get('u');
  if (!raw) {
    return new Response('Paramètre manquant.', { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return new Response('URL invalide.', { status: 400 });
  }

  if (
    target.protocol !== 'https:' ||
    target.hostname !== ALLOWED_HOST ||
    !target.pathname.startsWith('/bundle/')
  ) {
    return new Response('URL non autorisée.', { status: 400 });
  }

  try {
    const res = await fetch(target.toString());
    if (!res.ok) {
      return new Response('Fichier introuvable.', { status: res.status });
    }
    const filename = decodeURIComponent(target.pathname.split('/').pop() || 'file');
    return new Response(res.body, {
      status: 200,
      headers: {
        'Content-Type': inferContentType(filename),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=300',
      },
    });
  } catch {
    return new Response('Erreur lors de la récupération du fichier.', { status: 502 });
  }
};
