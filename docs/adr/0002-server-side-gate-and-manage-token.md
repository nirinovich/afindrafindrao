# 0002: Server-Side Password Gate and Manage Token Authorization

## Status
Accepted

## Context
Password protection was previously client-side only (`data-hash` in HTML, unsalted SHA-256, and unauthenticated `/api/preview/[id]` and `/download/[id]`), allowing anyone to bypass the gate. Meanwhile, Dashboard `Delete` and `+24h` Extend only mutated `localStorage`.

## Decision
1. **Password Gate**: Hash passwords with salted PBKDF2/scrypt (never expose hashes in public responses), verify via `POST /api/unlock/[id]`, and issue a signed `HttpOnly` cookie/token checked server-side by `/d/[id]`, `/api/preview/[id]`, `/download/[id]`, and `/s/[slug]/*`.
2. **Manage Token**: Issue a per-Share `manageToken` at upload time, store it in the sender's `localStorage`, and require it for `DELETE` and `PATCH` (`+24h` extend) operations—removing the stubbed "Account & Sync" UI.

## Consequences
- "Sealed link" is enforced server-side.
- Senders can manage their Shares without creating an account, while recipients cannot delete or extend Shares they only have the view link for.
