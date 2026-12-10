# Fiche de veille technologique : Afindrafindrao

- **Projet :** Afindrafindrao, un service pour envoyer des fichiers avec un lien qui expire tout seul
- **Équipe :** Équipe Afindrafindrao
- **Date :** 10 décembre 2026
- **Plateforme retenue :** Cloudflare (Workers pour le programme, D1 pour la base de données, R2 pour les fichiers)

---

## 1. Le point de départ

Envoyer un gros fichier par messagerie, ça finit toujours de la même façon : le fichier est refusé parce qu'il est trop lourd, ou il faut le découper en morceaux. Et quand il arrive quand même chez la personne, il y reste. Pas de date de fin, pas de mot de passe sérieux, rien.

Nous voulions l'inverse. Déposer un fichier sans créer de compte. Recevoir un lien qui cesse de fonctionner après quelques jours. Pouvoir protéger le lien par un mot de passe, vérifié par le serveur et pas seulement affiché à l'écran. Et le tout pour zéro euro, parce que c'est un projet étudiant et que personne ne va payer un serveur pour une démo.

Il nous fallait donc une plateforme qui s'occupe des machines à notre place. C'est ce qu'on appelle le *serverless* : on écrit le programme, et le fournisseur se charge de le faire tourner, de l'allumer quand quelqu'un arrive, et de l'éteindre quand tout le monde est parti.

## 2. Ce qui existe aujourd'hui

Au départ, en 2014 avec AWS Lambda, ces programmes tournaient dans des boîtes isolées, une par région du monde. Ça marchait, mais la première visite après un moment de silence prenait parfois quelques secondes à démarrer.

Depuis, les fournisseurs ont rapproché le calcul des visiteurs. Chez Cloudflare, le programme s'exécute près de chez la personne qui charge la page, et il démarre tout de suite. La base de données et le stockage de fichiers sont fournis dans la même offre : une base simple pour les informations (D1), un espace pour les fichiers (R2).

Pour un service comme le nôtre, un détail compte plus que les autres : envoyer les fichiers aux visiteurs. C'est presque tout notre trafic sortant. Cloudflare ne facture pas cette sortie réseau. Ailleurs, elle se paie au volume au-delà de certains quotas, et c'est vite le poste le plus cher.

## 3. Les trois plateformes comparées

Nous avons regardé les trois grandes offres qui peuvent faire tourner Afindrafindrao : Cloudflare, AWS et Azure. Le tableau ci-dessous résume ce qui compte pour nous.

| Critère | Cloudflare | AWS | Azure |
|---|---|---|---|
| Où tourne le programme | Près des visiteurs, démarrage immédiat | Dans la région choisie, premier appel parfois lent | Dans la région choisie, premier appel parfois lent |
| Calcul gratuit | 100 000 visites par jour [1] | 1 million d'appels par mois [4] | Un quota mensuel est inclus [6] |
| Stockage gratuit | Fichiers : 10 Go par mois. Base de données : 5 Go [2][3] | Fichiers : 5 Go, pour les nouveaux comptes seulement [5] | Fichiers : quelques Go, pour les nouveaux comptes seulement [6] |
| Envoyer les fichiers aux visiteurs | Gratuit, toujours [1][3] | Payant au-delà d'un quota [5] | Payant au volume [6] |
| Temps de calcul par visite | 10 millisecondes en gratuit, c'est court | De l'ordre de la seconde | De l'ordre de la seconde |
| Mettre en ligne | Une commande, retour en arrière facile | Plusieurs outils à configurer | Outils Microsoft |
| Langages possibles | JavaScript et TypeScript | Presque tous les langages | Surtout les outils Microsoft |
| Si on change de fournisseur | Les fichiers suivent un format standard, la base est à réécrire | Tout est lié à AWS, mais les briques sont standard | Tout est lié à Azure |

## 4. Pourquoi on a pris Cloudflare

**Parce que le gratuit dure.** Chez Cloudflare, les quotas gratuits ne sont pas un cadeau de lancement valable douze mois : 100 000 visites par jour, 10 Go pour les fichiers et 5 Go pour la base de données, chaque mois [1][2][3]. On peut présenter la démo en fin d'année sans découvrir que l'offre d'essai a expiré entre-temps.

**Parce qu'envoyer les fichiers ne coûte rien.** Tout ce que notre service envoie vers l'extérieur, ce sont des fichiers téléchargés par des gens. Ailleurs, chaque gros fichier servi finirait par coûter quelque chose. Ici, non.

**Parce que mettre en ligne est simple.** Un seul langage partout, une seule commande pour déployer, et la version précédente récupérable en quelques secondes si quelque chose casse. Pour une équipe de projet, ne pas avoir de serveur à entretenir, c'est du temps gagné ailleurs.

## 5. Ce que ça nous apporte

Concrètement, l'hébergement nous coûte zéro euro tant que le trafic reste sous les quotas gratuits. Si le service grandit, le palier payant est simple : 5 dollars par mois, puis un petit prix par million de requêtes supplémentaires [1]. Les journées de présentation, avec vingt personnes qui déposent un fichier en même temps, ne changent rien pour nous : la plateforme encaisse sans qu'on ait dimensionné quoi que ce soit.

Il y a aussi l'usage, côté destinataire. La personne qui reçoit le lien voit le fichier directement dans son navigateur, qu'il s'agisse d'un PDF, d'une image, d'un texte ou d'un petit site. Pas besoin de le télécharger d'abord, ni d'avoir le bon logiciel sous la main pour l'ouvrir.

Côté sécurité, on part sur des bases saines. Les mots de passe sont hachés, c'est-à-dire transformés en une empreinte impossible à relire, et vérifiés sans comparer les chaînes de caractères directement. Les pages de connexion et de déverrouillage limitent le nombre d'essais. Et un site déposé par un utilisateur tourne dans son coin, sans accès à nos cookies ni à nos données : on ne laisse pas le contenu des visiteurs toucher au reste du service.

## 6. Les limites, telles qu'on les a vécues

La limite qui nous a le plus contraints, c'est le temps de calcul gratuit : dix millisecondes par visite [1]. Décompresser une archive prend plus que ça si on n'y prend pas garde, alors on a borné les dépôts dès le départ (1000 fichiers au plus dans un zip, 100 Mo une fois décompressé) et on a plafonné les envois à 25 Mo.

La base de données gratuite compte ses lectures en lignes consultées. Une recherche mal préparée coûte donc cher en quota, et on a indexé les colonnes qu'on interroge sans arrêt, le nom du lien et sa date d'expiration.

Il y a aussi la dépendance au fournisseur. La base D1 appartient à Cloudflare : changer de plateforme demanderait de la réécrire. Les fichiers, eux, suivent un format standard, donc ils voyageraient sans mal.

Dernier point, assumé au départ : nous n'avions pas de tâche automatique qui efface les liens expirés, seulement un nettoyage au moment où quelqu'un ouvrait le lien. Nous avons ajouté un déclencheur horaire propre à Cloudflare : chaque heure, les partages dont la date est dépassée sont supprimés, fichiers compris. Le nettoyage à l'accès reste en secours, au cas où. C'est simple, et pour notre usage ça suffit.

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
