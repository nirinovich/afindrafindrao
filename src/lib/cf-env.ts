export interface ShareRecord {
  id: string;
  slug: string;
  filename: string;
  content_type: string;
  size: number;
  is_zip_site: number;
  password_hash: string | null;
  manage_token_hash: string;
  expires_at: string | null;
  views: number;
  created_at: string;
  user_id?: string | null;
}

export interface UserRecord {
  id: string;
  email: string;
  password_hash: string;
  created_at: string;
  /** 'free' (default) or 'pro' — pro unlocks 30d / never expiry. */
  plan?: string;
}

export interface BundleRecord {
  id: string;
  expediteur: string;
  message: string;
  password_hash: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface BundleFileRecord {
  bundle_id: string;
  filename: string;
  size: number;
}

export interface CliTransferRecord {
  code: string;
  filename: string;
  size: number;
  content_type: string | null;
  expediteur: string | null;
  message: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface SessionRecord {
  id: string;
  user_id: string;
  expires_at: string;
  created_at: string;
}

export interface CfEnv {
  SHARES_BUCKET: {
    put(key: string, value: ArrayBuffer | Uint8Array | string, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
    get(key: string, options?: { range?: { offset?: number; length?: number; suffix?: number } }): Promise<{ body: ReadableStream | Uint8Array; size?: number; arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
    delete(keys: string | string[]): Promise<void>;
    list(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<{
      objects: Array<{ key: string }>;
      truncated?: boolean;
      cursor?: string;
    }>;
  };
  DB: {
    prepare(query: string): {
      bind(...values: unknown[]): {
        first<T = unknown>(): Promise<T | null>;
        all<T = unknown>(): Promise<{ results: T[] }>;
        run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
      };
    };
  };
  /**
   * REQUIRED in production: HMAC secret for unlock cookies.
   * Provision with `wrangler secret put SESSION_SECRET`; locally copy
   * .dev.vars.example to .dev.vars. Code must fail closed when absent.
   */
  SESSION_SECRET?: string;
}

let testEnvOverride: CfEnv | null = null;

export function setTestCfEnv(env: CfEnv | null): void {
  testEnvOverride = env;
}

export async function getCfEnv(): Promise<CfEnv> {
  if (testEnvOverride) {
    return testEnvOverride;
  }
  try {
    const cf = await import('cloudflare:workers');
    const env = cf.env as unknown as Partial<CfEnv> | undefined;
    if (env?.SHARES_BUCKET && env?.DB) {
      return env as CfEnv;
    }
  } catch {
    // Not in workerd runtime
  }
  throw new Error('Cloudflare R2 (SHARES_BUCKET) and D1 (DB) bindings are not configured.');
}
