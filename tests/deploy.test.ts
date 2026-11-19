import { describe, it, expect } from 'vitest';
import type { APIContext } from 'astro';
import { zipSync, strToU8 } from 'fflate';
import { POST } from '../src/pages/api/deploy';
import { sanitizeSlug, generateRandomSlug } from '../src/lib/slug';

function createMockAstroContext(formData: FormData): APIContext {
  const request = new Request('http://localhost:4321/api/deploy', {
    method: 'POST',
    body: formData,
  });

  return {
    request,
    params: {},
    props: {},
    site: undefined,
    generator: '',
    url: new URL('http://localhost:4321/api/deploy'),
    clientAddress: '127.0.0.1',
    locals: {} as any,
    cookies: {} as any,
    redirect: (() => {}) as any,
    rewrite: (() => {}) as any,
  } as unknown as APIContext;
}

describe('POST /api/deploy (HTTP Seam)', () => {
  it('accepts a single .html file and returns deployment details', async () => {
    const formData = new FormData();
    const htmlContent = '<!DOCTYPE html><html><body><h1>Hello World</h1></body></html>';
    const file = new File([htmlContent], 'index.html', { type: 'text/html' });
    formData.append('file', file);

    const response = await POST(createMockAstroContext(formData));

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.fileCount).toBe(1);
    expect(data.size).toBe(htmlContent.length);
    expect(data.url).toMatch(/(\/s\/|\/download\/|\/d\/)/);
  });

  it('accepts custom slug and respects formatting', async () => {
    const formData = new FormData();
    const file = new File(['<h1>Test</h1>'], 'index.html', { type: 'text/html' });
    formData.append('file', file);
    formData.append('slug', 'my-Custom-Portfolio-2026');

    const response = await POST(createMockAstroContext(formData));

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.slug).toBe('my-custom-portfolio-2026');
    expect(data.url).toMatch(/(\/s\/my-custom-portfolio-2026\/|\/download\/|\/d\/)/);
  });

  it('calculates expiration timestamp according to expiresIn preset', async () => {
    const formData = new FormData();
    const file = new File(['<h1>Test</h1>'], 'index.html', { type: 'text/html' });
    formData.append('file', file);
    formData.append('expiresIn', '24h');

    const before = Date.now();
    const response = await POST(createMockAstroContext(formData));
    const after = Date.now();

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.expiresAt).toBeDefined();

    const expiryTime = new Date(data.expiresAt).getTime();
    const expectedApprox = before + 24 * 60 * 60 * 1000;
    expect(Math.abs(expiryTime - expectedApprox)).toBeLessThan(5000);
  });

  it('returns expiresAt as null when expiresIn is never', async () => {
    const formData = new FormData();
    const file = new File(['<h1>Test</h1>'], 'index.html', { type: 'text/html' });
    formData.append('file', file);
    formData.append('expiresIn', 'never');

    const response = await POST(createMockAstroContext(formData));

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.expiresAt).toBeNull();
  });

  it('sets isProtected flag and password verification metadata when password is provided', async () => {
    const formData = new FormData();
    const file = new File(['<h1>Secret</h1>'], 'index.html', { type: 'text/html' });
    formData.append('file', file);
    formData.append('password', 'super-secret-123');

    const response = await POST(createMockAstroContext(formData));

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.isProtected).toBe(true);
  });

  it('sets isProtected to false when password is empty', async () => {
    const formData = new FormData();
    const file = new File(['<h1>Public</h1>'], 'index.html', { type: 'text/html' });
    formData.append('file', file);

    const response = await POST(createMockAstroContext(formData));

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.isProtected).toBe(false);
  });

  it('accepts a .zip archive, strips top-level wrapper, and counts assets', async () => {
    const zipped = zipSync({
      'site-bundle/index.html': strToU8('<h1>Bundled</h1>'),
      'site-bundle/assets/app.js': strToU8('console.log("hi");'),
    });
    const file = new File([zipped], 'site.zip', { type: 'application/zip' });

    const formData = new FormData();
    formData.append('file', file);

    const response = await POST(createMockAstroContext(formData));

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.fileCount).toBe(2);
  });

  it('accepts a single .pdf file', async () => {
    const pdfData = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    const file = new File([pdfData], 'slides.pdf', { type: 'application/pdf' });

    const formData = new FormData();
    formData.append('file', file);

    const response = await POST(createMockAstroContext(formData));

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.isPdf).toBe(true);
  });

  it('returns 400 when zip archive is missing index.html', async () => {
    const zipped = zipSync({
      'app.js': strToU8('console.log(1)'),
    });
    const file = new File([zipped], 'invalid.zip', { type: 'application/zip' });

    const formData = new FormData();
    formData.append('file', file);

    const response = await POST(createMockAstroContext(formData));

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.success).toBe(false);
    expect(data.code).toBe('MISSING_INDEX_HTML');
  });

  it('rejects unsupported files with 400', async () => {
    const file = new File(['test'], 'program.exe', { type: 'application/octet-stream' });
    const formData = new FormData();
    formData.append('file', file);

    const response = await POST(createMockAstroContext(formData));

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.success).toBe(false);
    expect(data.code).toBe('UNSUPPORTED_FORMAT');
  });

  describe('slug utilities', () => {
    it('generates random slugs in adjective-noun-number format', () => {
      const slug = generateRandomSlug();
      expect(slug).toMatch(/^[a-z]+-[a-z]+-\d{2}$/);
    });

    it('sanitizes input slugs trimming hyphens when trimHyphens is true', () => {
      expect(sanitizeSlug('  My-Cool-Site!  ')).toBe('my-cool-site');
      expect(sanitizeSlug('-leading-trailing-')).toBe('leading-trailing');
      expect(sanitizeSlug('special--chars@@@here')).toBe('special-chars-here');
    });

    it('preserves trailing hyphens when trimHyphens is false for live typing', () => {
      expect(sanitizeSlug('my-', false)).toBe('my-');
      expect(sanitizeSlug('my-cool-', false)).toBe('my-cool-');
    });
  });
});
