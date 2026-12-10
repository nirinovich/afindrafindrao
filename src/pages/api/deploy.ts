import type { APIRoute } from 'astro';
import { generateRandomSlug, sanitizeSlug } from '../../lib/slug';
import { processUploadFile } from '../../lib/archive';
import {
  calculateExpirationDate,
  generateToken,
  hashPassword,
  hashToken,
  MAX_PASSWORD_LENGTH,
} from '../../lib/security';
import { getCfEnv } from '../../lib/cf-env';
import { getCurrentUser } from '../../lib/auth';
import { inferContentType, normalizeEntryPath, purgeShareAssets } from '../../lib/shares';
import { checkRateLimit, clientIp, rateLimitedResponse, RATE_LIMITS } from '../../lib/rate-limit';

export const prerender = false;

function jsonError(status: number, error: string, code: string): Response {
  return new Response(JSON.stringify({ success: false, error, code }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function isUniqueViolation(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /UNIQUE|unique constraint/i.test(msg);
}

export const POST: APIRoute = async ({ request, url }) => {
  let shareId: string | null = null;
  try {
    const env = await getCfEnv();

    const rate = await checkRateLimit(
      env.DB,
      `deploy:${clientIp(request)}`,
      RATE_LIMITS.deploy.limit,
      RATE_LIMITS.deploy.windowMs
    );
    if (!rate.allowed) return rateLimitedResponse(rate.retryAfterSeconds);

    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return jsonError(400, 'Aucun fichier fourni. Veuillez joindre un fichier valide.', 'MISSING_FILE');
    }

    const processed = await processUploadFile(file);
    if (!processed.isValid) {
      return jsonError(400, processed.errorMessage || 'Fichier invalide.', processed.errorCode || 'INVALID_FILE');
    }

    const customSlugRaw = formData.get('slug');
    const isCustomSlug = typeof customSlugRaw === 'string' && customSlugRaw.trim().length > 0;
    let slug = isCustomSlug ? sanitizeSlug(customSlugRaw as string) : generateRandomSlug();
    if (!slug) {
      slug = generateRandomSlug();
    }

    if (isCustomSlug) {
      const existing = await env.DB.prepare('SELECT id FROM shares WHERE slug = ? LIMIT 1')
        .bind(slug)
        .first<{ id: string }>();
      if (existing) {
        return jsonError(409, 'Ce slug est déjà utilisé. Choisissez-en un autre.', 'SLUG_TAKEN');
      }
    }

    const expiresIn = formData.get('expiresIn');
    const expiresInStr = typeof expiresIn === 'string' ? expiresIn : '7d';
    const expiresAt = calculateExpirationDate(expiresInStr);

    const rawPassword = formData.get('password');
    const passwordStr = typeof rawPassword === 'string' ? rawPassword.trim() : '';
    if (passwordStr.length > MAX_PASSWORD_LENGTH) {
      return jsonError(400, `Le mot de passe ne peut pas dépasser ${MAX_PASSWORD_LENGTH} caractères.`, 'PASSWORD_TOO_LONG');
    }
    const isProtected = passwordStr.length > 0;
    const passwordHash = isProtected ? await hashPassword(passwordStr) : null;

    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    shareId = id;
    const manageToken = generateToken();
    const manageTokenHash = await hashToken(manageToken);
    const createdAt = new Date().toISOString();
    const currentUser = await getCurrentUser(request, env.DB);
    const userId = currentUser ? currentUser.id : null;

    // 30-day and never-expiry shares are Pro-only (free accounts and
    // anonymous visitors are capped at 7 days).
    const preset = expiresInStr.toLowerCase().trim();
    if ((preset === '30d' || preset === 'never') && currentUser?.plan !== 'pro') {
      return jsonError(
        403,
        'Les expirations 30 jours et sans expiration sont réservées aux comptes Pro.',
        'PRO_REQUIRED'
      );
    }

    const isZip = file.name.toLowerCase().endsWith('.zip');
    const isZipSite = isZip && !!processed.hasIndexHtml ? 1 : 0;
    // Content-Type from the filename extension only — never client-supplied.
    const safeFileName = normalizeEntryPath(file.name) ?? 'file.bin';
    const contentType = inferContentType(safeFileName);

    // Store raw file in R2
    const rawBuffer = await file.arrayBuffer();
    await env.SHARES_BUCKET.put(`shares/${id}/raw/${safeFileName}`, rawBuffer, {
      httpMetadata: { contentType },
    });

    // Extract .zip static site entries into R2
    if (isZipSite) {
      await Promise.all(
        Object.entries(processed.files).map(([entryPath, bytes]) =>
          env.SHARES_BUCKET.put(`shares/${id}/site/${entryPath}`, bytes, {
            httpMetadata: { contentType: inferContentType(entryPath) },
          })
        )
      );
    }

    // Insert the DB row, retrying with a fresh slug on UNIQUE races
    // (auto-generated slugs only; a taken custom slug is a 409 above and
    // a lost race here also surfaces as 409, never 500).
    let inserted = false;
    const maxAttempts = isCustomSlug ? 1 : 8;
    for (let attempt = 0; attempt < maxAttempts && !inserted; attempt++) {
      try {
        await env.DB.prepare(
          `INSERT INTO shares (id, slug, filename, content_type, size, is_zip_site, password_hash, manage_token_hash, expires_at, views, created_at, user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
        )
          .bind(
            id,
            slug,
            safeFileName,
            contentType,
            file.size,
            isZipSite,
            passwordHash,
            manageTokenHash,
            expiresAt,
            createdAt,
            userId
          )
          .run();
        inserted = true;
      } catch (err) {
        if (isUniqueViolation(err)) {
          if (isCustomSlug) {
            await purgeShareAssets(env, id).catch(() => {});
            shareId = null;
            return jsonError(409, 'Ce slug est déjà utilisé. Choisissez-en un autre.', 'SLUG_TAKEN');
          }
          slug = generateRandomSlug();
          continue;
        }
        throw err;
      }
    }
    if (!inserted) {
      await purgeShareAssets(env, id).catch(() => {});
      shareId = null;
      return jsonError(409, 'Impossible de générer un slug unique. Veuillez réessayer.', 'SLUG_TAKEN');
    }

    const origin = url.origin || 'http://localhost:4321';
    const shareUrl = isZipSite ? `${origin}/s/${slug}/` : `${origin}/d/${id}`;

    return new Response(
      JSON.stringify({
        success: true,
        id,
        transferId: id,
        slug,
        url: shareUrl,
        manageToken,
        fileCount: processed.fileCount,
        size: file.size,
        isPdf: !!processed.isPdf,
        isZipSite: !!isZipSite,
        expiresAt,
        isProtected,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('Deploy error:', err);
    // Compensating cleanup: never leave orphaned R2 objects behind.
    if (shareId) {
      try {
        const env = await getCfEnv();
        await purgeShareAssets(env, shareId);
      } catch {
        // Best effort only.
      }
    }
    return jsonError(500, 'Échec de l’envoi vers le stockage.', 'INTERNAL_ERROR');
  }
};
