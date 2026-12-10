# Charte graphique : Afindrafindrao

**Baseline :** liens scellés et éphémères.
**Univers :** un bureau d'expédition. Papier d'archive en fond, encre noire pour le texte, un vermillon de cire pour les sceaux et les actions.
**Documents visuels :** [planche de marque](brand-board.html) et [bannière du dépôt](banner.svg).

## 1. Le logo

Le logo que le site utilise partout (en-tête, pied de page, favicon) est `logo-1-sealed-link.svg` : deux maillons entrelacés, un encre, un vermillon. C'est le lien qu'on scelle, et il se reconnaît en petit comme en grand.

| Variante | Fichier | Usage |
|---|---|---|
| Lien scellé, version principale | `logo-1-sealed-link.svg` | En-tête du site, favicon, documents |
| Cachet de cire | `logo-2-wax-seal-a.svg` | Visuels ponctuels, réseaux sociaux |
| Pli éphémère | `logo-3-ephemeral-fold.svg` | Habillage, déclinaison secondaire |
| Monogramme AF | `logo-4-monogram-af.svg` | Avatars, emplacements carrés contraints |

Quelques règles simples : garder un espace libre autour du symbole (au moins la hauteur d'un maillon), ne jamais le déformer ni le tourner, ne le poser que sur fond papier ou blanc, et ne pas changer ses couleurs. En dessous de 24 px, préférer le monogramme.

## 2. Les couleurs

Toutes les couleurs du site passent par les tokens du thème, dans `src/styles/global.css`. On ne pose pas de valeur en dur dans les composants.

| Token | Hex | À quoi il sert |
|---|---|---|
| `--color-paper` | `#F7F5F0` | Fond des pages |
| `--color-surface` | `#FFFFFF` | Cartes, panneaux, zones de dépôt |
| `--color-subtle` | `#EFECE6` | Fonds secondaires, badges |
| `--color-ink` | `#141413` | Texte courant, bordures actives |
| `--color-muted` | `#5C5A55` | Texte secondaire, métadonnées |
| `--color-seal` | `#D9381E` | Le vermillon : action principale, focus, accents |
| `--color-seal-hover` | `#B82B14` | Survol des boutons, et tout texte rouge en petit corps |
| `--color-verified` | `#15803D` | Succès, lien prêt à partager |
| `--color-expiring` | `#B45309` | Avertissement d'expiration proche |
| `--color-hairline` | `#DCD7CE` | Filets et bordures de 1 px |

Le vermillon doit rester rare : un bouton, un focus, un état. Posé en grandes surfaces, il perd son effet et fatigue l'œil. Et en petit texte sur papier, le `#D9381E` n'atteint qu'environ 4,25:1, insuffisant pour le corps courant : on prend alors le `#B82B14`, qui passe le contraste AA. Pas de dégradés, pas de couleurs inventées hors de cette liste.

## 3. Les typographies

| Rôle | Police | Où elle s'utilise |
|---|---|---|
| Titres (`--font-display`) | **Bricolage Grotesque** (600 à 800) | Titres de pages et de sections |
| Texte (`--font-sans`) | **Source Sans 3** (400, 600, 700) | Corps, formulaires, boutons, navigation |
| Données (`--font-mono`) | **JetBrains Mono** | Slugs, tailles de fichiers, code, identifiants |

La chasse fixe est réservée aux données. Dès qu'un libellé, un bouton ou un titre s'y met, on redescend en Source Sans 3 ou en Bricolage. Pas de capitales suivies sur les libellés : casse phrase, toujours.

## 4. Formes et surfaces

Les cartes reposent sur une bordure d'un pixel en `--color-hairline`, avec une ombre à peine marquée. Les rayons sont de 12 px pour les cartes et panneaux, 6 px pour les contrôles, et la pilule reste réservée aux badges. Le contenu tient dans un conteneur centré de 1152 px maximum ; sur grand écran, ce sont les marges qui grandissent, pas les lignes de texte. Les icônes viennent de Lucide, avec un trait constant. Jamais d'emoji pour figurer une icône.

## 5. Le ton

L'interface parle français, en phrases courtes : déposer, sceller, lier, expirer. On dit ce que le produit fait, sans superlatifs. Les seuls chiffres affichés sont ceux du service lui-même : taille du fichier, date d'expiration, nombre de vues. Si une information est inconnue, on ne l'invente pas.

## 6. Les interactions

Le focus se voit toujours : un anneau vermillon de 2 px, décalé de 2 px, qui apparaît immédiatement. Au survol, le bouton principal passe en `--color-seal-hover`. Les états à prévoir pour chaque contrôle sont le repos, le survol, le focus, l'activation, l'état désactivé et l'erreur, annoncée avec `role="alert"`. Les zones tactiles font au moins 44 px. En `prefers-reduced-motion`, les transitions se coupent.

## 7. L'équipe

Afindrafindrao est le projet de l'équipe Afindrafindrao. Elle couvre la conception, le développement, les tests, la documentation et les présentations, du premier commit à la démonstration.
