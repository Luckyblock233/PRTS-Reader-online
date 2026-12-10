export function normalizeCharacterName(label) {
  return label
    .trim()
    .replace(/^“([^”]+)”$/, '$1')
    .trim();
}

export function parseCharacterNames(source) {
  const names = new Map();
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('##')) continue;
    const enabled = !line.startsWith('#');
    const name = normalizeCharacterName((enabled ? line : line.slice(1)).replace(/\s+#.*$/, ''));
    if (name && names.get(name) !== false) names.set(name, enabled);
  }
  return names;
}

export function characterNamesAppendix(source, speakers) {
  const existing = parseCharacterNames(source);
  const additions = new Set();
  for (const label of speakers) {
    const name = normalizeCharacterName(label);
    if (!existing.has(name) && /\p{L}/u.test(name) && !/[&#\r\n]/.test(name)) additions.add(name);
  }
  if (!additions.size) return '';
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const prefix = source && !source.endsWith('\n') ? newline : '';
  return prefix + [...additions].sort().join(newline) + newline;
}
