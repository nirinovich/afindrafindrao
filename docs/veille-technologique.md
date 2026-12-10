# Fiche de veille technologique — Afindrafindrao

**Projet :** Afindrafindrao — plateforme de partage éphémère de fichiers et de sites statiques, avec liens scellés par mot de passe et expiration automatique.
**Équipe :** [Nom Prénom — rôle] · [Nom Prénom — rôle] · [Nom Prénom — rôle] *(à compléter)*
**Date :** 10 décembre 2026 · **Plateforme retenue :** Cloudflare Workers + D1 + R2 (Astro SSR)

---

## 1. Contexte et problématique

Partager un prototype, un PDF ou un fichier volumineux par e-mail ou messagerie pose trois problèmes : les pièces jointes sont limitées, les fichiers restent ensuite stockés sans contrôle chez le destinataire, et les solutions « grand public » n'offrent ni expiration automatique ni protection par mot de passe vérifiée côté serveur. Afindrafindrao répond à ce besoin : l'expéditeur dépose un fichier (ou une archive `.zip` contenant un site), reçoit un lien unique, éventuellement protégé par mot de passe, qui expire après 24 h à 30 jours (ou jamais, en offre Pro). Contrainte forte du projet : **héberger cette application complète — interface, API, base de données et stockage de fichiers — sans serveur à administrer et avec un budget de 0 €**, ce qui oriente le choix vers une architecture *serverless*.

## 2. État de l'art

Le *serverless* (Function-as-a-Service, popularisé par AWS Lambda en 2014) a d'abord consisté à exécuter du code par événements dans des conteneurs provisionnés à la demande, facturé à la milliseconde. Deux évolutions récentes structurent le marché :

