import type { APIRoute } from 'astro';
import {
  BACKEND_URL,
  resolveBackendApi,
  inferContentType,
  fetchDeploymentMetadata,
} from '../../../lib/deployment';

export const prerender = false;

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
    const backendApi = await resolveBackendApi((locals as any)?.runtime?.env?.BACKEND_API);

    let upstreamRes: Response;
    if (backendApi && typeof backendApi.fetch === 'function') {
      upstreamRes = await backendApi.fetch(`${BACKEND_URL}/download/${id}`);
    } else {
      upstreamRes = await fetch(`${BACKEND_URL}/download/${id}`);
    }

    if (!upstreamRes.ok) {
      // Check if this asset has expired according to metadata
      if (upstreamRes.status === 404 || upstreamRes.status === 410) {
        try {
          const meta = await fetchDeploymentMetadata(id, backendApi);
          if (meta?.isExpired) {
            return new Response('Asset has expired', {
              status: 410,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            });
          }
        } catch {
          // fallback to upstream status
        }
      }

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
    const contentType = filename
      ? inferContentType(filename)
      : upstreamHeaders.get('Content-Type') || 'application/octet-stream';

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
