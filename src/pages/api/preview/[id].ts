import type { APIRoute } from 'astro';

export const prerender = false;

const BACKEND_URL = 'https://afindrafindrao-api.nikita-andrianaritsalama.workers.dev';

function inferContentType(filename?: string | null, upstreamType?: string | null): string {
  if (filename) {
    const lower = filename.toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html; charset=utf-8';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.txt')) return 'text/plain; charset=utf-8';
    if (lower.endsWith('.zip')) return 'application/zip';
  }
  if (upstreamType && upstreamType !== 'application/octet-stream' && upstreamType !== 'text/plain;charset=UTF-8') {
    return upstreamType;
  }
  return 'application/octet-stream';
}

function extractFilename(contentDisposition?: string | null): string | null {
  if (!contentDisposition) return null;
  const match = contentDisposition.match(/filename=["']?([^"';]+)["']?/i);
  return match ? match[1].trim() : null;
}

export const GET: APIRoute = async ({ params, locals }) => {
  const id = params.id;
  if (!id) {
    return new Response('Asset ID is required', { status: 400 });
  }

  try {
    let backendApi: any;
    try {
      const cf = await import('cloudflare:workers');
      backendApi = cf.env?.BACKEND_API;
    } catch {
      // Not in workerd
    }

    if (!backendApi && (locals as any)?.runtime?.env?.BACKEND_API) {
      backendApi = (locals as any).runtime.env.BACKEND_API;
    }

    let upstreamRes: Response;
    if (backendApi && typeof backendApi.fetch === 'function') {
      upstreamRes = await backendApi.fetch(`${BACKEND_URL}/download/${id}`);
    } else {
      upstreamRes = await fetch(`${BACKEND_URL}/download/${id}`);
    }

    if (!upstreamRes.ok) {
      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
        },
      });
    }

    const upstreamHeaders = upstreamRes.headers;
    const rawDisp = upstreamHeaders.get('Content-Disposition') || '';
    const filename = extractFilename(rawDisp);
    const contentType = inferContentType(filename, upstreamHeaders.get('Content-Type'));

    const responseHeaders = new Headers();
    responseHeaders.set('Content-Disposition', 'inline');
    responseHeaders.set('Content-Type', contentType);
    responseHeaders.set('Cache-Control', 'public, max-age=3600');
    responseHeaders.set('X-Content-Type-Options', 'nosniff');

    return new Response(upstreamRes.body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (err: any) {
    return new Response('Preview stream error: ' + (err?.message || 'Unknown error'), {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
};
