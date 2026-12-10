# Fiche de veille technologique : Afindrafindrao

**Projet :** Afindrafindrao, un service de partage de fichiers éphémères. On dépose un fichier ou une archive `.zip` contenant un site, on reçoit un lien, éventuellement protégé par mot de passe, et le lien cesse de fonctionner à la date prévue.
**Équipe :** Équipe Afindrafindrao
**Date :** 10 décembre 2026
**Plateforme retenue :** Cloudflare Workers, D1 et R2, avec Astro en rendu côté serveur (SSR).

---

## 1. Le problème de départ

Envoyer un fichier volumineux par messagerie atteint vite ses limites : la pièce jointe est refusée ou tronquée, et le fichier reste ensuite chez le destinataire sans date de fin. Les services grand public règlent une partie du problème, mais rarement l'expiration automatique ni un mot de passe vérifié côté serveur.

Notre cahier des charges tenait en quelques lignes. Déposer sans compte. Un lien qui expire tout seul, de 24 h à 7 jours en gratuit, davantage en Pro. Un mot de passe qui bloque vraiment l'aperçu et le téléchargement. Et un budget d'hébergement de zéro euro, sans carte bancaire à l'inscription, parce qu'il s'agit d'un projet étudiant. C'est ce dernier point qui a guidé presque tout le reste : il fallait une plateforme serverless dont l'offre gratuite tienne la route en production de démonstration, pas seulement pendant un essai de douze mois.

## 2. Ce qui existe

Le serverless grand public commence avec AWS Lambda en 2014 : on écrit des fonctions, la plateforme provisionne l'exécution à chaque événement et facture au temps de calcul. Pendant longtemps, ces fonctions tournaient dans des conteneurs par région, avec un temps de démarrage visible sur les requêtes peu fréquentes.

