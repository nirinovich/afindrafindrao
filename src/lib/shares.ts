import type { BundleRecord, CfEnv, CliTransferRecord, ShareRecord } from './cf-env';
import { generateShortCode } from './slug';

/**
 * CSP for user-uploaded HTML/SVG served inline on the app origin.
 * The `sandbox allow-scripts` directive (and deliberately NO
 * `allow-same-origin`) puts the uploaded document in an opaque origin:
 * its scripts run, but cannot read the app's cookies, DOM, or storage,
 * and cannot call authenticated APIs as the parent origin.
 * `allow-downloads` lets the visitor click our injected banner button
 * to save the original .zip (user gesture, our own link only).
 * Serving from a separate cookieless origin would be stronger still;
 * this directive is the in-place mitigation.
 */
export const SANDBOX_CSP =
  "default-src 'self' 'unsafe-inline' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'; sandbox allow-scripts allow-downloads";

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/**
 * Content type derived from the filename extension ONLY. The client-supplied
 * `fallback` (e.g. File.type) is never trusted: unknown extensions are
 * served as application/octet-stream (download), never sniffed inline.
 */
export function inferContentType(filename: string): string {
  const lower = filename.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  if (dotIdx !== -1) {
    const ext = lower.slice(dotIdx);
    if (MIME_MAP[ext]) return MIME_MAP[ext];
  }
  return 'application/octet-stream';
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Injecte la barre Afindrafindrao (sticky, tout en haut) dans le HTML d'un
 * site déposé, avec un bouton qui télécharge le .zip d'origine.
 * Insérée juste après <body> si présente, sinon en tête du document.
 * Styles inline uniquement : compatibles avec SANDBOX_CSP.
 */
export function injectDownloadBanner(html: string, slug: string, downloadHref: string): string {
  const banner =
    '<div data-afindrafindrao-banner style="position:sticky;top:0;z-index:2147483647;' +
    'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 14px;' +
    'background:#141413;color:#F7F5F0;font-family:system-ui,-apple-system,\'Segoe UI\',sans-serif;' +
    'font-size:13px;line-height:1.3">' +
    `<span>Site hébergé sur <strong>Afindrafindrao</strong> · ${escapeHtml(slug)}</span>` +
    `<a href="${escapeHtml(downloadHref)}" style="display:inline-flex;align-items:center;min-height:36px;` +
    'padding:6px 14px;border-radius:6px;background:#B82B14;color:#FFFFFF;text-decoration:none;' +
    'font-weight:600;white-space:nowrap">Télécharger le .zip</a></div>';
  const bodyMatch = /<body[^>]*>/i.exec(html);
  if (bodyMatch) {
    const at = bodyMatch.index + bodyMatch[0].length;
    return html.slice(0, at) + banner + html.slice(at);
  }
  return banner + html;
}

export function isSandboxableType(contentType: string): boolean {
  const lower = contentType.toLowerCase();
  return lower.startsWith('text/html') || lower.includes('image/svg+xml');
}

export type ByteRange =
  | { start: number; end: number }
  | { unsatisfiable: true }
  | null;

/**
 * Parse a single-range `Range: bytes=…` header against a known total size.
 * Returns null for absent/malformed/multi-range headers (serve full body),
 * `{ unsatisfiable: true }` when start is beyond the end (serve 416).
 */
export function parseByteRange(header: string | null, total: number): ByteRange {
  if (!header || total <= 0) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start: number;
  let end: number;
  if (m[1] === '') {
    const suffix = Number(m[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) return null;
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? total - 1 : Number(m[2]);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
    if (start >= total) return { unsatisfiable: true };
    if (end < start) return null;
    end = Math.min(end, total - 1);
  }
  return { start, end };
}

export function isShareExpired(share: Pick<ShareRecord, 'expires_at'>): boolean {
  if (!share.expires_at) return false;
  const ts = Date.parse(share.expires_at);
  // Fail closed: an unparsable expiry date is treated as expired,
  // never as "never expires".
  if (!Number.isFinite(ts)) return true;
  return ts <= Date.now();
}

/**
 * Normalize an archive entry / URL path to a safe relative R2 key suffix.
 * Returns null when the path attempts traversal (`..`), is absolute, uses
 * a drive-letter/colon segment, or is empty. Backslashes count as separators.
 */
export function normalizeEntryPath(raw: string): string | null {
  const unified = raw.replace(/\\/g, '/');
  const segments = unified.split('/');
  const out: string[] = [];
  for (const seg of segments) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') return null;
    if (/^[a-zA-Z]:$/.test(seg) || seg.includes(':')) return null;
    out.push(seg);
  }
  if (out.length === 0) return null;
  // Canonicalize a root index.html of any case so INDEX.HTML serves at index.html.
  if (out.length === 1 && out[0].toLowerCase() === 'index.html') return 'index.html';
  return out.join('/');
}

/**
 * Id match wins over slug match: two sequential lookups, never an
 * unordered `WHERE id = ? OR slug = ? LIMIT 1`.
 */
export async function getShareByIdOrSlug(
  db: CfEnv['DB'],
  idOrSlug: string
): Promise<ShareRecord | null> {
  const byId = await db
    .prepare('SELECT * FROM shares WHERE id = ? LIMIT 1')
    .bind(idOrSlug)
    .first<ShareRecord>();
  if (byId) return byId;
  return db
    .prepare('SELECT * FROM shares WHERE slug = ? LIMIT 1')
    .bind(idOrSlug)
    .first<ShareRecord>();
}

/** Delete every R2 object under a prefix, following list cursors to the end. */
export async function deleteR2Prefix(env: CfEnv, prefix: string): Promise<void> {
  let cursor: string | undefined;
  do {
    const listed = await env.SHARES_BUCKET.list({ prefix, cursor });
    if (listed.objects.length > 0) {
      await env.SHARES_BUCKET.delete(listed.objects.map((o) => o.key));
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
}

export async function purgeShareAssets(env: CfEnv, shareId: string): Promise<void> {
  await deleteR2Prefix(env, `shares/${shareId}/`);
  await env.DB.prepare('DELETE FROM shares WHERE id = ?').bind(shareId).run();
}

export async function purgeBundleAssets(env: CfEnv, bundleId: string): Promise<void> {
  await deleteR2Prefix(env, `bundles/${bundleId}/`);
  await env.DB.prepare('DELETE FROM bundle_files WHERE bundle_id = ?').bind(bundleId).run();
  await env.DB.prepare('DELETE FROM bundles WHERE id = ?').bind(bundleId).run();
}

export async function purgeCliTransfer(env: CfEnv, code: string): Promise<void> {
  await deleteR2Prefix(env, `cli/${code}/`);
  await env.DB.prepare('DELETE FROM cli_transfers WHERE code = ?').bind(code).run();
}

export interface CreateCliTransferInput {
  bytes: Uint8Array;
  filename: string;
  contentType: string | null;
  expediteur: string | null;
  message: string | null;
  expiresAt: string | null;
}

/** Store a CLI/legacy-upload transfer in R2 + D1. Returns its short code. */
export async function createCliTransfer(env: CfEnv, input: CreateCliTransferInput): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateShortCode(8);
    const existing = await env.DB.prepare('SELECT code FROM cli_transfers WHERE code = ? LIMIT 1')
      .bind(code)
      .first<{ code: string }>();
    if (existing) continue;
    await env.SHARES_BUCKET.put(`cli/${code}/file`, input.bytes, {
      httpMetadata: { contentType: input.contentType || 'application/octet-stream' },
    });
    try {
      await env.DB.prepare(
        `INSERT INTO cli_transfers (code, filename, size, content_type, expediteur, message, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          code,
          input.filename,
          input.bytes.length,
          input.contentType,
          input.expediteur,
          input.message,
          input.expiresAt,
          new Date().toISOString()
        )
        .run();
      return code;
    } catch (err) {
      await deleteR2Prefix(env, `cli/${code}/`).catch(() => {});
      if (/UNIQUE|unique constraint/i.test(err instanceof Error ? err.message : String(err))) continue;
      throw err;
    }
  }
  throw new Error('Impossible de générer un code de transfert unique.');
}

export function expiresAtFromMinutes(minutes: number): string | null {
  if (minutes === 0) return null;
  return new Date(Date.now() + minutes * 60 * 1000).toISOString();
}

/** Best-effort view counter; never fails the request it decorates. */
export async function incrementShareViews(env: CfEnv, shareId: string): Promise<void> {
  try {
    await env.DB.prepare('UPDATE shares SET views = views + 1 WHERE id = ?')
      .bind(shareId)
      .run();
  } catch {
    // Counter is cosmetic; ignore failures.
  }
}

/**
 * Purge every expired share (row + R2 objects), in batches.
 * Called hourly by the Cron Trigger in src/worker.ts; the lazy
 * purge-on-access in purgeIfExpired remains as a safety net.
 * Returns the number of shares purged.
 */
export async function purgeExpiredShares(
  env: CfEnv,
  batchSize = 500,
  maxBatches = 20
): Promise<number> {
  let purged = 0;
  for (let batch = 0; batch < maxBatches; batch++) {
    const { results } = await env.DB.prepare(
      'SELECT id, expires_at FROM shares WHERE expires_at IS NOT NULL AND expires_at <= ? LIMIT ?'
    )
      .bind(new Date().toISOString(), batchSize)
      .all<Pick<ShareRecord, 'id' | 'expires_at'>>();
    const rows = results || [];
    // SQL compares ISO strings lexicographically; re-check in JS so an
    // unparsable stored date is still treated as expired (fail closed).
    const expired = rows.filter((r) => isShareExpired(r));
    for (const row of expired) {
      await purgeShareAssets(env, row.id);
      purged++;
    }
    if (rows.length < batchSize) break;
  }

  // Bundles multi-fichiers (même purge, mêmes lots).
  for (let batch = 0; batch < maxBatches; batch++) {
    const { results } = await env.DB.prepare(
      'SELECT id, expires_at FROM bundles WHERE expires_at IS NOT NULL AND expires_at <= ? LIMIT ?'
    )
      .bind(new Date().toISOString(), batchSize)
      .all<Pick<BundleRecord, 'id' | 'expires_at'>>();
    const rows = results || [];
    const expired = rows.filter((r) => isShareExpired(r));
    for (const row of expired) {
      await purgeBundleAssets(env, row.id);
      purged++;
    }
    if (rows.length < batchSize) break;
  }

  // Transferts CLI (même purge, mêmes lots).
  for (let batch = 0; batch < maxBatches; batch++) {
    const { results } = await env.DB.prepare(
      'SELECT code, expires_at FROM cli_transfers WHERE expires_at IS NOT NULL AND expires_at <= ? LIMIT ?'
    )
      .bind(new Date().toISOString(), batchSize)
      .all<Pick<CliTransferRecord, 'code' | 'expires_at'>>();
    const rows = results || [];
    const expired = rows.filter((r) => isShareExpired(r));
    for (const row of expired) {
      await purgeCliTransfer(env, row.code);
      purged++;
    }
    if (rows.length < batchSize) break;
  }

  return purged;
}

/**
 * Lazily purge an expired share (row + R2 objects) on access.
 * Returns true when the share was expired (and a purge was attempted).
 */
export async function purgeIfExpired(env: CfEnv, share: ShareRecord): Promise<boolean> {
  if (!isShareExpired(share)) return false;
  try {
    await purgeShareAssets(env, share.id);
  } catch {
    // Still report expired; a later access will retry the purge.
  }
  return true;
}
