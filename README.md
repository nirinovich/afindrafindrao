<p align="center">
  <img src="docs/branding/banner.svg" alt="Afindrafindrao — liens scellés et éphémères" width="100%">
</p>

# Afindrafindrao

![Astro](https://img.shields.io/badge/Astro-SSR%20sur%20edge-FF5D01?logo=astro&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20R2-F38020?logo=cloudflare&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tests](https://img.shields.io/badge/tests-61%20passing-brightgreen)

**Plateforme de partage éphémère de fichiers et de sites statiques, 100 % serverless.**
Déposez un fichier, un PDF ou une archive `.zip` contenant un site ; recevez un lien unique,
éventuellement protégé par mot de passe, qui expire automatiquement. Aucun compte requis pour
déposer ; un compte gratuit permet de retrouver, prolonger et supprimer ses liens.

🌐 Démo publique : **https://afindrafindrao.nikita-andrianaritsalama.workers.dev**

## Fonctionnalités

- Dépôt d'un fichier unique (25 Mo max) ou d'un site `.zip` servi sur `/s/<slug>/`
- Aperçu inline : PDF, images (avec visionneuse zoom/déplacement), HTML, texte — sites uploadés servis en **CSP sandbox** (origine opaque)
- Lien **scellé** par mot de passe : vérification côté serveur, cookie de déverrouillage HMAC
- Expiration automatique : 24 h ou 7 j (gratuit) · 30 j et sans expiration (Pro)
- Comptes : inscription/connexion, tableau de bord avec copie de lien, prolongation +24 h, suppression
- Bundles multi-fichiers : page dédiée avec aperçu texte/image, copie de texte et téléchargement zip complet
- Upload direct depuis l'accueil **et** le tableau de bord (même composant)

## Architecture

```mermaid
flowchart LR
    U[Navigateur] --> W[Astro SSR — Worker Cloudflare]
    W --> DB[(D1 — SQLite<br/>partages, utilisateurs, sessions, rate limits)]
    W --> R2[(R2 — stockage objet<br/>fichiers + sites extraits)]
    W -->|bundles multi-fichiers| EXT[Worker bundle externe]
    W --> KV[(KV — sessions Astro)]
```

- **Calcul** : un Worker Cloudflare exécute l'application Astro en SSR (pages + API), à l'edge, sans serveur.
- **Données** : D1 (SQLite serverless) pour les métadonnées ; R2 pour les fichiers, compatible API S3, egress gratuit.
- **Choix techniques documentés** dans [`docs/veille-technologique.md`](docs/veille-technologique.md) (comparaison Cloudflare / AWS / Azure).

## Stack

| Couche | Technologie |
|---|---|
| Framework | Astro 7 (SSR) + adapter `@astrojs/cloudflare` |
| Langage | TypeScript (strict) |
| Calcul | Cloudflare Workers (isolates V8) |
| Base de données | Cloudflare D1 (SQLite) |
| Stockage | Cloudflare R2 |
| Tests | Vitest (61 tests d'intégration HTTP sur seam D1/R2 mocké) |
| Décompression | fflate (zip) |

## Démarrage rapide

Prérequis : Node.js 22+, un compte Cloudflare (plan gratuit suffit).

```bash
npm install
cp .dev.vars.example .dev.vars   # puis générer un secret : openssl rand -hex 32
# coller la valeur dans .dev.vars : SESSION_SECRET=<valeur>

# Base locale (D1 simulée) puis migrations
npx wrangler d1 migrations apply afindrafindrao-db --local

npm run dev        # http://localhost:4321
```

Alternative avec Docker (bindings simulés, état éphémère) :

```bash
export SESSION_SECRET=$(openssl rand -hex 32)
docker compose up --build
# puis, dans un autre terminal : migrations locales dans le conteneur
docker compose exec app npx wrangler d1 migrations apply afindrafindrao-db --local
```

## Déploiement

```bash
bash scripts/deploy.sh
```

Le script applique les migrations distantes **avant** le code (les endpoints de throttling
lisent la table `rate_limits`), vérifie le secret `SESSION_SECRET`, builde puis déploie.
Rollback : `npx wrangler rollback` (versions immuables).

## Tests et qualité

```bash
npm test            # 61 tests (Vitest) — intégration HTTP complète sur mock D1/R2
npm run typecheck   # tsc --noEmit
npm run build       # astro build
```

## API

Documentation OpenAPI complète : [`docs/api/openapi.yaml`](docs/api/openapi.yaml)
(chargeable dans Swagger UI / Redoc).

| Méthode | Route | Rôle |
|---|---|---|
| `POST` | `/api/deploy` | Déposer un fichier / site `.zip` (multipart) |
| `POST` | `/api/unlock/{id}` | Déverrouiller un partage protégé (cookie HMAC) |
| `GET` | `/api/preview/{id}` | Aperçu inline d'un fichier |
| `GET` | `/download/{id}` | Télécharger le fichier original |
| `GET` | `/s/{slug}/{path}` | Servir un site statique déposé |
| `PATCH` / `DELETE` | `/api/deployments/{id}` | Prolonger (+24 h) / supprimer (session ou jeton de gestion) |
| `POST` | `/api/auth/register` · `/login` · `/logout` | Comptes et session |
| `GET` | `/api/bundle-file?u=…` | Proxy d'aperçu des fichiers de bundles (hôte allowlisté) |
| `GET` | `/bundle/{id}` | Page d'un bundle multi-fichiers |

## Sécurité

- Mots de passe hachés **PBKDF2-SHA256** (100 000 itérations, compteur stocké par enregistrement) ; jetons et tokens de gestion stockés uniquement sous forme de hachés SHA-256, comparaisons à temps constant.
- Secret de déverrouillage **sans valeur de repli** : sans `SESSION_SECRET`, le gate échoue fermé plutôt que d'accepter un secret public.
- Cookies `HttpOnly; Secure; SameSite=Lax` ; contenu uploadé servi avec `sandbox allow-scripts` (sans `allow-same-origin`) pour empêcher tout XSS stocké vers l'origine de l'application.
- Anti-abus : limites zip (1000 entrées, 100 Mo décompressés), rejet des traversals, types de contenu déduits de l'extension (jamais du type client), rate limiting D1 sur login/register/unlock/deploy.
- Expirations 30 j / sans expiration réservées aux comptes **Pro** (`users.plan`), contrôlées côté serveur (`403 PRO_REQUIRED`).

## Limites connues

- Plan gratuit Cloudflare : 100 000 requêtes/jour, 10 ms de CPU/requête, 10 Go R2, 5 Go D1 — suffisant pour la démo, à surveiller en charge réelle.
- Les bundles multi-fichiers passent par un worker externe distinct ; le cœur de l'app (partages uniques) est entièrement natif Cloudflare.
- Pas de purge cron : les partages expirés sont purgés paresseusement au premier accès (réponse 410).

## Structure du dépôt

```
src/
  components/   DeployUploader (composant d'upload partagé accueil/dashboard), HeroAscii
  layouts/      BaseLayout
  lib/          security, auth, shares, archive, slug, rate-limit, cf-env, storage
  pages/
    api/        deploy, unlock, preview, deployments, auth, bundle-file
    bundle/  s/  d/  download/     pages de consultation des partages
    index.astro  dashboard.astro  connexion.astro  inscription.astro
migrations/     schéma D1 (0001 partages → 0004 plan utilisateur)
tests/          61 tests Vitest + mock D1/R2 (helpers/mock-cf-env.ts)
docs/           veille, API OpenAPI, article, script démo, branding
scripts/        deploy.sh
docker-compose.yml / Dockerfile   démo locale conteneurisée
```

## Démos et documents du projet

- 📄 [Fiche de veille technologique](docs/veille-technologique.md) — état de l'art serverless, comparaison Cloudflare/AWS/Azure
- 📖 [Article tutoriel](docs/article-blog.md) — déployer une app serverless complète pour 0 €
- 🎬 [Script de la vidéo de démonstration](docs/demo-video.md) (3–5 min)
- 🎨 [Charte graphique](docs/branding/charte-graphique.md) · [planche de marque](docs/branding/brand-board.html) · [bannière](docs/branding/banner.svg)

## Équipe

| Membre | Rôle |
|---|---|
| [Nom Prénom] | Développement backend / infrastructure |
| [Nom Prénom] | Frontend / UX |
| [Nom Prénom] | Tests, documentation, veille |

*(à compléter)*

## Licence

Projet réalisé dans un cadre académique — tous droits réservés à l'équipe. Réutilisation sur demande.
