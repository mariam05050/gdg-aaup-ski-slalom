export function cleanPlayerName(value) {
  return value.normalize('NFC').trim().replace(/\s+/gu, ' ');
}

export function validatePlayerName(value) {
  const name = cleanPlayerName(value);
  if (!name) return { name, error: 'Enter your name to continue.' };
  if ([...name].length > 30) return { name, error: 'Use 30 characters or fewer.' };
  if (/\p{Cc}/u.test(name)) return { name, error: 'Use visible characters in your name.' };
  return { name, error: '' };
}
