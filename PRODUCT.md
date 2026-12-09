# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

General users needing fast, ephemeral file and static site drops—sharing standalone PDFs or static web bundles via a direct link without requiring accounts or logins, with optional lightweight accounts (GitHub/Google OAuth or Magic Link email) to claim and manage Deployments in `/dashboard`.

## Product Purpose

Afindrafindrao is a serverless deployment platform for static sites and standalone PDF documents built with Astro (SSR), TailwindCSS, and Cloudflare Workers/R2. It enables anyone to publish a Deployment and share it via a unique Slug, with optional Password Gate protection and Expiration controls.

## Positioning

Combines fast, zero-account ephemeral drops with safe, gate-first inline previews: visitors can inspect PDF and HTML assets in an Embedded Document Viewer at `/d/:id` before deciding to download, while Password Gate deployments keep asset streaming viewports and download triggers unrendered until passphrase verification succeeds.

## Operating Context

- **Publishing:** Users upload static site bundles (with Top-Level Wrapper normalization) or standalone PDFs to receive a shareable Slug, QR code, and Recent Deployments entry in local storage.
- **Inspecting & Downloading:** Visitors open `/d/:id` (Deployment Preview) to examine asset metadata and view PDFs/HTML inline via the Preview Stream Proxy (`/api/preview/:id`), or download after passing any Password Gate.
- **Expiration:** Deployments can be configured with an Expiration window, after which they return `410` and become inaccessible.

## Capabilities and Constraints

- **Domain Terminology:** Must preserve exact domain terms from `CONTEXT.md` (Deployment, Asset, Slug, Deployment Preview, Embedded Document Viewer, Preview Stream Proxy, Top-Level Wrapper, Password Gate, Gate-First Unlocking, Expiration, Recent Deployments).
- **Gate-First Unlocking:** Asset streaming viewports and download triggers must remain unrendered in the DOM until passphrase verification succeeds.
- **Platform & Runtime:** Astro SSR on Cloudflare Workers with R2 storage; avoid deprecated `Astro.locals.runtime.env` patterns.

## Brand Commitments

- **Name:** Afindrafindrao

## Product Principles

1. **Zero-Friction Drops:** Publishing and sharing a Deployment should require no account or setup.
2. **Inspect Before Downloading:** Format-adaptive inline previews let visitors verify content safely before downloading.
3. **Gate-First Security:** Protected Deployments never expose or stream Assets prior to passphrase verification.
4. **Clean Domain Language:** UI copy and code adhere to the canonical vocabulary in `CONTEXT.md`.
