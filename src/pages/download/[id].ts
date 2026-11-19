import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = async ({ params, redirect }) => {
  const id = params.id;
  if (!id) {
    return new Response('Not Found', { status: 404 });
  }
  return redirect(`https://afindrafindrao-api.nikita-andrianaritsalama.workers.dev/download/${id}`, 302);
};
