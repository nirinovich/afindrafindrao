# Design System

## Visual World: Courier Dispatch & Sealed Parcel

- **Mode:** Persuade (`/`) & Operate (`/dashboard`, `/d/:id`)
- **Color Strategy:** Restrained archival paper + obsidian ink + vermilion dispatch seal.
- **Palette:**
  - `--bg-paper`: `#F7F5F0` (primary ground)
  - `--bg-surface`: `#FFFFFF` (elevated parcel/dropzone surface)
  - `--bg-subtle`: `#EFECE6` (secondary surface / table header)
  - `--ink-primary`: `#141413` (primary text & borders)
  - `--ink-secondary`: `#5C5A55` (metadata & captions)
  - `--accent-seal`: `#D9381E` (primary CTA, active seal, gate indicator)
  - `--accent-seal-hover`: `#B82B14`
  - `--status-verified`: `#15803D` (unlocked / active)
  - `--status-expiring`: `#B45309` (expiring soon)
  - `--border-hairline`: `#DCD7CE`
- **Typography:**
  - **Display:** `Bricolage Grotesque`, sans-serif (tight tracking `-0.025em`, balanced headings)
  - **Body:** `Source Sans 3`, system-ui, sans-serif (`15px–16px`, `1.5` line-height)
  - **Data / Slugs / Countdowns:** `JetBrains Mono`, monospace (`tabular-nums`)
- **Elevation & Geometry:**
  - Crisp `1px solid var(--border-hairline)` borders; no ghost shadows.
  - Card radii `12px`; small controls/pills `6px–9999px`.
- **Browser Surfaces:**
  - Custom `::selection` (`#D9381E` / `#FFFFFF`), `caret-color: #D9381E`, `focus-visible` 2px solid `#D9381E` outline with 2px offset.
