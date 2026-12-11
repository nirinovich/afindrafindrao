const ADJECTIVES = [
  'amber', 'azure', 'bright', 'calm', 'clever', 'crimson', 'crisp', 'dawn',
  'eager', 'emerald', 'gentle', 'golden', 'jade', 'lunar', 'noble', 'ocean',
  'polar', 'quick', 'quiet', 'radiant', 'serene', 'silver', 'stellar', 'swift',
  'vibrant', 'warm', 'wild', 'zenith',
];

const NOUNS = [
  'breeze', 'cedar', 'cliff', 'cloud', 'comet', 'falcon', 'forest', 'glade',
  'harbor', 'island', 'meadow', 'oasis', 'peak', 'prism', 'river', 'robin',
  'sail', 'shadow', 'summit', 'tide', 'trail', 'valley', 'voyage', 'wave',
];

function randomInt(maxExclusive: number): number {
  // Rejection sampling over crypto.getRandomValues to avoid modulo bias.
  const max = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= max);
  return buf[0] % maxExclusive;
}

/** Code court alphanumérique issu de crypto.getRandomValues (bundles, transferts CLI). */
export function generateShortCode(length = 8): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < length; i++) {
    code += alphabet[randomInt(alphabet.length)];
  }
  return code;
}

export function generateRandomSlug(): string {
  const adj = ADJECTIVES[randomInt(ADJECTIVES.length)];
  const noun = NOUNS[randomInt(NOUNS.length)];
  const num = 10 + randomInt(90);
  return `${adj}-${noun}-${num}`;
}

export function sanitizeSlug(input: string, trimHyphens = true): string {
  let result = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-');

  if (trimHyphens) {
    result = result.replace(/^-|-$/g, '');
  }

  return result;
}
