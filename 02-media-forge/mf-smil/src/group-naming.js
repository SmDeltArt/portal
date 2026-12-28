import { nextLayerName } from './layer-naming.js';

// Short, content-based names; explicit/Library names stay untouched.
export function automaticGroupName(members, groups) {
  const names = [...new Set(members.map(layer => String(layer.name || '').trim()).filter(Boolean))];
  const short = names.slice(0, 2).map(name => name.length > 32 ? name.slice(0, 31) + '…' : name);
  const base = short.length ? short.join(' + ') + (names.length > 2 ? ' +' + (names.length - 2) + ' more' : '') : 'Group';
  return nextLayerName(base, groups);
}
