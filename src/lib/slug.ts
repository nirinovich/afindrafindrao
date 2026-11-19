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

export function generateRandomSlug(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const num = Math.floor(10 + Math.random() * 90);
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
