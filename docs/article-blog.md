---
title: "Servir des fichiers pour 0 € : ce qu'on a appris en déployant Afindrafindrao sur Cloudflare"
published: false
description: "Notre service de partage de fichiers tient entièrement dans les quotas gratuits de Cloudflare. Retour sur l'architecture, et trois erreurs qu'on a failli livrer."
tags: serverless, cloudflare, astro, tutorial
# À publier sur Dev.to / Medium / LinkedIn. Retirer ce bloc si la plateforme ne le gère pas.
---

# Servir des fichiers pour 0 € : ce qu'on a appris en déployant Afindrafindrao sur Cloudflare

On voulait un service simple : déposer un fichier, obtenir un lien, le lien expire au bout de quelques jours, et si on a mis un mot de passe, personne ne peut ouvrir le fichier sans lui. Et pour la personne qui reçoit le lien, pas besoin de télécharger le fichier pour le regarder : il s'affiche directement dans le navigateur. Pas de budget serveur, pas de carte bancaire à donner. On a construit Afindrafindrao sur Cloudflare Workers, avec D1 pour les métadonnées et R2 pour les fichiers. Tout tient dans le plan gratuit. Cet article raconte comment, et surtout les trois erreurs qu'on a failli livrer en production. Elles auraient été embêtantes.

## Le principe tient en trois services

Un seul Worker Astro sert les pages et l'API. D1 (SQLite) garde la liste des partages, les comptes et les sessions. R2 stocke les fichiers eux-mêmes. Les services se déclarent dans `wrangler.jsonc`, et le Workers les reçoit comme des objets typés, pas comme des URL à construire :

```jsonc
"r2_buckets": [{ "binding": "SHARES_BUCKET", "bucket_name": "afindrafindrao-shares" }],
"d1_databases": [{ "binding": "DB", "database_name": "afindrafindrao-db", "database_id": "…" }]
```

Déposer un fichier, c'est alors deux appels :

```ts
await env.SHARES_BUCKET.put(`shares/${id}/raw/${file.name}`, buffer);
await env.DB.prepare(
  "INSERT INTO shares (id, slug, filename, content_type, size, expires_at) VALUES (?, ?, ?, ?, ?, ?)"
).bind(id, slug, file.name, contentType, file.size, expiresAt).run();
```

Requête préparée et `bind` des valeurs : jamais de concaténation avec une entrée utilisateur.

L'autre raison pour laquelle on est restés chez Cloudflare tient en un mot : l'egress. Servir des fichiers, c'est envoyer des octets chez les destinataires. Chez nous, cette bande passante est gratuite, partout. Chez AWS ou Azure, elle se facture au volume au-delà des quotas. Pour un service de partage, ce n'est pas un détail, c'est le modèle économique.

## Erreur n°1 : le secret « au cas où »

Notre cookie de déverrouillage est signé en HMAC avec un secret d'environnement. Dans une première version, si le secret manquait, le code retombait sur une valeur codée en dur dans le dépôt. Pratique en développement local. Sauf que ce secret était public, donc n'importe qui pouvait forger un cookie valide et ouvrir n'importe quel partage protégé.

La correction tient en une ligne, et elle part dans l'autre sens : quand le secret est absent, on refuse de signer. En clair comme en vérification.

```ts
if (!secret) throw new Error("SESSION_SECRET is not configured");
```

Un secret de secours dans le code, c'est un secret publié. Si la configuration manque, mieux vaut casser bruyamment en local que servir un gate ouvert en production.

## Erreur n°2 : servir du HTML uploadé sur notre propre domaine

Un site déposé en zip a bien le droit d'exécuter son JavaScript, c'est le principe. Mais servi depuis notre origine, ce JavaScript pouvait lire les cookies de session du visiteur et appeler nos API authentifiées. C'est du XSS stocké, livré clé en main à qui dépose un zip.

On n'a pas changé d'origine. On a ajouté une directive CSP : `sandbox allow-scripts`, et surtout pas `allow-same-origin`. Le document uploadé tourne alors dans une origine opaque. Il peut exécuter ses scripts, mais il ne peut plus toucher à nos cookies, à notre stockage, ni appeler l'API en notre nom. Pour un service qui sert du contenu tiers, ce header vaut de l'or.

## Erreur n°3 : croire qu'un zip de 25 Mo est petit

Borner la taille du fichier envoyé ne borne rien du tout : 25 Mo compressés peuvent contenir des centaines de mégaoctets décompressés. Sur un endpoint anonyme, c'est une décompression en mémoire offerte à tout le réseau.

On borne maintenant à trois endroits : 1000 entrées dans l'archive, 50 Mo par entrée, 100 Mo décompressés au total. Le contrôle se fait pendant le filtrage de fflate, avant même que les octets soient alloués, puis on revérifie sur les tailles réelles une fois l'extraction faite. Les entrées dont le chemin contient `../` ou un antislash de traversal sont rejetées, tout simplement.

## Déployer, dans le bon ordre

```bash
npx wrangler secret put SESSION_SECRET   # une seule fois
bash scripts/deploy.sh                    # migrations distantes, build, deploy
```

L'ordre n'est pas un détail. Notre endpoint de connexion lit une table de limitation de débit : si le code part avant la migration, il répond 500. Migrations d'abord, code ensuite, secret avant le premier trafic. Chaque déploiement est une version immuable, donc revenir en arrière (`wrangler rollback`) prend quelques secondes.

## Ce qu'on retiendrait

Le gratuit Cloudflare n'est pas un essai déguisé : 100 000 requêtes par jour, 10 Go de stockage objet et 5 Go de base SQL, en continu. Pour un projet étudiant ou un premier produit, ça change le calcul. Mais serverless ne dispense pas de réfléchir : borner les entrées, limiter les tentatives sur les formulaires sensibles et traiter tout contenu uploadé comme hostile restent notre travail. La plateforme donne l'infrastructure. La sécurité reste de la plomberie, et elle se vérifie endpoint par endpoint.

Le code complet est public : https://github.com/nirinovich/afindrafindrao (69 tests d'intégration, spécification OpenAPI, script de déploiement). La démo tourne ici : https://afindrafindrao.nikita-andrianaritsalama.workers.dev
