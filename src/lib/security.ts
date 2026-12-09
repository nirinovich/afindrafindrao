export type ExpirationPreset = '24h' | '7d' | '30d' | 'never';

const PBKDF2_ITERATIONS = 100_000;
const DEFAULT_COOKIE_SECRET = 'afindrafindrao-dev-cookie-secret';

export function calculateExpirationDate(preset: string | null | undefined): string | null {
  const norm = (preset || '7d').toLowerCase().trim();

  if (norm === 'never') {
    return null;
  }

  const now = Date.now();
  let msToAdd = 7 * 24 * 60 * 60 * 1000;

  if (norm === '24h' || norm === '1d') {
    msToAdd = 24 * 60 * 60 * 1000;
  } else if (norm === '7d') {
    msToAdd = 7 * 24 * 60 * 60 * 1000;
  } else if (norm === '30d') {
    msToAdd = 30 * 24 * 60 * 60 * 1000;
  }

  return new Date(now + msToAdd).toISOString();
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2') {
    return false;
  }
  const salt = fromHex(parts[1]);
  const expectedHex = parts[2];
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return timingSafeEqual(toHex(new Uint8Array(derived)), expectedHex);
}

export function generateToken(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashToken(token: string): Promise<string> {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(token));
  return toHex(new Uint8Array(digest));
}

async function hmacSign(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return toHex(new Uint8Array(sig));
}

export function getUnlockCookieName(shareId: string): string {
  return `af_unlock_${shareId}`;
}

export async function createUnlockCookieValue(shareId: string, secret?: string): Promise<string> {
  const key = secret || DEFAULT_COOKIE_SECRET;
  const exp = Date.now() + 24 * 60 * 60 * 1000;
  const payload = `${shareId}.${exp}`;
  const sig = await hmacSign(payload, key);
  return `${payload}.${sig}`;
}

export async function verifyUnlockCookie(
  cookieHeader: string | null,
  shareId: string,
  secret?: string
): Promise<boolean> {
  if (!cookieHeader) return false;
  const name = getUnlockCookieName(shareId);
  const match = cookieHeader
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`));
  if (!match) return false;

  const value = match.slice(name.length + 1);
  const parts = value.split('.');
  if (parts.length !== 3) return false;
  const [id, expStr, sig] = parts;
  if (id !== shareId) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;

  const key = secret || DEFAULT_COOKIE_SECRET;
  const expectedSig = await hmacSign(`${id}.${expStr}`, key);
  return timingSafeEqual(sig, expectedSig);
}
