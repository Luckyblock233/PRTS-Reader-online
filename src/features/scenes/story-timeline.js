export const sceneBoundaries = new Set(['endofopt', 'gridbg', 'largebg', 'verticalbg', 'video']);

export function singleBranchOption(value) {
  if (typeof value !== 'string') return null;
  const options = value
    .split(';')
    .map((option) => option.trim())
    .filter(Boolean);
  return options.length === 1 ? options[0] : null;
}

export function timelineChangeAt(changes, index) {
  if (!Number.isInteger(index)) return null;
  let low = 0;
  let high = changes.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (changes[middle].index <= index) low = middle + 1;
    else high = middle;
  }
  return changes[low - 1] ?? null;
}
