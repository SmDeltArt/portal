// Keep generated copy names short and unique without renaming originals.
export function nextLayerName(name, items, forceNumber = false) {
  const requested = String(name || 'Layer').trim() || 'Layer';
  const names = new Set(items.map(item => String(item.name || '').trim().toLowerCase()));
  if (!forceNumber && !names.has(requested.toLowerCase())) return requested;
  const base = requested.replace(/(?:\s+n°\s*\d+|\s+copy(?:\s+\d+)?)+$/i, '').trim() || 'Layer';
  const prefix = (base + ' n°').toLowerCase();
  let highest = 1;
  for (const existing of names) {
    if (existing.startsWith(prefix)) {
      const suffix = existing.slice(prefix.length);
      if (/^\d+$/.test(suffix)) highest = Math.max(highest, Number(suffix));
    }
  }
  let number = highest + 1;
  while (names.has((base + ' n°' + number).toLowerCase())) number++;
  return base + ' n°' + number;
}
