import { describe, it, expect, vi } from 'vitest';
import {
  fetchDeploymentMetadata,
  getAssetType,
  extractPasswordHash,
  isDeploymentExpired,
} from '../src/lib/deployment';
import { GET as getPreviewStream } from '../src/pages/api/preview/[id]';
import type { APIContext } from 'astro';

function createMockAstroContext(id: string): APIContext {
  const request = new Request(`http://localhost:4321/api/preview/${id}`, {
    method: 'GET',
  });

  return {
    request,
    params: { id },
    props: {},
    site: undefined,
    generator: '',
    url: new URL(`http://localhost:4321/api/preview/${id}`),
    clientAddress: '127.0.0.1',
    locals: {} as any,
    cookies: {} as any,
    redirect: (() => {}) as any,
    rewrite: (() => {}) as any,
  } as unknown as APIContext;
}

describe('Preview Page Seam (GET /d/:id metadata & gating)', () => {
  it('correctly categorizes PDF, HTML, and ZIP assets for tailored layout rendering', () => {
    expect(getAssetType('slides.pdf')).toBe('pdf');
    expect(getAssetType('index.html')).toBe('html');
    expect(getAssetType('bundle.zip')).toBe('zip');
  });

  it('detects gate-first protection and extracts hash for client-side unlocking', () => {
    const rawProtectedMessage = '[Protected:ab35983338097cb053f3f5baf6901c2f669bc2bf8710534841fcb53d5f454d8f]';
    const hash = extractPasswordHash(rawProtectedMessage);
    expect(hash).toBe('ab35983338097cb053f3f5baf6901c2f669bc2bf8710534841fcb53d5f454d8f');
  });

  it('flags expired deployments to display the tactile Expired State', () => {
    expect(isDeploymentExpired('01/01/1970 00:00:00')).toBe(true);
    expect(isDeploymentExpired('19/11/2020 12:00:00')).toBe(true);
    expect(isDeploymentExpired('26/11/2030 12:00:00')).toBe(false);
  });

  it('hydrates metadata for PDF preview with correct download and stream URLs', async () => {
    const mockFiles = [
      {
        id: 'pdf-123',
        fichier: 'document.pdf',
        expediteur: 'user-alpha',
        message: 'user-alpha',
        tailleOctets: 45000,
        expireLe: '26/11/2030 12:00:00',
        lien: 'https://backend/download/pdf-123',
      },
    ];

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockFiles,
    });

    const meta = await fetchDeploymentMetadata('pdf-123', { fetch: mockFetch } as any);
    expect(meta).not.toBeNull();
    expect(meta?.filename).toBe('document.pdf');
    expect(meta?.assetType).toBe('pdf');
    expect(meta?.isProtected).toBe(false);
    expect(meta?.isExpired).toBe(false);
    expect(meta?.previewUrl).toBe('/api/preview/pdf-123');
    expect(meta?.downloadUrl).toBe('https://backend/download/pdf-123');
  });

  it('returns HTTP 410 on preview stream proxy when the asset has expired', async () => {
    const mockFiles = [
      {
        id: 'expired-123',
        fichier: 'old.pdf',
        expediteur: 'user-beta',
        message: 'user-beta',
        tailleOctets: 12000,
        expireLe: '01/01/1970 00:00:00', // expired
        lien: 'https://backend/download/expired-123',
      },
    ];

    // Mock global fetch to simulate 404 from upstream download endpoint, but metadata showing expired
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/files')) {
        return Promise.resolve({
          ok: true,
          json: async () => mockFiles,
        });
      }
      if (url.includes('/download/expired-123')) {
        return Promise.resolve({
          ok: false,
          status: 404,
          body: 'Not Found',
        });
      }
      return originalFetch(url);
    });

    try {
      const response = await getPreviewStream(createMockAstroContext('expired-123'));
      expect(response.status).toBe(410);
      const text = await response.text();
      expect(text).toContain('Asset has expired');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
