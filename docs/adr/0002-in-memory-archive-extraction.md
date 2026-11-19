# In-Memory Archive Extraction and Normalization

For processing uploaded archives prior to R2 storage, we decided to perform in-memory decompression using `fflate` and normalize paths by stripping top-level wrapper folders.

Processing in memory on Cloudflare Workers eliminates the need for persistent staging disks or external processing workers, maintaining sub-second deployment times. To safeguard the 128MB Worker memory ceiling, uploads are strictly capped at 25MB. Top-level wrapper folders created by OS compression utilities (e.g., macOS archiving a folder into `folder/index.html`) are automatically detected and flattened to guarantee that `index.html` resolves at `/s/[slug]/`.
