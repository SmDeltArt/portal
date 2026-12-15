export function immutable(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(immutable);
    Object.freeze(value);
  }
  return value;
}

export function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
}

// Diagnostic replay checksum, not a signature or proof of ranked play.
export function replayHash(value) {
  let hash = 2166136261;
  const projection=value?.schema==='tetrais-arena-replay/v1'?Object.fromEntries(Object.entries(value).filter(([key])=>!['matchId','execution'].includes(key))):value;
  for (const character of canonical(projection)) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export class ArenaEventLog {
  #events = [];
  append(type, data = {}) {
    this.#events.push(immutable(structuredClone({ index: this.#events.length, type, ...data })));
  }
  snapshot() { return Object.freeze([...this.#events]); }
}
