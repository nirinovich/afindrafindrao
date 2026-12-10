import { handle } from '@astrojs/cloudflare/handler';
import type { CfEnv } from './lib/cf-env';
import { purgeExpiredShares } from './lib/shares';

/**
 * Point d'entrée Worker personnalisé (voir wrangler.jsonc : "main").
 * Astro prend en charge les requêtes via `handle` ; le déclencheur
 * horaire (cron "0 * * * *") purge les partages expirés, en D1 et en R2.
 */
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    return handle(request, env as never, ctx as never);
  },

  async scheduled(_event: unknown, env: unknown, _ctx: unknown) {
    const purged = await purgeExpiredShares(env as CfEnv);
    console.log(`[cron] purge horaire : ${purged} partage(s) expiré(s) supprimé(s)`);
  },
};
