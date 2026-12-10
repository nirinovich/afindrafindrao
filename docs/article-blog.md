---
title: "Héberger une application complète pour 0 € : fichiers, comptes et liens protégés sur Cloudflare Workers"
published: false
description: "Comment Afindrafindrao — une plateforme de partage de fichiers éphémères — tient entièrement dans les quotas gratuits de Cloudflare : Workers, D1, R2, zéro egress, zéro serveur."
tags: serverless, cloudflare, astro, tutorial
# À publier sur Dev.to / Medium / LinkedIn. Retirer ce bloc de métadonnées si la plateforme ne le gère pas.
---

# Héberger une application complète pour 0 € : retour d'expérience serverless

Partager un fichier avec un lien qui expire, protégé par mot de passe, sans payer un serveur :
c'est exactement ce que fait **Afindrafindrao**, et c'est entièrement hébergé dans les quotas
gratuits de Cloudflare. Voici comment — architecture, pièges réels rencontrés, et le code qui compte.

## L'architecture en une phrase

Un seul Worker Astro (SSR) sert les pages et l'API ; **D1** (SQLite) garde les métadonnées des
partages et des comptes ; **R2** stocke les fichiers. Pas de conteneur, pas de VPS, pas de base
à administrer — et surtout : **les téléchargements ne coûtent rien en bande passante**, le poste
qui aurait fait exploser la facture chez un hyperscaler pour un service de partage de fichiers.

## Les trois bindings qui changent tout

Dans `wrangler.jsonc`, les services sont des *bindings* typés, pas des URLs à composer :

```jsonc
"r2_buckets": [{ "binding": "SHARES_BUCKET", "bucket_name": "afindrafindrao-shares" }],
"d1_databases": [{ "binding": "DB", "database_name": "afindrafindrao-db", "database_id": "…" }]
```

Côté code, déposer un fichier revient à deux appels :

```ts
await env.SHARES_BUCKET.put(`shares/${id}/raw/${file.name}`, buffer);
await env.DB.prepare(
  "INSERT INTO shares (id, slug, filename, content_type, size, expires_at) VALUES (?, ?, ?, ?, ?, ?)"
).bind(id, slug, file.name, contentType, file.size, expiresAt).run();
```

(sql préparée et *bindée* : jamais de concaténation de chaînes avec des entrées utilisateur.)

## Trois pièges que la gratuité rend visibles

**1. Un secret « de secours » est un secret public.** Notre premier code utilisait un secret
HMAC par défaut quand la variable d'environnement manquait : n'importe qui pouvait forger un
cookie de déverrouillage. Correction : échouer fermé.

```ts
if (!secret) throw new Error("SESSION_SECRET is not configured");
```

**2. Servir du HTML uploadé sur votre propre origine est du XSS stocké.** Un zip malveillant
déposé par un visiteur voyait son JavaScript s'exécuter avec vos cookies de session. La parade
sans changer d'origine : `Content-Security-Policy: sandbox allow-scripts` — **sans**
`allow-same-origin`. Le document tourne alors dans une origine opaque : il ne peut ni lire vos
cookies, ni appeler vos API authentifiées.

**3. Un zip de 25 Mo peut décompresser à plusieurs Go.** Le plafond sur le fichier compressé ne
suffit pas : on borne aussi le nombre d'entrées (1000), la taille décompressée totale (100 Mo)
et chaque entrée, *pendant* le filtrage fflate — avant même d'allouer les octets.

## Déployer (vraiment) en une commande

```bash
npx wrangler secret put SESSION_SECRET   # une fois
bash scripts/deploy.sh                    # migrations distantes, build, deploy
```

L'ordre compte : les migrations D1 d'abord (`rate_limits` doit exister avant que le code de
throttling ne tourne), le secret avant le premier trafic. Chaque déploiement est une version
immuable : `wrangler rollback` ramène l'ancienne en quelques secondes.

## Leçons

- Le gratuit Cloudflare n'est pas un essai de 12 mois : 100 000 requêtes/jour, 10 Go de stockage
  objet et 5 Go de SQL serverless, en continu. Pour un projet étudiant ou un MVP, c'est un
  budget d'hébergement de 0 € *durable*.
- L'egress gratuit change le modèle économique d'un service de fichiers : c'est lui, plus que le
  calcul, qui rendait l'équivalent AWS payant pour nous.
- Serverless ne veut pas dire « sans backend » : il faut toujours borner les entrées, throtller
  les endpoints d'authentification et traiter le contenu uploadé comme hostile.

Code complet, tests (61, sur seam D1/R2 mocké) et spécification OpenAPI :
<https://github.com/nirinovich/afindrafindrao> — démo en ligne :
<https://afindrafindrao.nikita-andrianaritsalama.workers.dev>
