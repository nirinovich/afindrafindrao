import type { CfEnv, ShareRecord } from './cf-env';

/**
 * CSP for user-uploaded HTML/SVG served inline on the app origin.
 * The `sandbox allow-scripts` directive (and deliberately NO
 * `allow-same-origin`) puts the uploaded document in an opaque origin:
 * its scripts run, but cannot read the app's cookies, DOM, or storage,
 * and cannot call authenticated APIs as the parent origin.
 * Serving from a separate cookieless origin would be stronger still;
 * this directive is the in-place mitigation.
 */
export const SANDBOX_CSP =
  "default-src 'self' 'unsafe-inline' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'; sandbox allow-scripts";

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
  '.ico': 'image/x-icon',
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

export function isSandboxableType(contentType: string): boolean {
  const lower = contentType.toLowerCase();
  return lower.startsWith('text/html') || lower.includes('image/svg+xml');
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

export async function purgeShareAssets(env: CfEnv, shareId: string): Promise<void> {
  let cursor: string | undefined;
  do {
    const listed = await env.SHARES_BUCKET.list({ prefix: `shares/${shareId}/`, cursor });
    if (listed.objects.length > 0) {
      await env.SHARES_BUCKET.delete(listed.objects.map((o) => o.key));
    }
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
  await env.DB.prepare('DELETE FROM shares WHERE id = ?').bind(shareId).run();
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
