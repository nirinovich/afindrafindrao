import { describe, it, expect } from 'vitest';
import { POST } from '../src/pages/api/deploy';

describe('POST /api/deploy (HTTP Seam)', () => {
  it('accepts a single .html file and returns deployment details', async () => {
    const formData = new FormData();
    const htmlContent = '<!DOCTYPE html><html><body><h1>Hello World</h1></body></html>';
    const file = new File([htmlContent], 'index.html', { type: 'text/html' });
    formData.append('file', file);

    const request = new Request('http://localhost:4321/api/deploy', {
      method: 'POST',
      body: formData,
    });

    const response = await POST({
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
    });

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(typeof data.slug).toBe('string');
    expect(data.slug.length).toBeGreaterThan(0);
    expect(data.url).toContain(`/s/${data.slug}/`);
    expect(data.fileCount).toBe(1);
    expect(data.size).toBe(htmlContent.length);
  });

  it('rejects requests with missing file with 400', async () => {
    const formData = new FormData();
    const request = new Request('http://localhost:4321/api/deploy', {
      method: 'POST',
      body: formData,
    });

    const response = await POST({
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
    });

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.success).toBe(false);
    expect(data.error).toBeDefined();
  });
});
