# Charte graphique — Afindrafindrao

**Baseline :** « Liens scellés et éphémères »
**Univers :** *Courier Dispatch & Sealed Parcel* — papier d'archive, encre noire, cire vermillon.
**Planche visuelle :** [brand-board.html](brand-board.html) · **Bannière du dépôt :** [banner.svg](banner.svg)

## 1. Logo

Quatre propositions existent dans `public/logos/` ; la version retenue pour le produit est
**logo-1-sealed-link.svg** (utilisée en en-tête, pied de page et favicon) : deux maillons
entrelacés, l'un encre, l'autre vermillon — le lien scellé.

| Variante | Fichier | Usage |
|---|---|---|
| Lien scellé (principal) | `logo-1-sealed-link.svg` | En-tête du site, favicon, documents |
| Cachet de cire | `logo-2-wax-seal-a.svg` | Média ponctuel, réseaux sociaux |
| Pli éphémère | `logo-3-ephemeral-fold.svg` | Habillage, déclinaison secondaire |
| Monogramme AF | `logo-4-monogram-af.svg` | Avatar, usages carrés contraints |

Règles : zone de protection = hauteur d'un maillon de chaque côté ; taille minimale 24 px en
numérique ; fond papier ou blanc uniquement ; jamais de déformation, rotation, recoloration
hors palette, ni ajout d'ombre.

## 2. Couleurs

Tokens du thème (`src/styles/global.css`, section `@theme`) — toute couleur passe par un token :

| Token | Hex | Rôle |
|---|---|---|
| `--color-paper` | `#F7F5F0` | Fond principal (papier) |
| `--color-surface` | `#FFFFFF` | Cartes, panneaux, zones de dépôt |
| `--color-subtle` | `#EFECE6` | Fonds secondaires, badges |
| `--color-ink` | `#141413` | Texte principal, bordures actives |
| `--color-muted` | `#5C5A55` | Texte secondaire, métadonnées |
| `--color-seal` | `#D9381E` | Vermillon : accent, action principale, focus |
| `--color-seal-hover` | `#B82B14` | Survol du vermillon ; **texte rouge sur papier** (contraste AA) |
| `--color-verified` | `#15803D` | Statut « lien prêt », états de succès |
| `--color-expiring` | `#B45309` | Avertissement d'expiration proche |
| `--color-hairline` | `#DCD7CE` | Filets et bordures 1 px |

Règles : vermillon réservé à l'action primaire, au focus et aux états ; éviter les grandes
surfaces rouges. Petit texte rouge toujours en `--color-seal-hover` (le `#D9381E` n'atteint que
≈4,25:1 sur papier, insuffisant en petit corps). Aucun dégradé violet-bleu, aucune couleur hors
tokens.

## 3. Typographies

| Rôle | Police | Usage |
|---|---|---|
| Titres (`--font-display`) | **Bricolage Grotesque** 600–800 | Titres de pages et de sections uniquement |
| Texte (`--font-sans`) | **Source Sans 3** 400/600/700 | Corps, formulaires, boutons, navigation |
| Données (`--font-mono`) | **JetBrains Mono** | Slugs, tailles, code, identifiants — jamais pour les libellés |

Interdits : libellés en capitales suivies ; plus de trois graisses en texte courant ; mono sur
les boutons ou les libellés de champs.

## 4. Formes et surfaces

- Bordures 1 px `--color-hairline` ; ombres quasi nulles (« pas de fantôme »), `shadow-xs` maximum sur les cartes d'action.
- Rayons : 12 px pour les cartes et panneaux, 6 px pour les contrôles, pilules réservées aux badges.
- Conteneur principal centré (`max-w-6xl`), gouttières croissantes sur grand écran.
- Icônes Lucide, trait uniforme, jamais d'emoji comme icône.

## 5. Ton et écriture

Français, phrases courtes et directes, casse phrase (première lettre capitale, libellés compris).
L'interface parle d'expédition : *déposer, sceller, lier, expirer*. Pas de superlatifs marketing
non prouvés ; les métriques affichées sont celles du produit (taille, expiration mesurée).

## 6. Interactions

- Focus visible : anneau 2 px vermillon décalé de 2 px, instantané.
- Survol de l'action primaire : `--color-seal-hover` ; activation : compression légère (`scale .98`), désactivée en `prefers-reduced-motion`.
- États par défaut à prévoir pour tout contrôle : repos, survol, focus, actif, désactivé (opacité .6), erreur annoncée (`role="alert"`).
- Cibles tactiles ≥ 44 px.

## 7. Équipe (présentation)

| Membre | Rôle | Contact |
|---|---|---|
| [Nom Prénom] | Backend / infrastructure Cloudflare | [à compléter] |
| [Nom Prénom] | Frontend / UX / branding | [à compléter] |
| [Nom Prénom] | Tests / documentation / veille | [à compléter] |

*Photo de classe et coordonnées à ajouter par l'équipe.*
