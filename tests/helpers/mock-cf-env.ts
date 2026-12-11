import type {
  BundleFileRecord,
  BundleRecord,
  CfEnv,
  CliTransferRecord,
  SessionRecord,
  ShareRecord,
  UserRecord,
} from '../../src/lib/cf-env';

export interface MockBucketEntry {
  bytes: Uint8Array;
  contentType?: string;
}

export interface MockCfEnvHandle {
  env: CfEnv;
  bucket: Map<string, MockBucketEntry>;
  rows: Map<string, ShareRecord>;
  users: Map<string, UserRecord>;
  sessions: Map<string, SessionRecord>;
  rateLimits: Map<string, { count: number; window_start: number }>;
  bundles: Map<string, BundleRecord>;
  bundleFiles: Map<string, BundleFileRecord>;
  cliTransfers: Map<string, CliTransferRecord>;
}

export interface MockCfEnvOptions {
  /** null/'' simulates an unconfigured SESSION_SECRET. Default 'test-secret'. */
  sessionSecret?: string | null;
  /** Force R2 list pagination with this page size. Default: single page. */
  listPageSize?: number;
}

/**
 * In-memory CfEnv mock shared by the HTTP-seam tests. Unlike the original
 * substring e2e mock it enforces UNIQUE constraints (users.email,
 * shares.id/slug), supports R2 list pagination (cursor/truncated), the
 * rate_limits table, and views increments — the behaviours the audit
 * found were being masked.
 */
