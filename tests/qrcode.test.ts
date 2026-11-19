import { describe, it, expect } from 'vitest';
import { generateQrSvg } from '../src/lib/qrcode';

describe('generateQrSvg (Vector QR Seam)', () => {
  it('generates a valid SVG element for a given deployment URL', () => {
    const url = 'https://afindrafindrao.workers.dev/s/amber-falcon-42/';
    const svg = generateQrSvg(url);

    expect(typeof svg).toBe('string');
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox=');
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('</svg>');
    expect(svg).toContain('<path');
  });

  it('respects custom size and colors if provided', () => {
    const url = 'https://example.com/s/test/';
    const svg = generateQrSvg(url, { size: 180, darkColor: '#18181b', lightColor: '#ffffff' });

    expect(svg).toContain('width="180"');
    expect(svg).toContain('height="180"');
    expect(svg).toContain('stroke="#18181b"');
    expect(svg).toContain('fill="#ffffff"');
  });

  it('produces valid SVG for empty or short strings without crashing', () => {
    const svg = generateQrSvg('https://a.co/');
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
  });
});
