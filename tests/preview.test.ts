import { describe, it, expect, vi } from 'vitest';
import type { APIContext } from 'astro';
import { GET } from '../src/pages/api/preview/[id]';

function createMockAstroContext(id?: string, localsEnv?: any): APIContext {
  const url = new URL(`http://localhost:4321/api/preview/${id || ''}`);
  const request = new Request(url, { method: 'GET' });

  return {
    request,
    params: { id },
    props: {},
    site: undefined,
    generator: '',
    url,
    clientAddress: '127.0.0.1',
    locals: {
      backendApi: localsEnv?.BACKEND_API,
    } as any,
    cookies: {} as any,
    redirect: (() => {}) as any,
    rewrite: (() => {}) as any,
  } as unknown as APIContext;
}

describe('GET /api/preview/[id] (Preview Stream Proxy Seam)', () => {
  it('returns 400 if id parameter is missing', async () => {
    const context = createMockAstroContext(undefined);
    const response = await GET(context);
    expect(response.status).toBe(400);
  });

  it('proxies upstream asset with Content-Disposition inline', async () => {
    const mockPdfContent = '%PDF-1.4 mock pdf content';
    const mockBackendApi = {
      fetch: vi.fn().mockResolvedValue(
        new Response(mockPdfContent, {
          status: 200,
          headers: {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': 'attachment; filename="document.pdf"',
          },
        })
      ),
    };

    const context = createMockAstroContext('test123pdf', { BACKEND_API: mockBackendApi });
    const response = await GET(context);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toBe('inline');
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    const text = await response.text();
    expect(text).toBe(mockPdfContent);
  });

  it('sets Content-Type text/html for html assets', async () => {
    const mockHtmlContent = '<!DOCTYPE html><html><body>Preview</body></html>';
    const mockBackendApi = {
      fetch: vi.fn().mockResolvedValue(
        new Response(mockHtmlContent, {
          status: 200,
          headers: {
            'Content-Disposition': 'attachment; filename="index.html"',
          },
        })
      ),
    };

    const context = createMockAstroContext('test123html', { BACKEND_API: mockBackendApi });
    const response = await GET(context);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toBe('inline');
    expect(response.headers.get('Content-Type')).toContain('text/html');
  });

  it('forwards 404 or 410 when asset is not found or expired', async () => {
    const mockBackendApi = {
      fetch: vi.fn().mockResolvedValue(
        new Response('Lien invalide ou fichier expire.', {
          status: 404,
        })
      ),
    };

    const context = createMockAstroContext('missing123', { BACKEND_API: mockBackendApi });
    const response = await GET(context);

    expect(response.status).toBe(404);
  });

  it('does not access Astro.locals.runtime.env when runtime throws Astro v6 removal error', async () => {
    const mockPdfContent = '%PDF-1.4 mock pdf content';
    const mockBackendApi = {
      fetch: vi.fn().mockResolvedValue(
        new Response(mockPdfContent, {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': 'attachment; filename="doc.pdf"',
          },
        })
      ),
    };

    const throwingContext = {
      request: new Request('http://localhost:4321/api/preview/test-cf'),
      params: { id: 'test-cf' },
      locals: {
        backendApi: mockBackendApi,
        get runtime() {
          return {
            get env() {
              throw new Error("Astro.locals.runtime.env has been removed in Astro v6. Use 'import { env } from \"cloudflare:workers\"' instead.");
            },
          };
        },
      },
    } as unknown as APIContext;

    const response = await GET(throwingContext);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(mockPdfContent);
  });
});
