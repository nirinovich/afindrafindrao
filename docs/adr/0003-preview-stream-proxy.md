# Edge Preview Stream Proxy for Non-Destructive In-Browser Inspection

For inspecting hosted documents (specifically PDF files and standalone HTML pages) without triggering an immediate browser download, we decided to implement an edge route `/api/preview/:id` that acts as a Preview Stream Proxy.

## Context
The upstream Cloudflare Worker backend (`afindrafindrao-api`) stores and serves assets from R2 with an immutable `Content-Disposition: attachment` response header, enforcing immediate file downloads on standard browsers. We operate under a strict constraint not to modify the existing backend.

## Decision
The frontend Astro SSR Worker uses its internal Cloudflare Service Binding (`env.BACKEND_API`) to stream the asset from the backend, overrides the response headers to `Content-Disposition: inline` and `Content-Type: application/pdf`, and proxies the stream directly to an Embedded Document Viewer (`<iframe src="/api/preview/:id">`).

## Consequences
- Enables native, high-performance in-browser PDF viewing with zero client-side library overhead (no PDF.js or Canvas rendering required).
- Preserves the unmodified stability of the existing backend Worker and R2 storage pipeline.
- Requires the frontend Worker to process the streaming subrequest, which is optimized with sub-millisecond latency via the Cloudflare Service Binding.
