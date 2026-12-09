import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { setTestCfEnv, type CfEnv, type ShareRecord } from '../src/lib/cf-env';
import { POST as deployPost } from '../src/pages/api/deploy';
import { POST as unlockPost } from '../src/pages/api/unlock/[id]';
import { GET as previewGet } from '../src/pages/api/preview/[id]';
import { GET as downloadGet } from '../src/pages/download/[id]';
import { GET as staticSiteGet } from '../src/pages/s/[slug]/[...path]';
import { PATCH as extendPatch, DELETE as deleteShare } from '../src/pages/api/deployments/[id]';

function createMockCfEnv(): CfEnv {
  const bucket = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  const rows = new Map<string, ShareRecord>();

  return {
    SESSION_SECRET: 'test-secret',
    SHARES_BUCKET: {
      async put(key, value, options) {
        const bytes =
          value instanceof Uint8Array
            ? value
            : typeof value === 'string'
              ? new TextEncoder().encode(value)
              : new Uint8Array(value);
        bucket.set(key, { bytes, contentType: options?.httpMetadata?.contentType });
      },
      async get(key) {
        const item = bucket.get(key);
        if (!item) return null;
        return {
          body: item.bytes,
          async arrayBuffer() {
            return item.bytes.buffer.slice(item.bytes.byteOffset, item.bytes.byteOffset + item.bytes.byteLength) as ArrayBuffer;
          },
          httpMetadata: { contentType: item.contentType },
        };
      },
      async delete(keys) {
        const arr = Array.isArray(keys) ? keys : [keys];
        for (const k of arr) bucket.delete(k);
      },
      async list(options) {
        const prefix = options?.prefix || '';
        const objects = Array.from(bucket.keys())
          .filter((k) => k.startsWith(prefix))
          .map((key) => ({ key }));
        return { objects };
      },
    },
    DB: {
      prepare(query: string) {
        return {
          bind(...values: unknown[]) {
            return {
              async first<T = unknown>(): Promise<T | null> {
                if (query.includes('WHERE slug = ?')) {
                  const slug = values[0] as string;
                  for (const r of rows.values()) {
                    if (r.slug === slug) return r as unknown as T;
                  }
                  return null;
                }
                if (query.includes('WHERE id = ? OR slug = ?')) {
                  const [id, slug] = values as [string, string];
                  for (const r of rows.values()) {
                    if (r.id === id || r.slug === slug) return r as unknown as T;
                  }
                  return null;
                }
                return null;
              },
              async all<T = unknown>() {
                return { results: Array.from(rows.values()) as unknown as T[] };
              },
              async run() {
                if (query.startsWith('INSERT INTO shares')) {
                  const [
                    id,
                    slug,
                    filename,
                    content_type,
                    size,
                    is_zip_site,
                    password_hash,
                    manage_token_hash,
                    expires_at,
                    created_at,
                  ] = values as [
                    string,
                    string,
                    string,
                    string,
                    number,
                    number,
                    string | null,
                    string,
                    string | null,
                    string,
                  ];
                  rows.set(id, {
                    id,
                    slug,
                    filename,
                    content_type,
                    size,
                    is_zip_site,
                    password_hash,
                    manage_token_hash,
                    expires_at,
                    views: 0,
                    created_at,
                  });
                } else if (query.startsWith('UPDATE shares SET expires_at')) {
                  const [expires_at, id] = values as [string, string];
                  const row = rows.get(id);
                  if (row) row.expires_at = expires_at;
                } else if (query.startsWith('DELETE FROM shares')) {
                  const [id] = values as [string];
                  rows.delete(id);
                }
                return { success: true };
              },
            };
          },
        };
      },
    },
  };
}

