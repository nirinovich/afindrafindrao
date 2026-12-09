import type { APIRoute } from 'astro';
import { generateRandomSlug, sanitizeSlug } from '../../lib/slug';
import { processUploadFile } from '../../lib/archive';
import { calculateExpirationDate, generateToken, hashPassword, hashToken } from '../../lib/security';
import { getCfEnv } from '../../lib/cf-env';
import { getCurrentUser } from '../../lib/auth';
import { inferContentType } from '../../lib/shares';

export const prerender = false;

export const POST: APIRoute = async ({ request, url }) => {
  try {
    const env = await getCfEnv();
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Aucun fichier fourni. Veuillez joindre un fichier valide.',
          code: 'MISSING_FILE',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const processed = await processUploadFile(file);
    if (!processed.isValid) {
      return new Response(
        JSON.stringify({
          success: false,
          error: processed.errorMessage,
          code: processed.errorCode,
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const customSlug = formData.get('slug');
    let slug =
      typeof customSlug === 'string' && customSlug.trim()
        ? sanitizeSlug(customSlug)
        : generateRandomSlug();
    if (!slug) {
      slug = generateRandomSlug();
    }

    // Ensure slug uniqueness in D1
    const existing = await env.DB.prepare('SELECT id FROM shares WHERE slug = ? LIMIT 1')
      .bind(slug)
      .first<{ id: string }>();
    if (existing) {
      slug = `${slug}-${generateRandomSlug().slice(0, 4)}`;
    }

    const expiresIn = formData.get('expiresIn');
    const expiresInStr = typeof expiresIn === 'string' ? expiresIn : '7d';
    const expiresAt = calculateExpirationDate(expiresInStr);

    const rawPassword = formData.get('password');
    const passwordStr = typeof rawPassword === 'string' ? rawPassword.trim() : '';
    const isProtected = passwordStr.length > 0;
    const passwordHash = isProtected ? await hashPassword(passwordStr) : null;

    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    const manageToken = generateToken();
    const manageTokenHash = await hashToken(manageToken);
    const createdAt = new Date().toISOString();
    const currentUser = await getCurrentUser(request, env.DB);
    const userId = currentUser ? currentUser.id : null;

    const isZip = file.name.toLowerCase().endsWith('.zip');
    const isZipSite = isZip && !!processed.hasIndexHtml ? 1 : 0;
    const contentType = inferContentType(file.name, file.type);

    // Store raw file in R2
    const rawBuffer = await file.arrayBuffer();
    await env.SHARES_BUCKET.put(`shares/${id}/raw/${file.name}`, rawBuffer, {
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

    await env.DB.prepare(
      `INSERT INTO shares (id, slug, filename, content_type, size, is_zip_site, password_hash, manage_token_hash, expires_at, views, created_at, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
      .bind(
        id,
        slug,
        file.name,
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
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Échec de l’envoi vers le stockage.',
        code: 'INTERNAL_ERROR',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
