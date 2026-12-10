# Afindrafindrao — Domain Glossary

## Core Concepts

### Share (Partage)
An ephemeral, link-accessible resource uploaded by a sender—either an interactive web prototype (`.zip` / `.html`), a document (`.pdf`, image, text), or a general file—with an optional expiration and password gate.

### Preview (Aperçu)
Non-destructive, in-browser inspection of a Share's contents without saving the file. Distinct from Download (saving the file) and from opening a Share in a new tab: where a kind cannot be rendered inline, Preview falls back to those rather than showing a blank or blocked page.

### Slug
A human-readable URL identifier for a Share (e.g. `/s/<slug>/` or `/d/<id>`), unique across active Shares.

### Password Gate (Verrou par mot de passe)
An optional access control on a Share requiring the recipient to enter the shared secret before viewing or downloading its contents.

### Expiration
The time-to-live (`24h`, `7d`, `30d`, or `never`) after which a Share is no longer accessible and its assets are purged.

### Manage Token (Jeton de gestion)
A secret capability token issued to the sender at upload time, authorizing them to extend (`+24h`) or delete the Share from their local dashboard without requiring an account.

### Sealed Link (Lien scellé)
A Share URL protected by a Password Gate and/or Expiration.