export function createMockCfEnvHandle(options: MockCfEnvOptions = {}): MockCfEnvHandle {
  const bucket = new Map<string, MockBucketEntry>();
  const rows = new Map<string, ShareRecord>();
  const users = new Map<string, UserRecord>();
  const sessions = new Map<string, SessionRecord>();
  const rateLimits = new Map<string, { count: number; window_start: number }>();
  const bundles = new Map<string, BundleRecord>();
  const bundleFiles = new Map<string, BundleFileRecord>();
  const cliTransfers = new Map<string, CliTransferRecord>();
  const listPageSize = options.listPageSize ?? Number.POSITIVE_INFINITY;

  const env: CfEnv = {
    SESSION_SECRET:
      options.sessionSecret === null ? undefined : (options.sessionSecret ?? 'test-secret'),
    SHARES_BUCKET: {
      async put(key, value, options_) {
        const bytes =
          value instanceof Uint8Array
            ? value
            : typeof value === 'string'
              ? new TextEncoder().encode(value)
              : new Uint8Array(value as ArrayBuffer);
        bucket.set(key, { bytes, contentType: options_?.httpMetadata?.contentType });
      },
      async get(key, options_) {
        const item = bucket.get(key);
        if (!item) return null;
        const range = options_?.range;
        let bytes = item.bytes;
        if (range) {
          if (typeof range.suffix === 'number') {
            bytes = item.bytes.slice(Math.max(0, item.bytes.length - range.suffix));
          } else {
            const offset = range.offset ?? 0;
            const length = range.length ?? item.bytes.length - offset;
            bytes = item.bytes.slice(offset, offset + length);
          }
        }
        return {
          body: bytes,
          size: bytes.length,
          async arrayBuffer() {
            return bytes.buffer.slice(
              bytes.byteOffset,
              bytes.byteOffset + bytes.byteLength
            ) as ArrayBuffer;
          },
          httpMetadata: { contentType: item.contentType },
        };
      },
      async delete(keys) {
        const arr = Array.isArray(keys) ? keys : [keys];
        for (const k of arr) bucket.delete(k);
      },
      async list(options_) {
        const prefix = options_?.prefix || '';
        // R2 lists in lexicographic key order; the cursor is the last key
        // returned, so deleting a page does not shift later pages.
        const keys = Array.from(bucket.keys())
          .filter((k) => k.startsWith(prefix))
          .sort();
        const start = options_?.cursor
          ? keys.findIndex((k) => k > (options_.cursor as string))
          : 0;
        const from = start === -1 ? keys.length : start;
        const pageSize = options_?.limit ?? listPageSize;
        const page = keys.slice(from, from + pageSize);
        const truncated = from + pageSize < keys.length;
        return {
          objects: page.map((key) => ({ key })),
          truncated,
          cursor: truncated && page.length > 0 ? page[page.length - 1] : undefined,
        };
      },
    },
    DB: {
      prepare(query: string) {
        return {
          bind(...values: unknown[]) {
            return {
              async first<T = unknown>(): Promise<T | null> {
                if (query.includes('FROM rate_limits')) {
                  const row = rateLimits.get(values[0] as string);
                  return row ? ({ ...row } as unknown as T) : null;
                }
                if (query.includes('FROM sessions s')) {
                  const sess = sessions.get(values[0] as string);
                  if (!sess) return null;
                  const user = users.get(sess.user_id);
                  if (!user) return null;
                  return {
                    id: user.id,
                    email: user.email,
                    created_at: user.created_at,
                    plan: user.plan ?? 'free',
                    expires_at: sess.expires_at,
                  } as unknown as T;
                }
                if (query.includes('FROM users WHERE email = ?')) {
                  const email = values[0] as string;
                  for (const u of users.values()) {
                    if (u.email === email) return u as unknown as T;
                  }
                  return null;
                }
                if (query.includes('FROM bundles WHERE id = ?')) {
                  const row = bundles.get(values[0] as string);
                  return row ? ({ ...row } as unknown as T) : null;
                }
                if (query.includes('FROM cli_transfers WHERE code = ?')) {
                  const row = cliTransfers.get(values[0] as string);
                  return row ? ({ ...row } as unknown as T) : null;
                }
                if (query.includes('FROM bundle_files WHERE bundle_id = ?')) {
                  const row = bundleFiles.get(`${values[0]}/${values[1]}`);
                  return row ? ({ ...row } as unknown as T) : null;
                }
                if (query.includes('WHERE id = ?')) {
                  const row = rows.get(values[0] as string);
                  return row ? (row as unknown as T) : null;
                }
                if (query.includes('WHERE slug = ?')) {
                  const slug = values[0] as string;
                  for (const r of rows.values()) {
                    if (r.slug === slug) return r as unknown as T;
                  }
                  return null;
                }
                return null;
              },
              async all<T = unknown>() {
                if (query.includes('FROM bundle_files')) {
                  const bundleId = values[0] as string;
                  return {
                    results: Array.from(bundleFiles.values()).filter(
                      (f) => f.bundle_id === bundleId
                    ) as unknown as T[],
                  };
                }
                if (query.includes('FROM bundles')) {
                  return { results: Array.from(bundles.values()) as unknown as T[] };
                }
                if (query.includes('FROM cli_transfers')) {
                  return { results: Array.from(cliTransfers.values()) as unknown as T[] };
                }
                if (query.includes('WHERE user_id = ?')) {
                  const userId = values[0] as string;
                  return {
                    results: Array.from(rows.values()).filter(
                      (r) => r.user_id === userId
                    ) as unknown as T[],
                  };
                }
                return { results: Array.from(rows.values()) as unknown as T[] };
              },
              async run() {
                if (query.startsWith('INSERT INTO rate_limits')) {
                  const [key, window_start] = values as [string, number];
                  rateLimits.set(key, { count: 1, window_start });
                } else if (query.startsWith('UPDATE rate_limits SET count')) {
                  const [count, key] = values as [number, string];
                  const row = rateLimits.get(key);
                  if (row) row.count = count;
                } else if (query.startsWith('INSERT INTO users')) {
                  const [id, email, password_hash, created_at] = values as [
                    string,
                    string,
                    string,
                    string,
                  ];
                  for (const u of users.values()) {
                    if (u.email === email) {
                      throw new Error('UNIQUE constraint failed: users.email');
                    }
                  }
                  users.set(id, { id, email, password_hash, created_at });
                } else if (query.startsWith('INSERT INTO sessions')) {
                  const [id, user_id, expires_at, created_at] = values as [
                    string,
                    string,
                    string,
                    string,
                  ];
                  sessions.set(id, { id, user_id, expires_at, created_at });
                } else if (query.startsWith('DELETE FROM sessions')) {
                  const [id] = values as [string];
                  sessions.delete(id);
                } else if (query.startsWith('INSERT INTO shares')) {
                  const [
                    id,
                    slug,
                    filename,
                    content_type,
                    size,
                    is_zip_site,
                    password_hash,
                    manage_token_hash,
                    expires_at,
                    created_at,
                    user_id,
                  ] = values as [
                    string,
                    string,
                    string,
                    string,
                    number,
                    number,
                    string | null,
                    string,
                    string | null,
                    string,
                    string | null,
                  ];
                  if (rows.has(id)) throw new Error('UNIQUE constraint failed: shares.id');
                  for (const r of rows.values()) {
                    if (r.slug === slug) {
                      throw new Error('UNIQUE constraint failed: shares.slug');
                    }
                  }
                  rows.set(id, {
                    id,
                    slug,
                    filename,
                    content_type,
                    size,
                    is_zip_site,
                    password_hash,
                    manage_token_hash,
                    expires_at,
                    views: 0,
                    created_at,
                    user_id: user_id ?? null,
                  });
                } else if (query.startsWith('UPDATE shares SET views = views + 1')) {
                  const [id] = values as [string];
                  const row = rows.get(id);
                  if (row) row.views += 1;
                } else if (query.startsWith('UPDATE shares SET expires_at')) {
                  const [expires_at, id] = values as [string, string];
                  const row = rows.get(id);
                  if (row) row.expires_at = expires_at;
                } else if (query.startsWith('DELETE FROM shares')) {
                  const [id] = values as [string];
                  rows.delete(id);
                } else if (query.startsWith('INSERT INTO bundles')) {
                  const [id, expediteur, message, password_hash, expires_at, created_at] = values as [
                    string,
                    string,
                    string,
                    string | null,
                    string | null,
                    string,
                  ];
                  if (bundles.has(id)) throw new Error('UNIQUE constraint failed: bundles.id');
                  bundles.set(id, { id, expediteur, message, password_hash, expires_at, created_at });
                } else if (query.startsWith('INSERT INTO bundle_files')) {
                  const [bundle_id, filename, size] = values as [string, string, number];
                  bundleFiles.set(`${bundle_id}/${filename}`, { bundle_id, filename, size });
                } else if (query.startsWith('INSERT INTO cli_transfers')) {
                  const [code, filename, size, content_type, expediteur, message, expires_at, created_at] =
                    values as [string, string, number, string | null, string | null, string | null, string | null, string];
                  if (cliTransfers.has(code)) throw new Error('UNIQUE constraint failed: cli_transfers.code');
                  cliTransfers.set(code, {
                    code,
                    filename,
                    size,
                    content_type,
                    expediteur,
                    message,
                    expires_at,
                    created_at,
                  });
                } else if (query.startsWith('DELETE FROM bundle_files')) {
                  const [bundleId] = values as [string];
                  for (const k of Array.from(bundleFiles.keys())) {
                    if (k.startsWith(`${bundleId}/`)) bundleFiles.delete(k);
                  }
                } else if (query.startsWith('DELETE FROM bundles')) {
                  const [id] = values as [string];
                  bundles.delete(id);
                } else if (query.startsWith('DELETE FROM cli_transfers')) {
                  const [code] = values as [string];
                  cliTransfers.delete(code);
                }
                return { success: true };
              },
            };
          },
        };
      },
    },
  };

  return { env, bucket, rows, users, sessions, rateLimits, bundles, bundleFiles, cliTransfers };
}
