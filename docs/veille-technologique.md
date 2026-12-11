# Fiche de veille technologique : Afindrafindrao

- **Projet :** Afindrafindrao, un service pour envoyer des fichiers avec un lien qui expire tout seul
- **Équipe :** Rabeson Inesy Ndrenja Kololina, Andrianaritsalama Nikra Nirinovich, Rakotoarisoa Aro Carlos, Jidio Jididia Neria Elias, Hariseheno Manantsoa
- **Date :** 10 décembre 2026
- **Plateforme retenue :** Cloudflare (Workers pour le programme, D1 pour la base de données, R2 pour les fichiers)

---

## 1. Le point de départ

Envoyer un gros fichier par messagerie, ça finit toujours de la même façon : le fichier est refusé parce qu'il est trop lourd, ou il faut le découper en morceaux. Et quand il arrive quand même chez la personne, il y reste. Pas de date de fin, pas de mot de passe sérieux, rien.

Nous voulions l'inverse. Déposer un fichier sans créer de compte. Recevoir un lien qui cesse de fonctionner après quelques jours. Pouvoir protéger le lien par un mot de passe, vérifié par le serveur et pas seulement affiché à l'écran. Et que la personne qui reçoit le lien voie le fichier directement dans son navigateur, sans avoir à le télécharger d'abord. Le tout avec un budget d'hébergement de zéro euro.

Il nous fallait donc une plateforme serverless. Concrètement : pas de serveur à administrer, le programme ne tourne que lorsqu'on l'appelle, et on paie seulement ce qui est réellement exécuté.

## 2. Ce qui existe aujourd'hui

Le serverless commence en 2014 avec AWS Lambda. Le principe : on écrit le programme, la plateforme l'exécute à la demande et facture le temps passé. À l'époque, ces programmes tournaient dans des machines virtuelles placées dans de grands centres de données, une région à la fois. Deux limites en découlaient : la distance avec les visiteurs allongeait les réponses, et un programme qui ne tournait plus depuis un moment mettait de 100 millisecondes à plusieurs secondes à redémarrer. On appelle ça les démarrages à froid.

Aujourd'hui, une partie du marché est passée à ce qu'on appelle le serverless edge : Cloudflare Workers, Deno Deploy ou Fastly Compute. Le programme ne tourne plus dans un conteneur, mais dans un moteur JavaScript léger, déployé sur des centaines de points de présence dans le monde. Résultat : le code s'exécute à moins de 50 millisecondes des visiteurs, il démarre en moins de 5 millisecondes, et le stockage des fichiers est intégré à la même offre. Chez Cloudflare, la base de données et l'espace de fichiers font partie du forfait.

Pour un service comme le nôtre, un détail compte plus que les autres : envoyer les fichiers aux visiteurs. C'est presque tout notre trafic sortant. Longtemps, cette sortie réseau, l'egress, s'est payée au gigaoctet chez les grands fournisseurs. Cloudflare l'a supprimée de sa facturation. Ailleurs, elle reste facturée au-delà de certains quotas, et c'est vite le poste le plus cher.

## 3. Les trois plateformes comparées

Nous avons regardé les trois grandes offres qui peuvent faire tourner Afindrafindrao : Cloudflare, AWS et Azure. Le tableau ci-dessous résume ce qui compte pour nous.

| Critère | Cloudflare | AWS | Azure |
|---|---|---|---|
| Où tourne le programme | Près des visiteurs, démarrage immédiat | Dans la région choisie, premier appel parfois lent | Dans la région choisie, premier appel parfois lent |
| Calcul gratuit | 100 000 visites par jour | 1 million d'appels par mois | Un quota mensuel est inclus |
| Stockage gratuit | Fichiers : 10 Go par mois. Base de données : 5 Go | Fichiers : 5 Go, pour les nouveaux comptes seulement | Fichiers : quelques Go, pour les nouveaux comptes seulement |
| Envoyer les fichiers aux visiteurs | Gratuit, toujours | Payant au-delà d'un quota | Payant au volume |
| Temps de calcul par visite | 10 millisecondes en gratuit, c'est court | De l'ordre de la seconde | De l'ordre de la seconde |
| Mettre en ligne | Une commande, retour en arrière facile | Plusieurs outils à configurer | Outils Microsoft |
| Langages possibles | JavaScript et TypeScript | Presque tous les langages | Surtout les outils Microsoft |
| Si on change de fournisseur | Les fichiers suivent un format standard, la base est à réécrire | Tout est lié à AWS, mais les briques sont standard | Tout est lié à Azure |

