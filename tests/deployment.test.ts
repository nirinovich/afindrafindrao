import { describe, it, expect, vi } from 'vitest';
import {
  parseExpiryDate,
  isDeploymentExpired,
  getFileType,
  extractPasswordHash,
  formatBytes,
  formatRemainingTime,
  fetchDeploymentMetadata,
} from '../src/lib/deployment';

describe('deployment helpers', () => {
  describe('parseExpiryDate', () => {
    it('parses DD/MM/YYYY HH:mm:ss format correctly', () => {
      const date = parseExpiryDate('26/11/2026 21:38:07');
      expect(date).not.toBeNull();
      expect(date?.getFullYear()).toBe(2026);
      expect(date?.getMonth()).toBe(10); // November is 10 (0-indexed)
      expect(date?.getDate()).toBe(26);
      expect(date?.getHours()).toBe(21);
      expect(date?.getMinutes()).toBe(38);
      expect(date?.getSeconds()).toBe(7);
    });

    it('parses ISO date string correctly', () => {
      const date = parseExpiryDate('2026-11-26T21:38:07.000Z');
      expect(date).not.toBeNull();
      expect(date?.getUTCFullYear()).toBe(2026);
    });

    it('returns null on invalid dates', () => {
      expect(parseExpiryDate('')).toBeNull();
      expect(parseExpiryDate('invalid-date')).toBeNull();
      expect(parseExpiryDate(undefined as any)).toBeNull();
    });
  });

  describe('isDeploymentExpired', () => {
    it('marks epoch 1970 as expired', () => {
      expect(isDeploymentExpired('01/01/1970 00:00:00')).toBe(true);
    });

    it('marks past dates as expired', () => {
      expect(isDeploymentExpired('01/01/2020 00:00:00')).toBe(true);
    });

    it('marks future dates as not expired', () => {
      expect(isDeploymentExpired('26/11/2030 12:00:00')).toBe(false);
    });

    it('returns false when no expiry date is specified', () => {
      expect(isDeploymentExpired(undefined)).toBe(false);
    });
  });

  describe('getFileType', () => {
    it('identifies pdf files', () => {
      expect(getFileType('document.pdf')).toBe('pdf');
      expect(getFileType('REPORT.PDF')).toBe('pdf');
    });

    it('identifies html files', () => {
      expect(getFileType('index.html')).toBe('html');
      expect(getFileType('about.htm')).toBe('html');
    });

    it('identifies zip archives', () => {
      expect(getFileType('bundle.zip')).toBe('zip');
    });

    it('identifies images', () => {
      expect(getFileType('photo.png')).toBe('image');
      expect(getFileType('avatar.jpg')).toBe('image');
      expect(getFileType('logo.svg')).toBe('image');
      expect(getFileType('banner.webp')).toBe('image');
    });

    it('identifies other formats', () => {
      expect(getFileType('notes.txt')).toBe('other');
      expect(getFileType('binary.dat')).toBe('other');
    });
  });

  describe('extractPasswordHash', () => {
    it('extracts sha256 hash from protected message', () => {
      const msg = '[Protected:ab35983338097cb053f3f5baf6901c2f669bc2bf8710534841fcb53d5f454d8f]';
      expect(extractPasswordHash(msg)).toBe('ab35983338097cb053f3f5baf6901c2f669bc2bf8710534841fcb53d5f454d8f');
    });

    it('returns null for unprotected message or undefined', () => {
      expect(extractPasswordHash('ocean-oasis-12')).toBeNull();
      expect(extractPasswordHash(undefined)).toBeNull();
      expect(extractPasswordHash('')).toBeNull();
    });
  });

  describe('formatBytes', () => {
    it('formats bytes nicely', () => {
      expect(formatBytes(0)).toBe('0 B');
      expect(formatBytes(1024)).toBe('1 KB');
      expect(formatBytes(16907)).toBe('16.5 KB');
      expect(formatBytes(1048576)).toBe('1 MB');
    });
  });

  describe('formatRemainingTime', () => {
    it('returns Expired for dates in the past', () => {
      expect(formatRemainingTime('01/01/2020 00:00:00')).toBe('Expired');
    });

    it('returns formatted countdown for future dates', () => {
      const future = new Date(Date.now() + 1000 * 60 * 60 * 25 + 60000); // 25 hours + 1 min from now
      const result = formatRemainingTime(future.toISOString());
      expect(result).toMatch(/1d 1h|1d 0h/);
    });

    it('returns Permanent when no expiry is set', () => {
      expect(formatRemainingTime(undefined)).toBe('No expiration');
    });
  });

  describe('fetchDeploymentMetadata', () => {
    it('fetches and locates the matching file by ID', async () => {
      const mockFiles = [
        {
          id: 'qun6qk',
          fichier: 'report.pdf',
          expediteur: 'zenith-prism-74',
          message: 'zenith-prism-74',
          tailleOctets: 16907,
          expireLe: '26/11/2030 21:38:07',
          lien: 'https://backend/download/qun6qk',
        },
      ];

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockFiles,
      });

      const meta = await fetchDeploymentMetadata('qun6qk', { fetch: mockFetch } as any);
      expect(meta).not.toBeNull();
      expect(meta?.id).toBe('qun6qk');
      expect(meta?.filename).toBe('report.pdf');
      expect(meta?.fileType).toBe('pdf');
      expect(meta?.size).toBe(16907);
      expect(meta?.isProtected).toBe(false);
      expect(meta?.isExpired).toBe(false);
    });

    it('returns null if file id is not found in backend list', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      });

      const meta = await fetchDeploymentMetadata('nonexistent', { fetch: mockFetch } as any);
      expect(meta).toBeNull();
    });
  });
});
