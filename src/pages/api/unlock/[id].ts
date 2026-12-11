import type { APIRoute } from 'astro';
import { getCfEnv, type BundleRecord } from '../../../lib/cf-env';
import {
  createUnlockCookieValue,
  getUnlockCookieName,
  MAX_PASSWORD_LENGTH,
  verifyPassword,
} from '../../../lib/security';
import {
  getShareByIdOrSlug,
  isShareExpired,
  purgeBundleAssets,
  purgeIfExpired,
} from '../../../lib/shares';
import { checkRateLimit, clientIp, rateLimitedResponse, RATE_LIMITS } from '../../../lib/rate-limit';

export const prerender = false;

export const POST: APIRoute = async ({ params, request }) => {
  const id = params.id;
  if (!id) {
    return new Response(JSON.stringify({ success: false, error: 'Identifiant manquant.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const env = await getCfEnv();
    const share = await getShareByIdOrSlug(env.DB, id);

    let targetId: string;
    let targetHash: string | null;
    if (share) {
      if (await purgeIfExpired(env, share)) {
        return new Response(JSON.stringify({ success: false, error: 'Ce partage a expiré.' }), {
          status: 410,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      targetId = share.id;
      targetHash = share.password_hash;
    } else {
      // Repli : bundle multi-fichiers protégé par mot de passe.
      const bundle = await env.DB.prepare('SELECT * FROM bundles WHERE id = ? LIMIT 1')
        .bind(id)
        .first<BundleRecord>();
      if (!bundle) {
        return new Response(JSON.stringify({ success: false, error: 'Partage introuvable.' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (isShareExpired(bundle)) {
        await purgeBundleAssets(env, bundle.id).catch(() => {});
        return new Response(JSON.stringify({ success: false, error: 'Ce bundle a expiré.' }), {
          status: 410,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      targetId = bundle.id;
      targetHash = bundle.password_hash;
    }

    if (!targetHash) {
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const rate = await checkRateLimit(
      env.DB,
      `unlock:${clientIp(request)}:${targetId}`,
      RATE_LIMITS.unlock.limit,
      RATE_LIMITS.unlock.windowMs
    );
    if (!rate.allowed) return rateLimitedResponse(rate.retryAfterSeconds);

    let password = '';
    const contentType = request.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = (await request.json()) as { password?: string };
      password = typeof body.password === 'string' ? body.password : '';
    } else {
      const form = await request.formData();
      const raw = form.get('password');
      password = typeof raw === 'string' ? raw : '';
    }
    // Passwords are trimmed when set at deploy time; trim here too so a
    // password entered with surrounding whitespace can be re-entered.
    password = password.trim();

    const ok =
      password.length <= MAX_PASSWORD_LENGTH &&
      (await verifyPassword(password, targetHash));
    if (!ok) {
      return new Response(
        JSON.stringify({ success: false, error: 'Mot de passe incorrect.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const cookieVal = await createUnlockCookieValue(targetId, env.SESSION_SECRET);
    const cookieName = getUnlockCookieName(targetId);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': `${cookieName}=${cookieVal}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`,
      },
    });
  } catch (err) {
    console.error('Unlock error:', err);
    return new Response(JSON.stringify({ success: false, error: 'Erreur serveur.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
