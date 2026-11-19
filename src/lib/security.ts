export type ExpirationPreset = '24h' | '7d' | '30d' | 'never';

export function calculateExpirationDate(preset: string | null | undefined): string | null {
  const norm = (preset || '7d').toLowerCase().trim();

  if (norm === 'never') {
    return null;
  }

  const now = Date.now();
  let msToAdd = 7 * 24 * 60 * 60 * 1000; // default 7 days

  if (norm === '24h' || norm === '1d') {
    msToAdd = 24 * 60 * 60 * 1000;
  } else if (norm === '7d') {
    msToAdd = 7 * 24 * 60 * 60 * 1000;
  } else if (norm === '30d') {
    msToAdd = 30 * 24 * 60 * 60 * 1000;
  }

  return new Date(now + msToAdd).toISOString();
}

export async function hashPassword(password: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