Deux évolutions ont changé la donne. D'abord l'*edge computing* : chez Cloudflare, le code tourne dans des *isolates* V8 au plus près des utilisateurs, sans conteneur à démarrer. Ensuite les données : D1 fournit une base SQLite répliquée à l'edge, et R2 un stockage objet compatible avec l'API S3 dont la sortie réseau (l'*egress*) est gratuite. Ce dernier point compte énormément pour nous. Un service de partage de fichiers passe son temps à renvoyer des octets, donc chez un fournisseur qui facture l'egress, le poste dominant n'est pas le calcul, ce sont les téléchargements. Les frameworks ont suivi : Astro peut rendre ses pages dans le Worker et se déployer en une commande.

## 3. Comparaison des plateformes

| Critère | Cloudflare Workers, D1, R2 | AWS Lambda, S3, API Gateway | Azure Functions, Blob Storage |
|---|---|---|---|
| Exécution | Isolates V8 à l'edge, démarrage quasi instantané | Conteneurs par région, cold starts possibles | Conteneurs par région, cold starts possibles |
| Calcul gratuit | 100 000 requêtes par jour, durée non facturée [1] | 1 M de requêtes et 400 000 GB-s par mois [4] | Quota mensuel inclus en plan Consumption [6] |
| Stockage gratuit | R2 : 10 Go-mois et 10 M de lectures par mois [3]. D1 : 5 Go, 5 M de lectures par jour [2] | S3 limité dans le temps pour les nouveaux comptes [5] | Blob limité dans le temps pour les nouveaux comptes [6] |
| Sortie réseau | Gratuite, partout et toujours [1][3] | Facturée au-delà du quota gratuit [5] | Facturée au volume [6] |
| Temps CPU par requête | 10 ms en gratuit, c'est court | De l'ordre de la seconde, selon la mémoire | De l'ordre de la seconde, selon le plan |
| Déploiement | Une commande, rollback par version inclus | SAM, CDK ou Terraform, IAM à configurer | Azure CLI, outillage Microsoft |
| Écosystème | JavaScript et TypeScript natifs, WebAssembly | Le plus vaste des trois, tous langages | Solide côté .NET et outils Microsoft |
| Verrouillage | Bindings D1 et KV propriétaires, R2 compatible S3 | Élevé, mais briques standard (S3, bases SQL classiques) | Moyen à élevé |

## 4. Pourquoi on a pris Cloudflare

**Parce que le gratuit dure.** Les quotas gratuits de Cloudflare ne sont pas une offre de lancement : 100 000 requêtes par jour, 10 Go en stockage objet et 5 Go en base SQL, mois après mois [1][2][3]. Pour un projet étudiant, c'est la différence entre « on verra à la fin de l'essai » et « la démo tourne quand on la présente ».

**Parce que télécharger ne coûte rien.** Tout notre trafic utile sortant, ce sont des fichiers servis à des destinataires. L'egress gratuit supprime la facture qui aurait fini par arriver chez AWS ou Azure dès que le service aurait du succès.

**Parce qu'on déploie vite.** Une seule stack TypeScript, Astro pour les pages et l'API, `wrangler deploy` pour mettre en ligne, et la version précédente récupérable en une commande si un déploiement passe mal. On n'a pas de serveur à mettre à jour la nuit, et c'est très bien comme ça pour une équipe de projet.

## 5. Ce que ça nous apporte au quotidien

Le coût d'hébergement est de zéro euro tant que le trafic reste sous les quotas, avec un palier payant simple derrière (5 dollars par mois, requêtes supplémentaires à 0,30 dollar le million [1]). Les pics de trafic ne demandent aucun dimensionnement : le dépôt, l'aperçu et le téléchargement sont sans état, la plateforme distribue. Côté sécurité, on hérite de bases sérieuses : mots de passe hachés en PBKDF2, cookies `HttpOnly` et `Secure`, limitation du débit sur les pages de connexion et de déverrouillage, et contenu uploadé servi en sandbox CSP pour qu'un site déposé ne puisse pas toucher à notre origine.

## 6. Les limites, telles qu'on les a vécues

Le temps CPU gratuit est le vrai mur : 10 millisecondes par requête [1]. Notre décompression de zip a dû être bornée dès le départ (1000 entrées, 100 Mo décompressés au maximum), et la limite de 25 Mo par envoi vient en partie de là. D1 compte ses lectures en lignes, donc une requête mal indexée coûte vite cher en quota ; on indexe le slug et la date d'expiration. Le verrouillage est réel : D1 et les bindings sont propres à Cloudflare, migrer coûterait une réécriture de la couche données, même si R2, compatible S3, limiterait les dégâts côté fichiers. Enfin, faute de traitement planifié dans notre architecture, les partages expirés sont purgés au premier accès : le lien répond 410 et les données sont effacées à ce moment là.

## Sources

Catalogue des prix et limites, consultés le 10 décembre 2026 ; les quotas des offres gratuites évoluent, ce sont ceux publiés à cette date.

1. Cloudflare, *Workers pricing* : https://developers.cloudflare.com/workers/platform/pricing/
2. Cloudflare, *D1 pricing* : https://developers.cloudflare.com/d1/platform/pricing/
3. Cloudflare, *R2 pricing* : https://developers.cloudflare.com/r2/pricing/
4. AWS, *Lambda pricing* : https://aws.amazon.com/lambda/pricing/
5. AWS, *S3 pricing* et *Free Tier* : https://aws.amazon.com/s3/pricing/ , https://aws.amazon.com/free/
6. Microsoft Azure, *Functions pricing* et *Blob Storage pricing* : https://azure.microsoft.com/en-us/pricing/details/functions/ , https://azure.microsoft.com/en-us/pricing/details/storage/blobs/
7. Astro, *Déployer sur Cloudflare* : https://docs.astro.build/en/guides/deploy/cloudflare/
8. Cloudflare, *Workers limits* : https://developers.cloudflare.com/workers/platform/limits/
