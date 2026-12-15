export const SESSION_STATES = Object.freeze([
  'idle', 'connecting', 'lobby', 'ready', 'playing', 'reconnecting', 'finished', 'closed',
]);

const TRANSITIONS = {
  idle: ['connecting', 'closed'],
  connecting: ['lobby', 'reconnecting', 'playing', 'idle', 'closed'],
  lobby: ['connecting', 'ready', 'playing', 'reconnecting', 'idle', 'closed'],
  ready: ['lobby', 'playing', 'reconnecting', 'finished', 'idle', 'closed'],
  playing: ['lobby', 'reconnecting', 'finished', 'idle', 'closed'],
  reconnecting: ['connecting', 'lobby', 'ready', 'playing', 'finished', 'idle', 'closed'],
  finished: ['connecting', 'idle', 'closed'],
  closed: ['connecting', 'lobby', 'idle'],
};

export function canTransitionSession(from, to) {
  return SESSION_STATES.includes(from) && SESSION_STATES.includes(to) &&
    (from === to || TRANSITIONS[from].includes(to));
}

export function isNewerSequence(current, incoming) {
  return Number.isSafeInteger(incoming) && incoming >= 0 && incoming > current;
}

export function formatOpponentScore(observation) {
  const score = Number.isFinite(observation?.score) ? observation.score : 0;
  return String(score) + ' pts' + (observation?.isGameOver ? ' / OUT' : '');
}

export function validRenderObservation(observation) {
  if (!observation || typeof observation !== 'object' || Array.isArray(observation) ||
      !Number.isInteger(observation.depth) || observation.depth < 1 || observation.depth > 10 ||
      !Number.isSafeInteger(observation.score) || observation.score < 0 ||
      !observation.grid || typeof observation.grid !== 'object' || Array.isArray(observation.grid) ||
      Object.keys(observation.grid).length > 2200) return false;
  const minZ = -Math.floor(observation.depth / 2);
  const validBlock = (b) => b && Number.isInteger(b.x) && b.x >= -5 && b.x <= 4 &&
    Number.isInteger(b.y) && b.y >= -11 && b.y <= 11 &&
    Number.isInteger(b.z) && b.z >= minZ && b.z < minZ + observation.depth;
  const validColor = (c) => Number.isInteger(c) && c >= 0 && c <= 0xffffff;
  for (const [key,cell] of Object.entries(observation.grid)) {
    const [x,y,z] = key.split(',').map(Number);
    if ([x,y,z].join(',') !== key || !validBlock({x,y,z}) || !cell || !validColor(cell.blockColor)) return false;
  }
  const piece = observation.currentPiece;
  if (piece !== null && (!piece || !Array.isArray(piece.blocks) || piece.blocks.length < 1 || piece.blocks.length > 6 ||
      !piece.blocks.every(validBlock) || !validColor(piece.color))) return false;
  return Array.isArray(observation.projectedPiece) && observation.projectedPiece.length <= 6 &&
    observation.projectedPiece.every(validBlock);
}
