import { describe, it, expect } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { processUploadFile, MAX_ZIP_ENTRIES } from '../src/lib/archive';

describe('processUploadFile (Archive Normalization Seam)', () => {
  it('processes a single HTML file directly', async () => {
    const content = '<!DOCTYPE html><html><body>Test</body></html>';
    const file = new File([content], 'index.html', { type: 'text/html' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(true);
    expect(result.fileCount).toBe(1);
    expect(result.hasIndexHtml).toBe(true);
    expect(result.files).toHaveProperty('index.html');
  });

  it('processes a single PDF file directly', async () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF
    const file = new File([pdfBytes], 'document.pdf', { type: 'application/pdf' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(true);
    expect(result.fileCount).toBe(1);
    expect(result.isPdf).toBe(true);
    expect(result.files).toHaveProperty('document.pdf');
  });

  it('unzips a valid archive and recognizes root index.html', async () => {
    const zipped = zipSync({
      'index.html': strToU8('<h1>Home</h1>'),
      'style.css': strToU8('body { color: red; }'),
    });
    const file = new File([zipped], 'site.zip', { type: 'application/zip' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(true);
    expect(result.fileCount).toBe(2);
    expect(result.hasIndexHtml).toBe(true);
    expect(result.files).toHaveProperty('index.html');
    expect(result.files).toHaveProperty('style.css');
  });

  it('strips redundant top-level wrapper folder from zip archives (ADR 0002)', async () => {
    const zipped = zipSync({
      'my-project/index.html': strToU8('<h1>Project</h1>'),
      'my-project/about.html': strToU8('<h1>About</h1>'),
      'my-project/css/style.css': strToU8('body { font-size: 16px; }'),
    });
    const file = new File([zipped], 'wrapped.zip', { type: 'application/zip' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(true);
    expect(result.hasIndexHtml).toBe(true);
    expect(result.files).toHaveProperty('index.html');
    expect(result.files).toHaveProperty('about.html');
    expect(result.files).toHaveProperty('css/style.css');
    expect(result.files).not.toHaveProperty('my-project/index.html');
  });

  it('rejects zip archives missing index.html', async () => {
    const zipped = zipSync({
      'readme.md': strToU8('# Readme'),
      'style.css': strToU8('body {}'),
    });
    const file = new File([zipped], 'no-index.zip', { type: 'application/zip' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(false);
    expect(result.errorCode).toBe('MISSING_INDEX_HTML');
  });

  it('rejects files larger than 25MB ceiling', async () => {
    const oversizedFile = {
      name: 'large.zip',
      size: 26 * 1024 * 1024,
      type: 'application/zip',
      arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as File;

    const result = await processUploadFile(oversizedFile);
    expect(result.isValid).toBe(false);
    expect(result.errorCode).toBe('FILE_TOO_LARGE');
  });

  it('accepts general files (downloadables) regardless of client MIME type', async () => {
    // Policy: no allowlist — unknown types are stored and served as
    // downloads with an extension-derived (or octet-stream) content type.
    const file = new File(['binary'], 'app.exe', { type: 'application/x-msdownload' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(true);
    expect(result.fileCount).toBe(1);
  });

  it('rejects zip entries with path traversal', async () => {
    const zipped = zipSync({
      'index.html': strToU8('<h1>Home</h1>'),
      '../evil.txt': strToU8('evil'),
    });
    const file = new File([zipped], 'evil.zip', { type: 'application/zip' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(false);
    expect(result.errorCode).toBe('INVALID_PATH');
  });

  it('rejects zip entries with backslash traversal', async () => {
    const zipped = zipSync({
      'index.html': strToU8('<h1>Home</h1>'),
      '..\\evil.txt': strToU8('evil'),
    });
    const file = new File([zipped], 'evil.zip', { type: 'application/zip' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(false);
    expect(result.errorCode).toBe('INVALID_PATH');
  });

  it('canonicalizes an uppercase INDEX.HTML entry to index.html', async () => {
    const zipped = zipSync({
      'INDEX.HTML': strToU8('<h1>Upper</h1>'),
    });
    const file = new File([zipped], 'upper.zip', { type: 'application/zip' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(true);
    expect(result.hasIndexHtml).toBe(true);
    expect(result.files).toHaveProperty('index.html');
  });

  it('rejects archives with too many entries (zip-bomb guard)', async () => {
    const entries: Record<string, Uint8Array> = { 'index.html': strToU8('<h1>Home</h1>') };
    for (let i = 0; i < MAX_ZIP_ENTRIES + 5; i++) {
      entries[`f${i}.txt`] = strToU8('x');
    }
    const zipped = zipSync(entries);
    const file = new File([zipped], 'many.zip', { type: 'application/zip' });

    const result = await processUploadFile(file);
    expect(result.isValid).toBe(false);
    expect(result.errorCode).toBe('TOO_MANY_FILES');
  });
});
