# Use Vanilla TypeScript for Dashboard Interactivity

For the front-page drag-and-drop dashboard in Astro SSR, we decided to implement the reactive state machine and file handling in native vanilla TypeScript within Astro `<script>` tags rather than bringing in a component framework (such as React, Preact, or Svelte).

This keeps the Cloudflare Worker bundle lightweight, avoids hydration overhead, provides native control over Drag-and-Drop and XHR upload progress events, and ensures instant time-to-interactive.
