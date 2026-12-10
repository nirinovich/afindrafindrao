#!/usr/bin/env bash
# Déploiement production sur Cloudflare Workers.
# Ordre important : migrations AVANT le code (les endpoints de
# throttling lisent la table rate_limits), secret AVANT le premier appel.
set -euo pipefail

echo "==> Vérification de l'authentification Wrangler"
npx wrangler whoami

echo "==> Migrations D1 (distantes)"
npx wrangler d1 migrations apply afindrafindrao-db --remote

echo "==> Secret de session (interactif : colle la valeur générée)"
if ! npx wrangler secret list | grep -q SESSION_SECRET; then
  npx wrangler secret put SESSION_SECRET
fi

echo "==> Build Astro"
npm run build

echo "==> Déploiement du Worker"
npx wrangler deploy

echo "Déployé : https://afindrafindrao.nikita-andrianaritsalama.workers.dev"