describe('Native R2 + D1 Shares HTTP Seam', () => {
  beforeEach(() => {
    setTestCfEnv(createMockCfEnv());
  });

  afterEach(() => {
    setTestCfEnv(null);
  });

  it('uploads a general file, previews/downloads it, extends +24h, and deletes with manageToken', async () => {
    const form = new FormData();
    form.append('file', new File(['hello world'], 'notes.txt', { type: 'text/plain' }));
    form.append('expiresIn', '24h');

    const deployRes = await deployPost({
      request: new Request('http://localhost/api/deploy', { method: 'POST', body: form }),
      url: new URL('http://localhost/api/deploy'),
    } as any);

    expect(deployRes.status).toBe(200);
    const deployed = (await deployRes.json()) as any;
    expect(deployed.success).toBe(true);
    expect(deployed.manageToken).toBeTruthy();

    const dlRes = await downloadGet({
      params: { id: deployed.id },
      request: new Request(`http://localhost/download/${deployed.id}`),
    } as any);
    expect(dlRes.status).toBe(200);
    expect(await dlRes.text()).toBe('hello world');

    // Extend without token -> 401
    const unauthExtend = await extendPatch({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/deployments/${deployed.id}`, { method: 'PATCH' }),
    } as any);
    expect(unauthExtend.status).toBe(401);

    // Extend with valid manageToken -> 200
    const authExtend = await extendPatch({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/deployments/${deployed.id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${deployed.manageToken}` },
      }),
    } as any);
    expect(authExtend.status).toBe(200);

    // Delete with valid manageToken -> 200, then download -> 404
    const delRes = await deleteShare({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/deployments/${deployed.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${deployed.manageToken}` },
      }),
    } as any);
    expect(delRes.status).toBe(200);

    const afterDel = await downloadGet({
      params: { id: deployed.id },
      request: new Request(`http://localhost/download/${deployed.id}`),
    } as any);
    expect(afterDel.status).toBe(404);
  });

  it('enforces server-side Password Gate across preview and download', async () => {
    const form = new FormData();
    form.append('file', new File(['<h1>Secret</h1>'], 'secret.html', { type: 'text/html' }));
    form.append('password', 's3cr3t');

    const deployRes = await deployPost({
      request: new Request('http://localhost/api/deploy', { method: 'POST', body: form }),
      url: new URL('http://localhost/api/deploy'),
    } as any);
    const deployed = (await deployRes.json()) as any;

    // Locked preview -> 401
    const lockedPreview = await previewGet({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/preview/${deployed.id}`),
    } as any);
    expect(lockedPreview.status).toBe(401);

    // Wrong password -> 401
    const badUnlock = await unlockPost({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/unlock/${deployed.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'wrong' }),
      }),
    } as any);
    expect(badUnlock.status).toBe(401);

    // Correct password -> 200 + Set-Cookie
    const goodUnlock = await unlockPost({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/unlock/${deployed.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 's3cr3t' }),
      }),
    } as any);
    expect(goodUnlock.status).toBe(200);
    const setCookie = goodUnlock.headers.get('set-cookie')!;
    expect(setCookie).toContain('HttpOnly');

    // Unlocked preview -> 200 with sandbox CSP
    const unlockedPreview = await previewGet({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/preview/${deployed.id}`, {
        headers: { cookie: setCookie.split(';')[0] },
      }),
    } as any);
    expect(unlockedPreview.status).toBe(200);
    expect(unlockedPreview.headers.get('content-security-policy')).toContain("object-src 'none'");
  });

  it('extracts .zip static sites and serves them at /s/[slug]/*', async () => {
    const zipBytes = zipSync({
      'dist/index.html': strToU8('<html><body>Hello ZIP</body></html>'),
      'dist/style.css': strToU8('body { color: red; }'),
    });
    const form = new FormData();
    form.append('file', new File([zipBytes as BlobPart], 'site.zip', { type: 'application/zip' }));
    form.append('slug', 'my-site');

    const deployRes = await deployPost({
      request: new Request('http://localhost/api/deploy', { method: 'POST', body: form }),
      url: new URL('http://localhost/api/deploy'),
    } as any);
    const deployed = (await deployRes.json()) as any;
    expect(deployed.isZipSite).toBe(true);
    expect(deployed.url).toContain('/s/my-site/');

    const siteRes = await staticSiteGet({
      params: { slug: 'my-site', path: '' },
      request: new Request('http://localhost/s/my-site/'),
      redirect: (url: string) => Response.redirect(url, 302),
    } as any);
    expect(siteRes.status).toBe(200);
    expect(await siteRes.text()).toContain('Hello ZIP');
    expect(siteRes.headers.get('content-security-policy')).toContain("object-src 'none'");
  });
});
