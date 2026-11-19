import type { APIRoute } from 'astro';
import { generateRandomSlug, sanitizeSlug } from '../../lib/slug';
import { processUploadFile } from '../../lib/archive';

export const prerender = false;

export const POST: APIRoute = async ({ request, url }) => {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'No file provided. Please attach a valid file.',
          code: 'MISSING_FILE',
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    const processed = await processUploadFile(file);
    if (!processed.isValid) {
      return new Response(
        JSON.stringify({
          success: false,
          error: processed.errorMessage,
          code: processed.errorCode,
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    const customSlug = formData.get('slug');
    let slug = typeof customSlug === 'string' && customSlug.trim()
      ? sanitizeSlug(customSlug)
      : generateRandomSlug();

    if (!slug) {
      slug = generateRandomSlug();
    }

    const origin = url.origin || 'http://localhost:4321';
    const deploymentUrl = `${origin}/s/${slug}/`;

    return new Response(
      JSON.stringify({
        success: true,
        slug,
        url: deploymentUrl,
        fileCount: processed.fileCount,
        size: file.size,
        isPdf: !!processed.isPdf,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: err?.message || 'Internal server error while processing deployment',
        code: 'INTERNAL_ERROR',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
};
