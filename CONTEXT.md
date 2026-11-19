# Deployment Sharing

Context for deploying, hosting, and sharing static websites and standalone documents with optional security gates and lifespan controls.

## Language

**Deployment**:
A published bundle or document accessible publicly via a unique slug, containing one or more hosted assets.
_Avoid_: Upload, Transfer, Site

**Asset**:
An individual file (such as HTML, CSS, JavaScript, image, or PDF) stored within a deployment and served to visitors.
_Avoid_: File, Item, Content

**Slug**:
The unique URL path identifier designating a specific deployment under the hosting domain.
_Avoid_: Name, ID, Subdomain

**Top-Level Wrapper**:
A redundant single root folder wrapping the contents of an uploaded zip archive that is stripped to normalize root asset paths.
_Avoid_: Parent folder, root container

**Password Gate**:
A client-side or edge authentication checkpoint that requires a visitor to submit a matching passphrase before granting access to a deployment's assets.
_Avoid_: Auth, Login, Paywall

**Expiration**:
The scheduled time at which a deployment and its associated assets become inaccessible and eligible for reclamation.
_Avoid_: Timeout, TTL, Deletion window

**Recent Deployments**:
A client-side index of recently published deployments persisted in the browser's local storage for rapid retrieval.
_Avoid_: History, Archives, Past uploads
