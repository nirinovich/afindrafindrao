import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { setTestCfEnv } from '../src/lib/cf-env';
import { createMockCfEnvHandle, type MockCfEnvHandle } from './helpers/mock-cf-env';
import { POST as deployPost } from '../src/pages/api/deploy';
import { GET as previewGet } from '../src/pages/api/preview/[id]';
import { GET as downloadGet } from '../src/pages/download/[id]';
import { GET as staticSiteGet } from '../src/pages/s/[slug]/[...path]';
import { PATCH as extendPatch, DELETE as deleteShare } from '../src/pages/api/deployments/[id]';
import { POST as registerPost } from '../src/pages/api/auth/register';
import { POST as loginPost } from '../src/pages/api/auth/login';
import { POST as logoutPost } from '../src/pages/api/auth/logout';

let handle: MockCfEnvHandle;

function deployCtx(form: FormData, headers: Record<string, string> = {}) {
  return {
    request: new Request('http://localhost/api/deploy', { method: 'POST', body: form, headers }),
    url: new URL('http://localhost/api/deploy'),
  } as any;
}

describe('Native R2 + D1 Shares & Auth HTTP Seam', () => {
  beforeEach(() => {
    handle = createMockCfEnvHandle();
    setTestCfEnv(handle.env);
  });

  afterEach(() => {
    setTestCfEnv(null);
  });

  it('uploads a general file, previews/downloads it, extends +24h, and deletes with manageToken', async () => {
    const form = new FormData();
    form.append('file', new File(['hello world'], 'notes.txt', { type: 'text/plain' }));
    form.append('expiresIn', '24h');

    const deployRes = await deployPost(deployCtx(form));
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

    const deployRes = await deployPost(deployCtx(form));
    const deployed = (await deployRes.json()) as any;

    const lockedPreview = await previewGet({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/preview/${deployed.id}`),
    } as any);
    expect(lockedPreview.status).toBe(401);

    const lockedDownload = await downloadGet({
      params: { id: deployed.id },
      request: new Request(`http://localhost/download/${deployed.id}`),
    } as any);
    expect(lockedDownload.status).toBe(401);

    const badUnlock = await (await import('../src/pages/api/unlock/[id]')).POST({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/unlock/${deployed.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'wrong' }),
      }),
    } as any);
    expect(badUnlock.status).toBe(401);

    const goodUnlock = await (await import('../src/pages/api/unlock/[id]')).POST({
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
    expect(setCookie).toContain('Secure');

    const unlockedPreview = await previewGet({
      params: { id: deployed.id },
      request: new Request(`http://localhost/api/preview/${deployed.id}`, {
        headers: { cookie: setCookie.split(';')[0] },
      }),
    } as any);
    expect(unlockedPreview.status).toBe(200);
    expect(unlockedPreview.headers.get('content-security-policy')).toContain("object-src 'none'");
    expect(unlockedPreview.headers.get('content-security-policy')).toContain('sandbox allow-scripts');
    expect(unlockedPreview.headers.get('content-security-policy')).not.toContain('allow-same-origin');
  });

  it('extracts .zip static sites and serves them at /s/[slug]/*', async () => {
    const zipBytes = zipSync({
      'dist/index.html': strToU8('<html><body>Hello ZIP</body></html>'),
      'dist/style.css': strToU8('body { color: red; }'),
    });
    const form = new FormData();
    form.append('file', new File([zipBytes as BlobPart], 'site.zip', { type: 'application/zip' }));
    form.append('slug', 'my-site');

    const deployRes = await deployPost(deployCtx(form));
    const deployed = (await deployRes.json()) as any;
    expect(deployed.isZipSite).toBe(true);
    expect(deployed.url).toContain('/s/my-site/');

    const siteRes = await staticSiteGet({
      params: { slug: 'my-site', path: '' },
      request: new Request('http://localhost/s/my-site/'),
      redirect: (url: string) => Response.redirect(url, 302),
    } as any);
    expect(siteRes.status).toBe(200);
    const siteBody = await siteRes.text();
    expect(siteBody).toContain('Hello ZIP');
    expect(siteBody).toContain('data-afindrafindrao-banner');
    expect(siteBody).toContain('Télécharger le .zip');
    expect(siteBody).toContain(`/download/${deployed.id}`);
    expect(siteRes.headers.get('content-security-policy')).toContain("object-src 'none'");
    expect(siteRes.headers.get('content-security-policy')).toContain('allow-downloads');
  });

  it('serves an uppercase INDEX.HTML zip entry at the site root', async () => {
    const zipBytes = zipSync({
      'INDEX.HTML': strToU8('<html><body>Upper</body></html>'),
    });
    const form = new FormData();
    form.append('file', new File([zipBytes as BlobPart], 'site.zip', { type: 'application/zip' }));
    form.append('slug', 'upper-site');

    const deployRes = await deployPost(deployCtx(form));
    const deployed = (await deployRes.json()) as any;
    expect(deployed.isZipSite).toBe(true);

    const siteRes = await staticSiteGet({
      params: { slug: 'upper-site', path: '' },
      request: new Request('http://localhost/s/upper-site/'),
      redirect: (url: string) => Response.redirect(url, 302),
    } as any);
    expect(siteRes.status).toBe(200);
    expect(await siteRes.text()).toContain('Upper');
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
    expect(regRes.headers.get('set-cookie')).toContain('Secure');

    // Upload while authenticated
    const form = new FormData();
    form.append('file', new File(['owned'], 'owned.txt', { type: 'text/plain' }));
    const deployRes = await deployPost(deployCtx(form, { cookie: regCookie }));
    const deployed = (await deployRes.json()) as any;
    expect(deployRes.status).toBe(200);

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
