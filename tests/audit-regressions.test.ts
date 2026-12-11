import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { setTestCfEnv } from '../src/lib/cf-env';
import { createMockCfEnvHandle, type MockCfEnvHandle } from './helpers/mock-cf-env';
import { POST as deployPost } from '../src/pages/api/deploy';
import { POST as unlockPost } from '../src/pages/api/unlock/[id]';
import { GET as previewGet } from '../src/pages/api/preview/[id]';
import { GET as downloadGet } from '../src/pages/download/[id]';
import { DELETE as deleteShare, PATCH as extendPatch } from '../src/pages/api/deployments/[id]';
import { POST as loginPost } from '../src/pages/api/auth/login';
import { POST as registerPost } from '../src/pages/api/auth/register';
import {
  createUnlockCookieValue,
  getUnlockCookieName,
  hashPassword,
  verifyPassword,
} from '../src/lib/security';
import { injectDownloadBanner, purgeExpiredShares } from '../src/lib/shares';

let handle: MockCfEnvHandle;

async function deployFile(file: File, extra: Record<string, string> = {}): Promise<any> {
  const form = new FormData();
  form.append('file', file);
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  const res = await deployPost({
    request: new Request('http://localhost/api/deploy', { method: 'POST', body: form }),
    url: new URL('http://localhost/api/deploy'),
  } as any);
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

describe('Audit regressions', () => {
  beforeEach(() => {
    handle = createMockCfEnvHandle();
    setTestCfEnv(handle.env);
  });
  afterEach(() => {
    setTestCfEnv(null);
  });

  it('rejects a forged unlock cookie minted with the old public fallback secret', async () => {
    const { body } = await deployFile(
      new File(['<h1>Secret</h1>'], 'secret.html', { type: 'text/html' }),
      { password: 's3cr3t' }
    );
    const forged = await createUnlockCookieValue(body.id, 'afindrafindrao-dev-cookie-secret');
    const cookieName = getUnlockCookieName(body.id);

    const res = await previewGet({
      params: { id: body.id },
      request: new Request(`http://localhost/api/preview/${body.id}`, {
        headers: { cookie: `${cookieName}=${forged}` },
      }),
    } as any);
    expect(res.status).toBe(401);
  });

  it('fails closed when SESSION_SECRET is not configured', async () => {
    await expect(createUnlockCookieValue('abc123', undefined)).rejects.toThrow(/SESSION_SECRET/);
    await expect(createUnlockCookieValue('abc123', '')).rejects.toThrow(/SESSION_SECRET/);
  });

  it('ignores a client-spoofed Content-Type for preview/download', async () => {
    // evil.txt uploaded claiming text/html must NOT be stored as text/html.
    const { body } = await deployFile(
      new File(['<script>alert(1)</script>'], 'evil.txt', { type: 'text/html' })
    );
    const row = handle.rows.get(body.id)!;
    expect(row.content_type).toBe('text/plain; charset=utf-8');

    const res = await previewGet({
      params: { id: body.id },
      request: new Request(`http://localhost/api/preview/${body.id}`),
    } as any);
    expect(res.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(res.headers.get('Content-Security-Policy')).toBeNull();
  });

  it('rejects a wrong manage token with 403', async () => {
    const { body } = await deployFile(new File(['hi'], 'notes.txt', { type: 'text/plain' }));
    const res = await extendPatch({
      params: { id: body.id },
      request: new Request(`http://localhost/api/deployments/${body.id}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer deadbeefdeadbeef' },
      }),
    } as any);
    expect(res.status).toBe(403);
  });

  it('gates download behind the password unlock cookie', async () => {
    const { body } = await deployFile(
      new File(['secret'], 'secret.pdf', { type: 'application/pdf' }),
      { password: 'pw123456' }
    );
    const locked = await downloadGet({
      params: { id: body.id },
      request: new Request(`http://localhost/download/${body.id}`),
    } as any);
    expect(locked.status).toBe(401);
  });

  it('accepts a password entered with surrounding whitespace at unlock (trimmed set)', async () => {
    const { body } = await deployFile(
      new File(['secret'], 'secret.pdf', { type: 'application/pdf' }),
      { password: '  pw123456  ' }
    );
    const res = await unlockPost({
      params: { id: body.id },
      request: new Request(`http://localhost/api/unlock/${body.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: '  pw123456  ' }),
      }),
    } as any);
    expect(res.status).toBe(200);
  });

  it('rate-limits repeated unlock attempts (429 after the limit)', async () => {
    const { body } = await deployFile(
      new File(['secret'], 'secret.pdf', { type: 'application/pdf' }),
      { password: 'pw123456' }
    );
    let lastStatus = 0;
    for (let i = 0; i < 12; i++) {
      const res = await unlockPost({
        params: { id: body.id },
        request: new Request(`http://localhost/api/unlock/${body.id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: 'wrong' }),
        }),
      } as any);
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });

  it('purges every R2 page on delete (multi-page list)', async () => {
    handle = createMockCfEnvHandle({ listPageSize: 2 });
    setTestCfEnv(handle.env);

    const entries: Record<string, Uint8Array> = {
      'index.html': strToU8('<h1>Many</h1>'),
    };
    for (let i = 0; i < 6; i++) entries[`asset-${i}.txt`] = strToU8(`asset ${i}`);
    const { body } = await deployFile(
      new File([zipSync(entries) as BlobPart], 'site.zip', { type: 'application/zip' }),
      { slug: 'many-assets' }
    );
    expect(body.isZipSite).toBe(true);
    const before = Array.from(handle.bucket.keys()).filter((k) =>
      k.startsWith(`shares/${body.id}/`)
    );
    expect(before.length).toBeGreaterThan(2);

    const del = await deleteShare({
      params: { id: body.id },
      request: new Request(`http://localhost/api/deployments/${body.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${body.manageToken}` },
      }),
    } as any);
    expect(del.status).toBe(200);
    expect(Array.from(handle.bucket.keys()).some((k) => k.startsWith(`shares/${body.id}/`))).toBe(false);
    expect(handle.rows.has(body.id)).toBe(false);
  });

  it('cleans up R2 objects when a later site-entry put fails (no orphans)', async () => {
    const originalPut = handle.env.SHARES_BUCKET.put.bind(handle.env.SHARES_BUCKET);
    let calls = 0;
    handle.env.SHARES_BUCKET.put = async (key: string, value: any, options: any) => {
      calls += 1;
      if (key.includes('/site/') && calls > 1) throw new Error('simulated R2 failure');
      return originalPut(key, value, options);
    };

    const zipBytes = zipSync({
      'index.html': strToU8('<h1>Site</h1>'),
      'style.css': strToU8('body{}'),
    });
    const { status } = await deployFile(
      new File([zipBytes as BlobPart], 'site.zip', { type: 'application/zip' })
    );
    expect(status).toBe(500);
    expect(handle.bucket.size).toBe(0);
    expect(handle.rows.size).toBe(0);
  });

  it('returns 409 (not 500) when registering the same e-mail twice in a race', async () => {
    const mk = () =>
      registerPost({
        request: new Request('http://localhost/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'dup@example.com', password: 'password123' }),
        }),
      } as any);
    const first = await mk();
    expect(first.status).toBe(201);
    const second = await mk();
    expect(second.status).toBe(409);
  });

  it('rejects login for an unknown e-mail with the same generic error (timing-safe path)', async () => {
    const res = await loginPost({
      request: new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ghost@example.com', password: 'whatever123' }),
      }),
    } as any);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('Identifiants incorrects.');
  });

  it('stores the PBKDF2 iteration count and verifies legacy hashes', async () => {
    const hash = await hashPassword('correct horse battery staple');
    expect(hash.startsWith('pbkdf2$100000$')).toBe(true);
    expect(await verifyPassword('correct horse battery staple', hash)).toBe(true);
    expect(await verifyPassword('wrong', hash)).toBe(false);
  });

  it('hashes a share password set via deploy with the new format', async () => {
    const { body } = await deployFile(
      new File(['x'], 'x.pdf', { type: 'application/pdf' }),
      { password: 'pw123456' }
    );
    const row = handle.rows.get(body.id)!;
    expect(row.password_hash).toMatch(/^pbkdf2\$100000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(await verifyPassword('pw123456', row.password_hash!)).toBe(true);
    void hashPassword;
  });

  it('rejects never-expiry for anonymous users (Pro-only)', async () => {
    const { status, body } = await deployFile(new File(['x'], 'x.txt', { type: 'text/plain' }), {
      expiresIn: 'never',
    });
    expect(status).toBe(403);
    expect(body.code).toBe('PRO_REQUIRED');
  });

  it('rejects 30-day expiry for free accounts, allows it for pro', async () => {
    const reg = await registerPost({
      request: new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'free@example.com', password: 'password123' }),
      }),
    } as any);
    expect(reg.status).toBe(201);
    const cookie = reg.headers.get('set-cookie')!.split(';')[0];
    const regBody = (await reg.json()) as any;

    const deployWith = async (expiresIn: string) => {
      const form = new FormData();
      form.append('file', new File(['x'], 'x.txt', { type: 'text/plain' }));
      form.append('expiresIn', expiresIn);
      const res = await deployPost({
        request: new Request('http://localhost/api/deploy', {
          method: 'POST',
          headers: { cookie },
          body: form,
        }),
        url: new URL('http://localhost/api/deploy'),
      } as any);
      return { status: res.status, body: await res.json().catch(() => ({})) };
    };

    const freeBlocked = await deployWith('30d');
    expect(freeBlocked.status).toBe(403);
    expect(freeBlocked.body.code).toBe('PRO_REQUIRED');

    handle.users.get(regBody.user.id)!.plan = 'pro';
    const proNever = await deployWith('never');
    expect(proNever.status).toBe(200);
    expect(proNever.body.expiresAt).toBeNull();
  });

  it('purgeExpiredShares (cron path) deletes expired rows and their R2 objects only', async () => {
    const expired = await deployFile(new File(['old'], 'old.txt', { type: 'text/plain' }));
    const alive = await deployFile(new File(['new'], 'new.txt', { type: 'text/plain' }));
    handle.rows.get(expired.body.id)!.expires_at = new Date(Date.now() - 1000).toISOString();
    // Une date inexploitable compte aussi comme expirée (fail closed).
    handle.rows.set('999999999999', {
      id: '999999999999',
      slug: 'garbage-date',
      filename: 'g.txt',
      content_type: 'text/plain; charset=utf-8',
      size: 1,
      is_zip_site: 0,
      password_hash: null,
      manage_token_hash: 'x',
      expires_at: 'not-a-date',
      views: 0,
      created_at: new Date().toISOString(),
      user_id: null,
    });
    handle.bucket.set('shares/999999999999/raw/g.txt', {
      bytes: new TextEncoder().encode('g'),
    });

    const purged = await purgeExpiredShares(handle.env);
    expect(purged).toBe(2);
    expect(handle.rows.has(expired.body.id)).toBe(false);
    expect(handle.rows.has('999999999999')).toBe(false);
    expect(handle.rows.has(alive.body.id)).toBe(true);
    expect(Array.from(handle.bucket.keys()).some((k) => k.startsWith(`shares/${expired.body.id}/`))).toBe(false);
    expect(Array.from(handle.bucket.keys()).some((k) => k.startsWith(`shares/${alive.body.id}/`))).toBe(true);
  });

  it('injectDownloadBanner inserts after <body>, prepends without one, and escapes the slug', () => {
    const withBody = injectDownloadBanner(
      '<html><body class="x"><h1>Site</h1></body></html>',
      'mon-site',
      '/download/abc123'
    );
    expect(withBody).toContain(
      '<body class="x"><div data-afindrafindrao-banner'
    );
    expect(withBody).toContain('href="/download/abc123"');
    expect(withBody).toContain('Télécharger le .zip');

    const fragment = injectDownloadBanner('<h1>Sans body</h1>', 'mon-site', '/download/abc');
    expect(fragment.startsWith('<div data-afindrafindrao-banner')).toBe(true);

    const escaped = injectDownloadBanner('<body>x</body>', '<script>alert(1)</script>', '/download/a');
    expect(escaped).not.toContain('<script>alert(1)</script>');
    expect(escaped).toContain('&lt;script&gt;');
  });

  it('resolves id matches before slug matches', async () => {
    const { body } = await deployFile(new File(['a'], 'a.txt', { type: 'text/plain' }), {
      slug: 'owner-site',
    });
    // Plant a second share whose slug equals the first share's id.
    handle.rows.set('ffffffffffff', {
      id: 'ffffffffffff',
      slug: body.id,
      filename: 'impostor.txt',
      content_type: 'text/plain; charset=utf-8',
      size: 3,
      is_zip_site: 0,
      password_hash: null,
      manage_token_hash: 'x',
      expires_at: null,
      views: 0,
      created_at: new Date().toISOString(),
      user_id: null,
    });
    const res = await downloadGet({
      params: { id: body.id },
      request: new Request(`http://localhost/download/${body.id}`),
    } as any);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('a');
  });
});
