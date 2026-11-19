import type { APIRoute } from 'astro';

export const prerender = false;

const BACKEND_URL = 'https://afindrafindrao-api.nikita-andrianaritsalama.workers.dev';

export const GET: APIRoute = async () => {
  try {
    let backendApi: any;
    try {
      const cf = await import('cloudflare:workers');
      backendApi = cf.env?.BACKEND_API;
    } catch {
      // Not in workerd runtime
    }

    let res: Response;
    if (backendApi && typeof backendApi.fetch === 'function') {
      res = await backendApi.fetch(`${BACKEND_URL}/files`);
    } else {
      res = await fetch(`${BACKEND_URL}/files`);
    }

    const data = await res.text();
    return new Response(data, {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
