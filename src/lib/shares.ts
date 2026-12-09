import type { CfEnv, ShareRecord } from './cf-env';

export const SANDBOX_CSP =
  "default-src 'self' 'unsafe-inline' data: blob:; script-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'self'";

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

export function inferContentType(filename: string, fallback = 'application/octet-stream'): string {
  const lower = filename.toLowerCase();
  const dotIdx = lower.lastIndexOf('.');
  if (dotIdx !== -1) {
    const ext = lower.slice(dotIdx);
    if (MIME_MAP[ext]) return MIME_MAP[ext];
  }
  return fallback || 'application/octet-stream';
}

export function isSandboxableType(contentType: string): boolean {
  const lower = contentType.toLowerCase();
  return lower.startsWith('text/html') || lower.includes('image/svg+xml');
}

export function isShareExpired(share: Pick<ShareRecord, 'expires_at'>): boolean {
  if (!share.expires_at) return false;
  const ts = Date.parse(share.expires_at);
  return Number.isFinite(ts) && ts <= Date.now();
}

export async function getShareByIdOrSlug(
  db: CfEnv['DB'],
  idOrSlug: string
): Promise<ShareRecord | null> {
  return db
    .prepare('SELECT * FROM shares WHERE id = ? OR slug = ? LIMIT 1')
    .bind(idOrSlug, idOrSlug)
    .first<ShareRecord>();
}

export async function purgeShareAssets(env: CfEnv, shareId: string): Promise<void> {
  const listed = await env.SHARES_BUCKET.list({ prefix: `shares/${shareId}/` });
  if (listed.objects.length > 0) {
    await env.SHARES_BUCKET.delete(listed.objects.map((o) => o.key));
  }
  await env.DB.prepare('DELETE FROM shares WHERE id = ?').bind(shareId).run();
}
