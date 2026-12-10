import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { GET } from '../src/pages/api/preview/[id]';
import { POST as deployPost } from '../src/pages/api/deploy';
import { setTestCfEnv } from '../src/lib/cf-env';
import { createMockCfEnvHandle, type MockCfEnvHandle } from './helpers/mock-cf-env';

let handle: MockCfEnvHandle;

function ctx(id?: string): any {
  const url = new URL(`http://localhost:4321/api/preview/${id || ''}`);
  return {
    request: new Request(url, { method: 'GET' }),
    params: { id },
    props: {},
    site: undefined,
    generator: '',
    url,
    clientAddress: '127.0.0.1',
    locals: {} as any,
    cookies: {} as any,
    redirect: (() => {}) as any,
    rewrite: (() => {}) as any,
  };
}

async function deploy(file: File): Promise<any> {
  const form = new FormData();
  form.append('file', file);
  const res = await deployPost({
    request: new Request('http://localhost/api/deploy', { method: 'POST', body: form }),
    url: new URL('http://localhost/api/deploy'),
  } as any);
  expect(res.status).toBe(200);
  return res.json();
}

describe('GET /api/preview/[id] (D1/R2 seam)', () => {
  beforeEach(() => {
    handle = createMockCfEnvHandle();
    setTestCfEnv(handle.env);
  });
  afterEach(() => {
    setTestCfEnv(null);
  });

  it('returns 400 if id parameter is missing', async () => {
    const response = await GET(ctx(undefined));
    expect(response.status).toBe(400);
  });

  it('serves a PDF inline with the extension-derived content type', async () => {
    const deployed = await deploy(
      new File(['%PDF-1.4 mock pdf content'], 'document.pdf', { type: 'application/octet-stream' })
    );
    const response = await GET(ctx(deployed.id));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toBe('inline');
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(await response.text()).toBe('%PDF-1.4 mock pdf content');
  });

  it('sets Content-Type text/html and sandbox CSP for html assets', async () => {
    const deployed = await deploy(
      new File(['<!DOCTYPE html><html><body>Preview</body></html>'], 'index.html', { type: 'text/html' })
    );
    const response = await GET(ctx(deployed.id));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toBe('inline');
    expect(response.headers.get('Content-Type')).toContain('text/html');
    const csp = response.headers.get('Content-Security-Policy');
    expect(csp).toContain('sandbox allow-scripts');
    expect(csp).not.toContain('allow-same-origin');
  });

  it('returns 404 for an unknown id', async () => {
    const response = await GET(ctx('missing123'));
    expect(response.status).toBe(404);
  });

  it('returns 410 and purges an expired share', async () => {
    const deployed = await deploy(
      new File(['old'], 'old.pdf', { type: 'application/pdf' })
    );
    const row = handle.rows.get(deployed.id)!;
    row.expires_at = new Date(Date.now() - 1000).toISOString();

    const response = await GET(ctx(deployed.id));
    expect(response.status).toBe(410);
    expect(await response.text()).toContain('Ce partage a expiré.');
    // Lazy purge: row and R2 objects are gone after the expired access.
    expect(handle.rows.has(deployed.id)).toBe(false);
    expect(Array.from(handle.bucket.keys()).some((k) => k.startsWith(`shares/${deployed.id}/`))).toBe(false);
  });

  it('treats an unparsable expiry date as expired (fail closed)', async () => {
    const deployed = await deploy(
      new File(['old'], 'old.pdf', { type: 'application/pdf' })
    );
    handle.rows.get(deployed.id)!.expires_at = 'not-a-date';

    const response = await GET(ctx(deployed.id));
    expect(response.status).toBe(410);
  });

  it('increments views on a successful preview', async () => {
    const deployed = await deploy(
      new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' })
    );
    await GET(ctx(deployed.id));
    await GET(ctx(deployed.id));
    expect(handle.rows.get(deployed.id)!.views).toBe(2);
  });
});
