# Script de la vidéo de démonstration (3–5 min)

**Outil conseillé :** OBS Studio (libre) ou Windows Game Bar (`Win + G`).
**Résolution :** 1920×1080 ou 1280×720 · **Micro :** voix claire, débit posé.
**Préparation :** navigateur en plein écran, zoom à 100 %, un fichier texte et un `.zip` de
site déjà préparés sur le bureau, un compte utilisateur déjà créé en plus du mode anonyme.

Durée cible : **4 min 30**. Les textes entre guillemets sont la narration mot pour mot.

---

## 0:00 – 0:25 · Introduction

Écran : page d'accueil, bannière et hero visibles.

> « Bonjour, nous sommes l'équipe Afindrafindrao. Afindrafindrao est une plateforme de partage
> de fichiers éphémère et entièrement *serverless* : on dépose un fichier, on obtient un lien,
> qui peut être protégé par mot de passe et qui expire automatiquement. Aucun serveur à
> administrer, aucun coût d'hébergement. Je vais vous montrer comment ça marche. »

## 0:25 – 1:20 · Dépôt anonyme d'un fichier protégé

Action : glisser-déposer le fichier texte dans la zone de dépôt, saisir un slug, définir
l'expiration « 7 j », ajouter un mot de passe, cliquer **Lancer & créer le lien**.

> « Ici, sans créer de compte, je dépose un fichier. Je peux choisir un nom de lien, une
> durée — 30 jours et sans expiration sont réservés aux comptes Pro — et un mot de passe.
> Le mot de passe est haché et vérifié côté serveur : l'aperçu et le téléchargement restent
> verrouillés tant que le destinataire ne l'a pas saisi. »

Montrer le résultat : le lien, le bouton Copier, ouvrir le lien → écran de déverrouillage.

## 1:20 – 2:00 · Site statique .zip et aperçu sécurisé

Action : déposer l'archive `.zip` du site de démonstration, ouvrir le lien `/s/<slug>/`.

> « Le même dépôt accepte un site complet dans une archive zip : il est extrait et servi sur
> son propre lien. Point de sécurité important : le JavaScript d'un site uploadé s'exécute
> dans une sandbox sans accès à notre origine — un site malveillant ne peut pas pirater la
> session d'un visiteur. »

## 2:00 – 2:45 · Compte et tableau de bord

Action : créer un compte (ou se connecter), déposer un fichier depuis le tableau de bord,
montrer la carte ajoutée instantanément, puis **+24h** et **Supprimer**.

> « Avec un compte gratuit, les dépôts se rattachent automatiquement à l'utilisateur.
> Depuis le tableau de bord, on copie le lien, on prolonge la durée de vie de 24 heures,
> ou on supprime définitivement — fichiers et métadonnées. »

## 2:45 – 3:30 · Bundle multi-fichiers

Action : ouvrir un bundle existant (2 fichiers : un `.json` et une image), cliquer
**Aperçu** sur l'image (zoomer/déplacer), **Aperçu** sur le JSON, **Copier**, puis
**Tout télécharger (.zip)**.

> « Pour plusieurs fichiers, la page bundle permet de prévisualiser le texte et les images —
> avec la même visionneuse zoomable que l'aperçu simple — de copier le contenu texte, et de
> tout télécharger en une seule archive zip. »

## 3:30 – 4:15 · Sous le capot

Ecran : terminal/repository GitHub, README, puis `npm test`.

> « Techniquement : une application Astro rendue à l'edge sur Cloudflare Workers, SQLite
> serverless D1 pour les métadonnées, stockage objet R2 pour les fichiers, sans aucun coût de
> bande passante. Le dépôt est public : code, 61 tests d'intégration, spécification OpenAPI
> de l'API, et un script de déploiement en une commande. Nous avons choisi Cloudflare plutôt
> qu'AWS ou Azure parce que son plan gratuit est durable — pas un essai de douze mois — et
> que l'egress y est gratuit, ce qui est décisif pour un service de fichiers. »

## 4:15 – 4:30 · Conclusion

Écran : page d'accueil, logo.

> « Afindrafindrao : déposez, scellez, partagez — le lien expire tout seul. Merci de votre attention. »

---

## Checklist d'enregistrement

- [ ] Fenêtre du navigateur en 1280×720 ou 1920×1080, police lisible dans la capture
- [ ] Fichiers de démo prêts : `notes.txt`, `site.zip` (avec `index.html`), bundle existant
- [ ] Compte de démonstration créé à l'avance (évite un temps mort à l'inscription… ou assumez-le en direct)
- [ ] Onglets fermés sauf le site et le dépôt GitHub ; notifications désactivées
- [ ] Test rapide de 20 secondes (micro + capture), puis prise complète
- [ ] Export MP4 H.264, sous-titres optionnels (YouTube/LinkedIn les génèrent)