## 4. Pourquoi on a pris Cloudflare

**Parce que le gratuit dure, avec de la place pour grandir.** Chez Cloudflare, les quotas gratuits ne sont pas un cadeau de lancement valable douze mois : 100 000 visites par jour, 10 Go pour les fichiers et 5 Go pour la base de données, chaque mois. C'est un volume confortable pour démarrer, et si le trafic grandit, la suite est simple : 5 dollars par mois, puis 0,30 dollar par million de requêtes supplémentaires.

**Parce qu'envoyer les fichiers ne coûte rien.** Tout ce que notre service envoie vers l'extérieur, ce sont des fichiers téléchargés par des gens. Ailleurs, chaque gros fichier servi finirait par coûter quelque chose. Ici, non.

**Parce que mettre en ligne est simple.** Un seul langage partout, une seule commande pour déployer, et la version précédente récupérable en quelques secondes si quelque chose casse. Pour une équipe de projet, ne pas avoir de serveur à entretenir, c'est du temps gagné ailleurs.

## 5. Ce que ça nous apporte

Concrètement, l'hébergement nous coûte zéro euro tant que le trafic reste sous les quotas gratuits. Et la plateforme suit le trafic toute seule : dix visiteurs ou mille, il n'y a rien à dimensionner de notre côté.

Il y a aussi l'usage, côté destinataire. La personne qui reçoit le lien voit le fichier directement dans son navigateur, qu'il s'agisse d'un PDF, d'une image, d'un texte ou d'un petit site. Pas besoin de le télécharger d'abord, ni d'avoir le bon logiciel sous la main pour l'ouvrir.

Côté sécurité, on part sur des bases saines. Les mots de passe sont hachés, c'est-à-dire transformés en une empreinte impossible à relire, et vérifiés sans comparer les chaînes de caractères directement. Les pages de connexion et de déverrouillage limitent le nombre d'essais. Et un site déposé par un utilisateur tourne dans son coin, sans accès à nos cookies ni à nos données : on ne laisse pas le contenu des visiteurs toucher au reste du service.

## 6. Les limites, telles qu'on les a vécues

La première limite qu'on a rencontrée, c'est le temps de calcul gratuit : dix millisecondes par visite, pas de quoi décompresser une grosse archive sans précaution. On a donc borné les dépôts dès le départ : au plus 1000 fichiers par archive, 100 Mo une fois décompressée, et 25 Mo par envoi.

La base de données gratuite compte ses lectures en lignes consultées. Une recherche mal préparée coûte donc cher en quota, et on a indexé les colonnes qu'on interroge sans arrêt, le nom du lien et sa date d'expiration.

Il y a aussi la dépendance au fournisseur. La base D1 appartient à Cloudflare : changer de plateforme demanderait de la réécrire. Les fichiers, eux, suivent un format standard, donc ils voyageraient sans mal.

Dernier point, réglé en cours de projet : les liens expirés sont supprimés automatiquement. Un déclencheur horaire, propre à Cloudflare, efface chaque heure les partages dont la date est dépassée, fichiers compris. Si quelqu'un ouvre un lien périmé entre deux passages, le service répond qu'il a expiré et efface aussi les données sur le moment.

## Sources

Prix et limites consultés le 10 décembre 2026. Les offres gratuites changent parfois ; ce sont les valeurs publiées à cette date.

1. Cloudflare, prix des Workers : https://developers.cloudflare.com/workers/platform/pricing/
2. Cloudflare, prix de D1 : https://developers.cloudflare.com/d1/platform/pricing/
3. Cloudflare, prix de R2 : https://developers.cloudflare.com/r2/pricing/
4. AWS, prix de Lambda : https://aws.amazon.com/lambda/pricing/
5. AWS, prix de S3 et offre gratuite : https://aws.amazon.com/s3/pricing/ , https://aws.amazon.com/free/
6. Microsoft Azure, prix de Functions et de Blob Storage : https://azure.microsoft.com/en-us/pricing/details/functions/ , https://azure.microsoft.com/en-us/pricing/details/storage/blobs/
7. Astro, déployer sur Cloudflare : https://docs.astro.build/en/guides/deploy/cloudflare/
8. Cloudflare, limites des Workers : https://developers.cloudflare.com/workers/platform/limits/
