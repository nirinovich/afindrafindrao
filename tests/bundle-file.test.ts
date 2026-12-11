import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { setTestCfEnv } from '../src/lib/cf-env';
import { createMockCfEnvHandle, type MockCfEnvHandle } from './helpers/mock-cf-env';
import { POST as cliPost } from '../src/pages/cli';
import { POST as uploadPost } from '../src/pages/upload';
import { POST as bundleCreate } from '../src/pages/api/bundle';
import { GET as bundleFileGet } from '../src/pages/bundle/[id]/[...file]';
import { GET as downloadGet } from '../src/pages/download/[id]';
import { POST as unlockPost } from '../src/pages/api/unlock/[id]';

let handle: MockCfEnvHandle;

beforeEach(() => {
  handle = createMockCfEnvHandle();
  setTestCfEnv(handle.env);
});
afterEach(() => {
  setTestCfEnv(null);
});

function ctx(partial: Record<string, unknown>): any {
  return { request: undefined, url: new URL('http://localhost/'), ...partial };
}

describe('CLI transfers and bundles (merged into the main Worker)', () => {
  it('POST /cli stores the body and returns a download URL', async () => {
    const url = new URL('http://localhost/cli');
    const res = await cliPost(
      ctx({
        request: new Request(url, { method: 'POST', body: 'hello cli', headers: { 'Content-Type': 'text/plain' } }),
        url,
      })
    );
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toMatch(/^http:\/\/localhost\/download\/[a-z0-9]{8}\n$/);
    const code = text.trim().split('/').pop()!;

    const dl = await downloadGet({
      params: { id: code },
      request: new Request(`http://localhost/download/${code}`),
    } as any);
    expect(dl.status).toBe(200);
    expect(dl.headers.get('Content-Disposition')).toContain('transfert-cli.bin');
    expect(await dl.text()).toBe('hello cli');
  });

  it('POST /cli rejects an empty body, and /upload serves its file by code', async () => {
    const emptyUrl = new URL('http://localhost/cli');
    const empty = await cliPost(
      ctx({ request: new Request(emptyUrl, { method: 'POST', body: '' }), url: emptyUrl })
    );
    expect(empty.status).toBe(400);

    const form = new FormData();
    form.append('nom', 'Tester');
    form.append('fichier', new File(['legacy upload'], 'notes.txt', { type: 'text/plain' }));
    const upUrl = new URL('http://localhost/upload');
    const up = await uploadPost(
      ctx({
        request: new Request(upUrl, { method: 'POST', body: form }),
        url: upUrl,
      })
    );
    expect(up.status).toBe(200);
    const body = (await up.json()) as any;
    expect(body.succes).toBe(true);
    expect(body.lien).toContain(`/download/${body.id}`);

    const dl = await downloadGet({
      params: { id: body.id },
      request: new Request(`http://localhost/download/${body.id}`),
    } as any);
    expect(dl.status).toBe(200);
    expect(await dl.text()).toBe('legacy upload');
  });

  it('POST /api/bundle stores files; the file route serves them inline, by Range, and as attachment', async () => {
    const form = new FormData();
    form.append('nom', 'Tester');
    form.append('duree', '60');
    form.append('fichiers', new File(['%PDF-1.4 contenu pdf'], 'doc.pdf', { type: 'application/pdf' }));
    form.append('fichiers', new File(['hello bundle'], 'notes.txt', { type: 'text/plain' }));
    const url = new URL('http://localhost/api/bundle');
    const res = await bundleCreate(
      ctx({ request: new Request(url, { method: 'POST', body: form }), url })
    );
    expect(res.status).toBe(200);
    const created = (await res.json()) as any;
    expect(created.succes).toBe(true);
    expect(created.nombreFichiers).toBe(2);
    expect(created.fichiers[0].lienFichier).toContain(`/bundle/${created.bundleId}/`);

    const fileUrl = new URL(`http://localhost/bundle/${created.bundleId}/doc.pdf`);
    const inline = await bundleFileGet(
      ctx({
        params: { id: created.bundleId, file: 'doc.pdf' },
        request: new Request(fileUrl),
        url: fileUrl,
      })
    );
    expect(inline.status).toBe(200);
    expect(inline.headers.get('Content-Type')).toBe('application/pdf');
    expect(inline.headers.get('Content-Disposition')).toContain('inline');
    expect(await inline.text()).toBe('%PDF-1.4 contenu pdf');

    const ranged = await bundleFileGet(
      ctx({
        params: { id: created.bundleId, file: 'doc.pdf' },
        request: new Request(fileUrl, { headers: { Range: 'bytes=4-9' } }),
        url: fileUrl,
      })
    );
    expect(ranged.status).toBe(206);
    expect(ranged.headers.get('Content-Range')).toBe('bytes 4-9/20');
    expect(await ranged.text()).toBe('-1.4 c');

    const dlUrl = new URL(`http://localhost/bundle/${created.bundleId}/doc.pdf?download=1`);
    const dl = await bundleFileGet(
      ctx({
        params: { id: created.bundleId, file: 'doc.pdf' },
        request: new Request(dlUrl),
        url: dlUrl,
      })
    );
    expect(dl.headers.get('Content-Disposition')).toContain('attachment');

    const missing = await bundleFileGet(
      ctx({
        params: { id: created.bundleId, file: '../secret.txt' },
        request: new Request(fileUrl),
        url: fileUrl,
      })
    );
    expect(missing.status).toBe(404);
  });

  it('password-protected bundles gate the file route until unlocked', async () => {
    const form = new FormData();
    form.append('fichiers', new File(['secret bundle'], 'secret.txt', { type: 'text/plain' }));
    form.append('password', 'bundle-pw-123');
    const url = new URL('http://localhost/api/bundle');
    const res = await bundleCreate(
      ctx({ request: new Request(url, { method: 'POST', body: form }), url })
    );
    expect(res.status).toBe(200);
    const created = (await res.json()) as any;

    const fileUrl = new URL(`http://localhost/bundle/${created.bundleId}/secret.txt`);
    const locked = await bundleFileGet(
      ctx({
        params: { id: created.bundleId, file: 'secret.txt' },
        request: new Request(fileUrl),
        url: fileUrl,
      })
    );
    expect(locked.status).toBe(401);

    const badUnlock = await unlockPost({
      params: { id: created.bundleId },
      request: new Request(`http://localhost/api/unlock/${created.bundleId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'wrong' }),
      }),
    } as any);
    expect(badUnlock.status).toBe(401);

    const goodUnlock = await unlockPost({
      params: { id: created.bundleId },
      request: new Request(`http://localhost/api/unlock/${created.bundleId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'bundle-pw-123' }),
      }),
    } as any);
    expect(goodUnlock.status).toBe(200);
    const cookie = goodUnlock.headers.get('set-cookie')!.split(';')[0];

    const unlocked = await bundleFileGet(
      ctx({
        params: { id: created.bundleId, file: 'secret.txt' },
        request: new Request(fileUrl, { headers: { cookie } }),
        url: fileUrl,
      })
    );
    expect(unlocked.status).toBe(200);
    expect(await unlocked.text()).toBe('secret bundle');
  });
});
