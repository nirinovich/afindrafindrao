# Script de la vidéo de démonstration

**Durée visée :** 4 minutes 30 environ.
**Enregistrement :** OBS Studio ou la barre de jeux Windows (`Win + G`), 1280×720 ou 1920×1080, micro testé avant de commencer.
**Avant de tourner :** plein écran navigateur, zoom 100 %, un fichier texte et un zip de site sur le bureau, un compte utilisateur déjà créé, notifications coupées.

Les passages entre guillemets sont le texte à dire. Le reste décrit l'écran et les clics.

---

## 0:00 à 0:25 · Présentation

Écran : la page d'accueil.

> « Bonjour, on est l'équipe Afindrafindrao. Afindrafindrao, c'est un service de partage de fichiers qui tourne entièrement en serverless. On dépose un fichier, on obtient un lien, et le lien peut être protégé par mot de passe et expirer au bout de quelques jours. Il n'y a aucun serveur à administrer derrière, et l'hébergement nous coûte zéro euro. Je vous montre comment ça marche. »

## 0:25 à 1:20 · Dépôt anonyme avec mot de passe

Action : glisser le fichier texte dans la zone de dépôt, saisir un slug, laisser l'expiration sur « 7 j », ajouter un mot de passe, cliquer sur **Lancer & créer le lien**, puis copier le lien et l'ouvrir.

> « Premier cas : je n'ai pas de compte. Je dépose le fichier, je choisis un nom de lien et une durée. Les expirations 30 jours et sans limite sont réservées aux comptes Pro, donc ici je reste sur 7 jours. J'ajoute un mot de passe, et je lance. Le lien arrive tout de suite. Quand je l'ouvre, le contenu est verrouillé : l'aperçu et le téléchargement restent bloqués tant que le mot de passe n'a pas été saisi. Le mot de passe est haché et vérifié côté serveur, ce n'est pas un simple cachet en JavaScript. Et une fois déverrouillé, elle consulte le fichier directement dans le navigateur, sans avoir à le télécharger. »

## 1:20 à 2:00 · Un site complet dans un zip

Action : déposer `site.zip`, ouvrir le lien `/s/<slug>/`.

> « Le même dépôt accepte un site entier dans une archive zip. L'archive est extraite et servie sur son propre lien. Point important : un site déposé reste du contenu tiers. On le sert donc dans une sandbox, sans accès à notre origine. Son JavaScript tourne, mais il ne peut pas lire les cookies d'un visiteur ni appeler notre API à sa place. »

## 2:00 à 2:45 · Compte et tableau de bord

Action : se connecter, déposer un fichier depuis le tableau de bord, montrer la carte qui apparaît dans la liste, prolonger de 24 h, puis supprimer.

> « Avec un compte gratuit, les dépôts sont rattachés à l'utilisateur. Depuis le tableau de bord, je peux copier le lien, prolonger la durée de vie de 24 heures, ou supprimer le partage. La suppression efface les fichiers et les métadonnées, pas seulement le lien. »

## 2:45 à 3:30 · Bundles multi-fichiers

Action : ouvrir un bundle existant (un JSON et une image), aperçu de l'image avec zoom, aperçu du JSON, bouton Copier, puis **Tout télécharger (.zip)**.

> « Pour plusieurs fichiers à la fois, il y a les bundles. La page dédiée prévisualise le texte et les images, avec la même visionneuse zoomable que sur les partages simples. On peut copier le contenu d'un fichier texte, et tout récupérer en une seule archive zip au lieu de télécharger fichier par fichier. »

## 3:30 à 4:15 · Côté technique

Écran : le dépôt GitHub, puis le terminal avec `npm test`.

> « Sous le capot, une application Astro rendue directement sur Cloudflare Workers. D1, une base SQLite serverless, garde les partages et les comptes. R2 stocke les fichiers. Le dépôt est public : le code, 69 tests, la documentation de l'API au format OpenAPI, et un script qui déploie en une commande. On a choisi Cloudflare plutôt qu'AWS ou Azure pour deux raisons concrètes : le plan gratuit n'est pas un essai de douze mois, et la bande passante sortante y est gratuite. Pour un service qui sert des fichiers, c'est ce poste-là qui aurait coûté cher ailleurs. »

## 4:15 à 4:30 · Conclusion

Écran : la page d'accueil.

> « Afindrafindrao : on dépose, on scelle, on partage, et le lien expire tout seul. Merci pour votre attention. »

---

## À vérifier avant d'enregistrer

- [ ] Navigateur en plein écran, résolution lisible en capture
- [ ] Fichiers de démo prêts : `notes.txt`, `site.zip` avec un `index.html` à la racine, un bundle existant
- [ ] Compte de démonstration créé à l'avance pour ne pas perdre de temps à l'écran
- [ ] Aucun onglet parasite ouvert, notifications désactivées
- [ ] Une prise d'essai de 20 secondes pour vérifier le micro et la capture
- [ ] Export MP4, sous-titres si la plateforme de publication les propose
