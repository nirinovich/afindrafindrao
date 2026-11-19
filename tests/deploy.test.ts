import { describe, it, expect } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { POST } from '../src/pages/api/deploy';

function createMockAstroContext(formData: FormData) {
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
  };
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
    expect(data.url).toContain(`/s/${data.slug}/`);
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
});
