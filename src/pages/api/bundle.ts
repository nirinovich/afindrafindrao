import type { APIRoute } from 'astro';
import { MAX_FILE_SIZE } from '../../lib/archive';
import { getCurrentUser } from '../../lib/auth';
import { getCfEnv } from '../../lib/cf-env';
import { checkRateLimit, clientIp, RATE_LIMITS } from '../../lib/rate-limit';
import { hashPassword, MAX_PASSWORD_LENGTH } from '../../lib/security';
import { deleteR2Prefix, expiresAtFromMinutes, inferContentType } from '../../lib/shares';
import { generateShortCode } from '../../lib/slug';

export const prerender = false;

const MAX_BUNDLE_FILES = 50;
const MAX_BUNDLE_TOTAL = 100 * 1024 * 1024;
const FREE_MAX_MINUTES = 10080; // 7 jours

function jsonError(status: number, erreur: string): Response {
  return new Response(JSON.stringify({ erreur }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sanitizeBundleFilename(raw: string, used: Set<string>): string {
  const base = raw.replace(/\\/g, '/').split('/').pop() || 'fichier.bin';
  let name = base.replace(/["\r\n]/g, '_') || 'fichier.bin';
  if (used.has(name)) {
    const dot = name.lastIndexOf('.');
    let n = 2;
    let candidate = dot >= 0 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
    while (used.has(candidate)) {
      n++;
      candidate = dot >= 0 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
    }
    name = candidate;
  }
  used.add(name);
  return name;
}

/**
 * POST /api/bundle : création d'un bundle multi-fichiers.
 * Reprend le contrat de l'ancien Worker API (nom, message, duree en minutes,
 * fichiers[]) et y ajoute le mot de passe optionnel, les limites de taille
 * et le rattachement au stockage principal.
 */
export const POST: APIRoute = async ({ request, url }) => {
  let bundleId: string | null = null;
  try {
    const env = await getCfEnv();

    const rate = await checkRateLimit(
      env.DB,
      `bundle:${clientIp(request)}`,
      RATE_LIMITS.deploy.limit,
      RATE_LIMITS.deploy.windowMs
    );
    if (!rate.allowed) return jsonError(429, 'Trop de tentatives. Veuillez réessayer plus tard.');

    const formData = await request.formData();
    const expediteurRaw = formData.get('nom');
    const expediteur = typeof expediteurRaw === 'string' && expediteurRaw ? expediteurRaw : 'Anonyme';
    const messageRaw = formData.get('message');
    const message = typeof messageRaw === 'string' ? messageRaw : '';

    const dureeParsed = parseInt(String(formData.get('duree') ?? '60'), 10);
    const dureeMinutes = Number.isFinite(dureeParsed) ? dureeParsed : 60;
    if (dureeMinutes < 0) return jsonError(400, 'Durée invalide');
    if (dureeMinutes === 0 || dureeMinutes > FREE_MAX_MINUTES) {
      const user = await getCurrentUser(request, env.DB);
      if (user?.plan !== 'pro') {
        return jsonError(403, 'Les durées de plus de 7 jours et sans expiration sont réservées aux comptes Pro.');
      }
    }

    const passwordRaw = formData.get('password') ?? formData.get('motDePasse');
    const password = typeof passwordRaw === 'string' ? passwordRaw.trim() : '';
    if (password.length > MAX_PASSWORD_LENGTH) {
      return jsonError(400, `Le mot de passe ne peut pas dépasser ${MAX_PASSWORD_LENGTH} caractères`);
    }
    const passwordHash = password ? await hashPassword(password) : null;

    const files = formData
      .getAll('fichiers')
      .concat(formData.getAll('fichier'))
      .filter((item): item is File => item instanceof File);
    if (files.length === 0) {
      return jsonError(400, 'Aucun fichier reçu pour le bundle');
    }
    if (files.length > MAX_BUNDLE_FILES) {
      return jsonError(400, `Trop de fichiers dans le bundle (maximum ${MAX_BUNDLE_FILES})`);
    }
    let total = 0;
    for (const f of files) {
      if (f.size > MAX_FILE_SIZE) {
        return jsonError(413, `Fichier trop volumineux : ${f.name} (25 Mo maximum)`);
      }
      total += f.size;
    }
    if (total > MAX_BUNDLE_TOTAL) {
      return jsonError(413, 'Bundle trop volumineux (100 Mo maximum au total)');
    }

    const origin = url.origin;
    const createdAt = new Date().toISOString();
    const expiresAt = expiresAtFromMinutes(dureeMinutes);
    const usedNames = new Set<string>();
    const elements: Array<{ fichier: string; tailleOctets: number; lienFichier: string }> = [];

    for (let attempt = 0; attempt < 5 && !bundleId; attempt++) {
      const candidate = generateShortCode(8);
      const existing = await env.DB.prepare('SELECT id FROM bundles WHERE id = ? LIMIT 1')
        .bind(candidate)
        .first<{ id: string }>();
      if (!existing) bundleId = candidate;
    }
    if (!bundleId) return jsonError(500, 'Impossible de générer un identifiant de bundle unique');

    const stored: Array<{ filename: string; size: number }> = [];
    for (const file of files) {
      const filename = sanitizeBundleFilename(file.name || 'fichier.bin', usedNames);
      const bytes = new Uint8Array(await file.arrayBuffer());
      await env.SHARES_BUCKET.put(`bundles/${bundleId}/${filename}`, bytes, {
        httpMetadata: { contentType: inferContentType(filename) },
      });
      stored.push({ filename, size: bytes.length });
      elements.push({
        fichier: filename,
        tailleOctets: bytes.length,
        lienFichier: `${origin}/bundle/${bundleId}/${encodeURIComponent(filename)}`,
      });
    }

    await env.DB.prepare(
      `INSERT INTO bundles (id, expediteur, message, password_hash, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(bundleId, expediteur, message, passwordHash, expiresAt, createdAt)
      .run();
    for (const s of stored) {
      await env.DB.prepare('INSERT INTO bundle_files (bundle_id, filename, size) VALUES (?, ?, ?)')
        .bind(bundleId, s.filename, s.size)
        .run();
    }

    return new Response(
      JSON.stringify({
        succes: true,
        bundleId,
        nombreFichiers: elements.length,
        lienBundle: `${origin}/bundle/${bundleId}`,
        expireDansMinutes: dureeMinutes,
        fichiers: elements,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('Bundle create error:', err);
    if (bundleId) {
      try {
        const env = await getCfEnv();
        await deleteR2Prefix(env, `bundles/${bundleId}/`);
        await env.DB.prepare('DELETE FROM bundle_files WHERE bundle_id = ?').bind(bundleId).run();
        await env.DB.prepare('DELETE FROM bundles WHERE id = ?').bind(bundleId).run();
      } catch {
        // Best effort only.
      }
    }
    return jsonError(500, 'Erreur serveur');
  }
};
