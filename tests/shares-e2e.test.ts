import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { setTestCfEnv, type CfEnv, type SessionRecord, type ShareRecord, type UserRecord } from '../src/lib/cf-env';
import { POST as deployPost } from '../src/pages/api/deploy';
import { POST as unlockPost } from '../src/pages/api/unlock/[id]';
import { GET as previewGet } from '../src/pages/api/preview/[id]';
import { GET as downloadGet } from '../src/pages/download/[id]';
import { GET as staticSiteGet } from '../src/pages/s/[slug]/[...path]';
import { PATCH as extendPatch, DELETE as deleteShare } from '../src/pages/api/deployments/[id]';
import { POST as registerPost } from '../src/pages/api/auth/register';
import { POST as loginPost } from '../src/pages/api/auth/login';
import { POST as logoutPost } from '../src/pages/api/auth/logout';

function createMockCfEnv(): CfEnv {
  const bucket = new Map<string, { bytes: Uint8Array; contentType?: string }>();
  const rows = new Map<string, ShareRecord>();
  const users = new Map<string, UserRecord>();
  const sessions = new Map<string, SessionRecord>();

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
                if (query.includes('FROM sessions s')) {
                  const sid = values[0] as string;
                  const sess = sessions.get(sid);
                  if (!sess) return null;
                  const user = users.get(sess.user_id);
                  if (!user) return null;
                  return {
                    id: user.id,
                    email: user.email,
                    created_at: user.created_at,
                    expires_at: sess.expires_at,
                  } as unknown as T;
                }
                if (query.includes('FROM users WHERE email = ?')) {
                  const email = values[0] as string;
                  for (const u of users.values()) {
                    if (u.email === email) return u as unknown as T;
                  }
                  return null;
                }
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
                if (query.startsWith('INSERT INTO users')) {
                  const [id, email, password_hash, created_at] = values as [string, string, string, string];
                  users.set(id, { id, email, password_hash, created_at });
                } else if (query.startsWith('INSERT INTO sessions')) {
                  const [id, user_id, expires_at, created_at] = values as [string, string, string, string];
                  sessions.set(id, { id, user_id, expires_at, created_at });
                } else if (query.startsWith('DELETE FROM sessions')) {
                  const [id] = values as [string];
                  sessions.delete(id);
                } else if (query.startsWith('INSERT INTO shares')) {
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
                    user_id,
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
                    string | null,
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
                    user_id: user_id ?? null,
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

describe('Native R2 + D1 Shares & Auth HTTP Seam', () => {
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

    const lockedPreview = await previewGet({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/preview/${deployed.id}`),
    } as any);
    expect(lockedPreview.status).toBe(401);

    const badUnlock = await unlockPost({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/unlock/${deployed.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'wrong' }),
      }),
    } as any);
    expect(badUnlock.status).toBe(401);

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

  it('registers, logs in, and allows authenticated owner to extend/delete without manageToken', async () => {
    const regRes = await registerPost({
      request: new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alice@example.com', password: 'password123' }),
      }),
    } as any);
    expect(regRes.status).toBe(201);
    const regCookie = regRes.headers.get('set-cookie')!.split(';')[0];

    // Upload while authenticated
    const form = new FormData();
    form.append('file', new File(['owned'], 'owned.txt', { type: 'text/plain' }));
    const deployRes = await deployPost({
      request: new Request('http://localhost/api/deploy', {
        method: 'POST',
        headers: { cookie: regCookie },
        body: form,
      }),
      url: new URL('http://localhost/api/deploy'),
    } as any);
    const deployed = (await deployRes.json()) as any;

    // Logout, then login again
    await logoutPost({
      request: new Request('http://localhost/api/auth/logout', {
        method: 'POST',
        headers: { cookie: regCookie },
      }),
    } as any);

    const loginRes = await loginPost({
      request: new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'alice@example.com', password: 'password123' }),
      }),
    } as any);
    expect(loginRes.status).toBe(200);
    const loginCookie = loginRes.headers.get('set-cookie')!.split(';')[0];

    // Extend & delete using session cookie (no manageToken header)
    const extRes = await extendPatch({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/deployments/${deployed.id}`, {
        method: 'PATCH',
        headers: { cookie: loginCookie },
      }),
    } as any);
    expect(extRes.status).toBe(200);

    const delRes = await deleteShare({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/deployments/${deployed.id}`, {
        method: 'DELETE',
        headers: { cookie: loginCookie },
      }),
    } as any);
    expect(delRes.status).toBe(200);
  });
});