- **L'*edge computing* natif** : les requêtes sont exécutées au plus près des utilisateurs, dans des *isolates* V8 (JavaScript/TypeScript, WebAssembly) plutôt que dans des conteneurs. Démarrage quasi instantané (pas de *cold start*), réplication mondiale automatique, mais temps CPU alloué par requête plus contraint.
- **Les données serverless intégrées** : bases SQL serverless répliquées (Cloudflare D1, SQLite à l'edge), stockage objet compatible S3 avec **sortie réseau (egress) gratuite** chez Cloudflare — alors que l'egress reste un poste de coût majeur chez les hyperscalers quand un service sert beaucoup de fichiers en téléchargement, exactement notre cas d'usage.

Les frameworks web se sont adaptés : Astro, Next.js ou SvelteKit peuvent rendre leurs pages *à l'edge* (SSR dans le Worker) et se déployer en une commande sur ces plateformes.

## 3. Comparaison des plateformes candidates

| Critère | **Cloudflare Workers + D1 + R2** | **AWS Lambda + S3 + API Gateway** | **Microsoft Azure Functions + Blob Storage** |
|---|---|---|---|
| Modèle d'exécution | Isolates V8, edge mondial, ~0 cold start | Conteneurs, par région, cold starts possibles | Conteneurs, par région, cold starts possibles |
| Offre gratuite calcul | **100 000 requêtes/jour, sans limite de durée** [1] | 1 M de requêtes/mois + 400 000 GB-s [4] | Plan Consumption : quota mensuel d'exécutions inclus [6] |
| Offre gratuite stockage | **R2 : 10 Go-mois/mois, 1 M d'écritures, 10 M de lectures** [3] ; **D1 : 5 Go, 5 M lectures/jour** [2] | S3 : 5 Go (offre nouveaux comptes, limitée dans le temps) [5] | Blob : quelques Go (offre limitée dans le temps) [6] |
| Egress (sortie réseau) | **Gratuit, sans exception** [1][3] | Facturé au-delà du quota gratuit [5] | Facturé au volume [6] |
| Temps CPU par requête | 10 ms (gratuit) — contraignant | Secondes (selon mémoire allouée) | Secondes (selon plan) |
| Déploiement | Une commande (`wrangler deploy`), rollback natif par version | SAM/CDK/Terraform, IAM, VPC : puissant mais complexe | Azure CLI / VS Code, fonctions .NET/Python/JS |
| Écosystème | JS/TS et WASM natifs, bindings intégrés (D1, R2, KV) | Le plus vaste (200+ services), multi-langages | Fort couplage Microsoft (.NET, Azure AD) |
| Verrouillage | Bindings D1/KV propriétaires (R2 est compatible API S3) | Élevé, mais briques standard (S3, PostgreSQL RDS) | Moyen à élevé |

## 4. Choix retenu : Cloudflare, et pourquoi

Trois raisons décisives pour un projet étudiant à budget nul :

1. **Une gratuité durable et généreuse.** Le plan gratuit Cloudflare n'est pas une offre d'essai de 12 mois : 100 000 requêtes/jour, 10 Go de stockage R2 et 5 Go de base D1 sont inclus en continu [1][2][3]. De quoi héberger durablement la démonstration sans carte bancaire.
2. **Zéro coût de sortie réseau.** Un service de partage de fichiers vit de téléchargements : chez AWS ou Azure, chaque Go servi au destinataire est facturé au-delà du quota ; chez Cloudflare, l'egress est gratuit pour Workers, D1 et R2 [1][3]. C'est le poste qui aurait rendu l'hébergement payant chez les concurrents.
3. **Simplicité d'exploitation.** Une seule stack JavaScript/TypeScript (Astro + Worker), des bindings typés vers D1 (SQLite) et R2, un déploiement atomique avec rollback en une commande, aucun serveur à patcher. Latence réduite par l'exécution à l'edge.

## 5. Avantages pour Afindrafindrao

- **Coût d'exploitation nul** tant que le trafic reste sous les quotas gratuits, avec un palier payant prévisible (5 $/mois) si le projet grandit [1].
- **Mise à l'échelle automatique** : l'upload, le téléchargement et la génération des aperçus sont sans état ; la plateforme absorbe les pics sans dimensionnement préalable.
- **Sécurité intégrée** : mots de passe hachés (PBKDF2), cookies `HttpOnly` + `Secure`, limitation de débit des endpoints sensibles, contenu utilisateur servi en sandbox CSP sans accès à l'origine de l'application.
- **Résilience** : le code est déployé par versions immuables ; un rollback prend quelques secondes.

## 6. Limites et risques

- **Temps CPU gratuits très courts (10 ms/requête)** [1] : les traitements lourds (décompression d'archives) ont dû être bornés (limites de taille et de nombre d'entrées) et restent impossibles pour des fichiers volumineux — d'où la limite de 25 Mo par envoi.
- **Quotas de base de données** : D1 gratuit est plafonné à 5 Go et 10 bases [2] ; les requêtes sont comptées en lignes lues, ce qui impose des requêtes indexées et sobres.
- **Verrouillage fournisseur** : D1 et les bindings sont spécifiques à Cloudflare ; migrer vers AWS/Azure demanderait de réécrire la couche données (R2, compatible S3, limiterait la casse côté fichiers).
- **Fonctionnalités avancées absentes du gratuit** : pas de tâche planifiée longue (les purges d'expiration sont paresseuses, à l'accès), pas d'offre Pro facturée (le statut Pro est un champ de données en attente d'un moyen de paiement).

## Sources citées

1. Cloudflare — *Workers pricing* (plan gratuit : 100 000 requêtes/jour, 10 ms CPU ; egress gratuit) — https://developers.cloudflare.com/workers/platform/pricing/
2. Cloudflare — *D1 pricing* (5 M lectures/jour, 100 000 écritures/jour, 5 Go en gratuit) — https://developers.cloudflare.com/d1/platform/pricing/
3. Cloudflare — *R2 pricing* (10 Go-mois, 1 M d'opérations A, 10 M B par mois ; egress gratuit) — https://developers.cloudflare.com/r2/pricing/
4. AWS — *Lambda pricing* (1 M de requêtes et 400 000 GB-s inclus dans le free tier) — https://aws.amazon.com/lambda/pricing/
5. AWS — *Amazon S3 pricing* et *Free Tier* — https://aws.amazon.com/s3/pricing/ · https://aws.amazon.com/free/
6. Microsoft Azure — *Azure Functions pricing* et *Blob Storage pricing* — https://azure.microsoft.com/en-us/pricing/details/functions/ · https://azure.microsoft.com/en-us/pricing/details/storage/blobs/
7. Astro — *Déployer sur Cloudflare* — https://docs.astro.build/en/guides/deploy/cloudflare/
8. Cloudflare — *Workers limits* (quotas par plan) — https://developers.cloudflare.com/workers/platform/limits/

*Consultées le 10/12/2026. Les quotas des offres gratuites évoluent ; les valeurs ci-dessus sont celles publiées à cette date.*
