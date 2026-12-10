# Charte graphique : Afindrafindrao

**Baseline :** liens scellés et éphémères. Autrement dit : une plateforme pour envoyer des fichiers avec un lien qui expire tout seul.
**Univers :** un bureau d'expédition. Papier en fond, encre noire pour le texte, un vermillon de cire pour les sceaux et les actions.

Ce document comprend la charte, le logo retenu et la bannière du dépôt, reproduits dans la planche qui suit.

## 1. Le logo

Le logo d'Afindrafindrao représente deux maillons entrelacés, un encre et un vermillon : le lien qu'on scelle. C'est lui qui apparaît en en-tête du site, au pied de page et dans l'onglet du navigateur. Il se reconnaît en petit comme en grand.

Quelques règles suffisent. Autour du symbole, garder un espace libre égal à la hauteur d'un maillon. Ne jamais le déformer, le tourner ni changer ses couleurs. Ne le poser que sur fond papier ou blanc : sur fond encre ou vermillon, l'un des deux maillons disparaîtrait. En dessous de 24 px à l'écran (8 mm en impression), le symbole devient illisible, sauf pour le favicon, qui reste le même fichier.

## 2. Les couleurs

Les couleurs du site viennent d'une liste fermée de variables, définies une seule fois dans le thème. On ne pose pas de valeur en dur dans les composants.

| Groupe | Valeurs | Usage |
|---|---|---|
| Papiers | `#F7F5F0` (fond), `#FFFFFF` (cartes), `#EFECE6` (fonds secondaires) | Fonds des pages et des panneaux |
| Encre | `#141413`, `#5C5A55` | Texte principal, puis texte secondaire |
| Vermillon | `#D9381E`, `#B82B14` | Actions, focus, accents. En petit texte, prendre le `#B82B14`, plus lisible |
| Statuts | `#15803D` (succès), `#B45309` (expiration proche) | Messages d'état uniquement |
| Filet | `#DCD7CE` | Bordures d'un pixel |

Le vermillon doit rester rare : un bouton, un focus, un état. Posé partout, il perd son effet et fatigue l'œil. Pas de dégradés, pas de couleurs hors de cette liste.

## 3. Les typographies

| Rôle | Police | Où elle s'utilise |
|---|---|---|
| Titres | **Bricolage Grotesque** (600 à 800) | Titres de pages et de sections |
| Texte | **Source Sans 3** (400, 600, 700) | Corps, formulaires, boutons, navigation |
| Données | **JetBrains Mono** | Slugs, tailles de fichiers, code, identifiants |

La chasse fixe est réservée aux données. Dès qu'un libellé, un bouton ou un titre s'y met, on redescend dans les deux autres polices. Les libellés restent en casse phrase, jamais en capitales suivies.

## 4. Formes, interactions et ton

Les surfaces reposent sur des bordures fines et des angles doux : les cartes sont plus arrondies que les boutons, l'ombre reste à peine marquée et le contenu tient dans un conteneur centré. Les icônes viennent de Lucide, avec un trait constant, et ne sont jamais remplacées par des emojis.

Le bouton principal est vermillon foncé au repos, pour que le texte blanc reste bien lisible, et vermillon vif au survol. Le focus se voit toujours : un anneau vermillon autour de l'élément, visible dès la prise de focus. Les zones tactiles mesurent au moins 44 px, les erreurs sont annoncées en texte et pas seulement en couleur, et les animations se coupent si la personne a demandé moins de mouvement.

L'interface parle français, en phrases courtes, avec quatre verbes qui reviennent partout : déposer, sceller, lier, expirer. Les seuls chiffres affichés sont ceux du service lui-même : la taille du fichier, sa date d'expiration, son nombre de vues.

## 5. L'équipe

Afindrafindrao est le projet de l'équipe Afindrafindrao. Elle couvre la conception, le développement, les tests, la documentation et les présentations, du premier commit à la démonstration.
