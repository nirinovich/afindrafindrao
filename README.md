<p align="center">
  <img src="docs/branding/banner.svg" alt="Afindrafindrao : liens scellés et éphémères" width="100%">
</p>

# Afindrafindrao

![Astro](https://img.shields.io/badge/Astro-SSR%20sur%20edge-FF5D01?logo=astro&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20R2-F38020?logo=cloudflare&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tests](https://img.shields.io/badge/tests-70%20passing-brightgreen)

**Partager un fichier avec un lien qui expire, sans serveur à administrer et sans payer d'hébergement.**
On dépose un fichier (ou un site dans une archive `.zip`), on reçoit un lien, on peut le protéger par
mot de passe, et il cesse de fonctionner à la date choisie. Pas de compte nécessaire pour déposer.
Avec un compte gratuit, on retrouve ses liens dans un tableau de bord et on peut les prolonger ou les supprimer.

Démo publique : https://afindrafindrao.nikita-andrianaritsalama.workers.dev
Code source (dépôt public) : https://github.com/nirinovich/afindrafindrao

## Fonctionnalités

- Dépôt d'un fichier unique (25 Mo maximum) ou d'un site `.zip` servi sur `/s/<slug>/`
- Aperçu dans le navigateur : PDF, images (visionneuse avec zoom et déplacement), HTML, texte. La personne qui reçoit le lien voit le fichier directement, sans le télécharger au préalable ni installer de logiciel. Le contenu déposé est servi en sandbox CSP, sans accès à l'origine du site
- Lien protégé par mot de passe, vérifié côté serveur, avec cookie de déverrouillage signé
- Expiration automatique : 24 h et 7 j en gratuit, 30 j et sans expiration en Pro
- Comptes : inscription, connexion, tableau de bord (copier le lien, prolonger de 24 h, supprimer)
- Bundles multi-fichiers : page dédiée avec aperçu du texte et des images, copie de texte, téléchargement en un seul zip
- Le même composant de dépôt sur la page d'accueil et dans le tableau de bord

## Architecture

```mermaid
flowchart LR
    U[Navigateur] --> W[Astro SSR sur Worker Cloudflare]
    W --> DB[(D1 SQLite : partages, bundles, transferts CLI, sessions)]
    W --> R2[(R2, stockage objet : fichiers, sites et bundles)]
    W --> KV[(KV : sessions Astro)]
```

Un seul Worker fait tourner les pages et l'API. D1 garde les métadonnées, R2 garde les fichiers.
Le choix de Cloudflare plutôt qu'AWS ou Azure est expliqué dans la fiche de veille technologique qui accompagne ce dossier.

## Stack technique

| Couche | Technologie |
|---|---|
| Framework | Astro 7 en SSR, adapter `@astrojs/cloudflare` |
| Langage | TypeScript, mode strict |
| Calcul | Cloudflare Workers |
| Base de données | Cloudflare D1 (SQLite) |
| Stockage | Cloudflare R2 |
| Décompression des zip | fflate |
| Tests | Vitest, 70 tests d'intégration sur un mock D1 et R2 |

## Démarrage rapide

Il faut Node.js 22+, un compte Cloudflare (le plan gratuit suffit) et quelques minutes.

```bash
npm install
cp .dev.vars.example .dev.vars
```

Puis générer un secret et le coller dans `.dev.vars` à la place du texte d'exemple :

```bash
openssl rand -hex 32
# .dev.vars : SESSION_SECRET=<valeur générée>
```

Ensuite, créer la base locale et lancer le site :

```bash
npx wrangler d1 migrations apply afindrafindrao-db --local
npm run dev        # http://localhost:4321
```

Alternative avec Docker, pour une démo rapide avec D1 et R2 simulés :

```bash
export SESSION_SECRET=$(openssl rand -hex 32)
docker compose up --build
docker compose exec app npx wrangler d1 migrations apply afindrafindrao-db --local
```

Précision sur les deux voies : le script de déploiement ci-dessous est celui qu'on utilise en production, à chaque mise en ligne. Le compose Docker sert à essayer le site en local, avec des bases simulées ; il est fourni tel quel et n'a pas été exécuté sur la machine où ce dépôt a été préparé, faute de Docker installé là-bas. Pour la production, la voie du script est celle qui est prouvée.

## Déploiement

```bash
bash scripts/deploy.sh
```

Le script suit l'ordre qui compte : migrations distantes d'abord (la table `rate_limits` doit exister
avant que le code de limitation ne tourne), vérification du secret `SESSION_SECRET`, build, puis déploiement.
Chaque déploiement est une version immuable, donc `npx wrangler rollback` revient à la précédente en quelques secondes.

## Tests

```bash
npm test            # 70 tests Vitest, intégration HTTP complète sur mock D1/R2
npm run typecheck   # vérification TypeScript
npm run build       # build Astro
```

Les tests passent par les vrais handlers HTTP (dépôt, déverrouillage, aperçu, authentification,
suppression) avec une base et un stockage en mémoire qui respectent les contraintes uniques et la
pagination des listings. C'est là que la chasse aux collisions de slug et aux objets orphelins se fait.

## API

La spécification complète suit en annexe de ce dossier, au format OpenAPI 3.1.
Elle se charge directement dans Swagger UI ou Redoc.

| Méthode | Route | Rôle |
|---|---|---|
| `POST` | `/api/deploy` | Déposer un fichier ou un site `.zip` |
| `POST` | `/api/unlock/{id}` | Déverrouiller un partage protégé |
| `GET` | `/api/preview/{id}` | Aperçu en ligne d'un fichier |
| `GET` | `/download/{id}` | Télécharger le fichier d'origine |
| `GET` | `/s/{slug}/{path}` | Servir un site statique déposé |
| `PATCH` | `/api/deployments/{id}` | Prolonger un partage de 24 h |
| `DELETE` | `/api/deployments/{id}` | Supprimer un partage et ses fichiers |
| `POST` | `/api/auth/register` | Créer un compte |
| `POST` | `/api/auth/login` | Se connecter |
| `POST` | `/api/auth/logout` | Se déconnecter |
| `POST`/`PUT` | `/cli` | Envoyer des données brutes depuis un terminal, répond un lien en texte |
| `POST` | `/api/bundle` | Créer un bundle multi-fichiers (mot de passe optionnel) |
| `GET` | `/bundle/{id}/{file}` | Servir un fichier de bundle (`?download=1` force le téléchargement, Range supporté) |
| `POST` | `/upload` | Ancien endpoint d'envoi simple, conservé pour compatibilité |
| `GET` | `/bundle/{id}` | Page d'un bundle multi-fichiers |

## Sécurité, en résumé

Les mots de passe sont hachés avec PBKDF2-SHA256 (100 000 itérations, le compteur est stocké avec le haché).
Les jetons de session et de gestion ne sont jamais stockés en clair, seulement leur haché SHA-256, et les
comparaisons se font à temps constant. Le secret qui signe les cookies de déverrouillage n'a pas de valeur
de repli : s'il manque, le gate refuse au lieu de faire confiance à un secret connu. Les cookies partent en
`HttpOnly`, `Secure` et `SameSite=Lax`. Le contenu déposé est servi en sandbox CSP sans `allow-same-origin`,
donc un site uploadé ne peut pas lire les cookies du visiteur ni appeler l'API en son nom. Les zip sont
bornés (1000 entrées, 100 Mo décompressés) et les chemins qui traversent hors du dépôt sont rejetés.
Connexion, inscription, déverrouillage et dépôt sont limités en débit. Les expirations 30 jours et sans
expiration sont réservées aux comptes Pro, et ce contrôle se fait côté serveur, pas seulement dans l'interface.

## Limites connues

Le plan gratuit de Cloudflare donne 100 000 requêtes par jour, 10 millisecondes de CPU par requête, 10 Go sur
R2 et 5 Go sur D1. C'est confortable pour une démo et pour un petit service, et c'est le plafond à surveiller
si le trafic grimpe. Les bundles et les transferts CLI vivent dans les mêmes base et stockage que le reste
et sont purgés par le même cron horaire. Un déclencheur horaire (cron Cloudflare, dans `src/worker.ts`) purge
les partages expirés, en base comme en stockage. L'accès à un lien expiré répond 410 et purge aussi, en secours.

## Structure du dépôt

```
src/
  components/   DeployUploader (dépôt partagé accueil et dashboard), HeroAscii
  layouts/      BaseLayout
  lib/          security, auth, shares, archive, slug, rate-limit, cf-env, storage
  pages/
    api/        deploy, unlock, preview, deployments, auth, bundle
    bundle/  s/  d/  download/     consultation des partages
    index.astro  dashboard.astro  connexion.astro  inscription.astro
migrations/     schéma D1, de 0001 (partages) à 0004 (plan utilisateur)
tests/          tests Vitest et mock D1/R2 (helpers/mock-cf-env.ts)
docs/           veille, OpenAPI, article, script vidéo, branding, PDF
scripts/        deploy.sh
Dockerfile / docker-compose.yml   démo locale en conteneur
```

## Documents du projet

- Fiche de veille technologique : état de l'art serverless et comparaison Cloudflare, AWS et Azure
- Article tutoriel : héberger une application complète pour 0 €, avec les erreurs à éviter
- Script de la vidéo de démonstration : déroulé minute par minute pour une vidéo de 3 à 5 minutes
- Charte graphique, planche de marque et bannière
- Versions PDF de chaque catégorie, jointes à ce dossier

## Équipe

Afindrafindrao est le projet de l'équipe Afindrafindrao, du premier commit à la démonstration :

- Rabeson Inesy Ndrenja Kololina
- Andrianaritsalama Nikra Nirinovich
- Rakotoarisoa Aro Carlos
- Jidio Jididia Neria Elias
- Hariseheno Manantsoa

## Licence

Projet académique de l'équipe Afindrafindrao. Réutilisation sur demande auprès de l'équipe.
