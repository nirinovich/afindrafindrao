import { describe, it, expect, vi, afterEach } from 'vitest';
import { GET } from '../src/pages/api/bundle-file';

const UPSTREAM =
  'https://afindrafindrao-api.nikita-andrianaritsalama.workers.dev/bundle/abc/doc.pdf';

function ctx(range?: string): any {
  const url = new URL(`http://localhost:4321/api/bundle-file?u=${encodeURIComponent(UPSTREAM)}`);
  return {
    url,
    request: new Request(url, { headers: range ? { Range: range } : undefined }),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/bundle-file', () => {
  it('re-serves a PDF inline with the extension-derived type', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('%PDF-1.4', { status: 200 }))
    );
    const res = await GET(ctx());
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/pdf');
    expect(res.headers.get('Content-Disposition')).toContain('inline');
    expect(res.headers.get('Content-Disposition')).toContain('doc.pdf');
    expect(await res.text()).toBe('%PDF-1.4');
  });

  it('forwards Range upstream and propagates 206/Content-Range', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response('456789', {
        status: 206,
        headers: { 'Content-Range': 'bytes 4-9/16', 'Content-Length': '6' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const res = await GET(ctx('bytes=4-9'));
    expect(fetchMock).toHaveBeenCalledWith(UPSTREAM, { headers: { Range: 'bytes=4-9' } });
    expect(res.status).toBe(206);
    expect(res.headers.get('Content-Range')).toBe('bytes 4-9/16');
    expect(res.headers.get('Content-Length')).toBe('6');
    expect(await res.text()).toBe('456789');
  });

  it('rejects non-allowlisted URLs', async () => {
    const url = new URL('http://localhost:4321/api/bundle-file?u=https://evil.example/x.pdf');
    const res = await GET({ url, request: new Request(url) } as any);
    expect(res.status).toBe(400);
  });
});
