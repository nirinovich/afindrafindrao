# 0001: Consolidate Storage on Native Cloudflare R2 and D1

## Status
Accepted

## Context
Previously, the Astro SSR Worker proxied uploads and metadata to an external Worker (`afindrafindrao-api`) with no local R2/D1 bindings. This caused silent upload failures, O(N) `/files` scans, missing `/s/[slug]` static site serving, and unauthenticated metadata leaks.

## Decision
Consolidate all storage and metadata into this repository's Cloudflare Worker using:
- **Cloudflare R2** for raw file bytes and extracted `.zip` static site entries.
- **Cloudflare D1** (SQLite) for Share metadata, unique slug resolution, expiration timestamps, and view/download counters.

## Consequences
- Single deployable Worker with full control over `/api/deploy`, `/api/preview/[id]`, `/download/[id]`, `/s/[slug]/*`, and `/d/[id]`.
- Requires configuring `R2` and `D1` bindings in `wrangler.jsonc` and running D1 schema migrations.
