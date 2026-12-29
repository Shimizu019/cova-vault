const groups = {
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?',
};

export type GeneratorOptions = Record<keyof typeof groups, boolean>;
export const allCharacters: GeneratorOptions = {
  uppercase: true, lowercase: true, numbers: true, symbols: true,
};

// Reject the incomplete final range so every index has equal probability.
function randomIndex(limit: number): number {
  const cutoff = 256 - (256 % limit);
  const byte = new Uint8Array(1);
  do {
    crypto.getRandomValues(byte);
  } while (byte[0] >= cutoff);
  return byte[0] % limit;
}

export function generatePassword(length: number, options = allCharacters): string {
  const selected = (Object.keys(groups) as (keyof GeneratorOptions)[])
    .filter(key => options[key])
    .map(key => groups[key]);
  if (!selected.length || !Number.isInteger(length) || length < 8 || length > 64) {
    throw new RangeError('Select a character type and a length between 8 and 64.');
  }

  const alphabet = selected.join('');
  const result = selected.map(group => group[randomIndex(group.length)]);
  while (result.length < length) result.push(alphabet[randomIndex(alphabet.length)]);
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result.join('');
}
