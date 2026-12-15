export const RESULT_SCHEMA = 'tetrais-result/v1';
export const RESULT_STORAGE_KEY = 'tetrais_local_results_v1';
export const ONLINE_SAVE_REASON = 'Online saving unavailable: no authoritative validation and authenticated result receipt/readback service is operational. Local results are UNVERIFIED CASUAL, never ranked.';
const modes = ['solo', 'campaign', 'human-1x1', 'human-1xai'];
const integer = value => Number.isSafeInteger(value) && value >= 0;
// Local storage is editable too: re-project it before display/export or deduplication.
export function projectLocalResult(value) {
  try {
    if (value?.schema !== RESULT_SCHEMA || !['waiting','completed','disconnected','forfeit','stopped'].includes(value.status)) return null;
    const record = new LocalResult(value);
    for (const player of value.players) {
      if (player.finished) record.finish(player.id,player);
      else record.observe(player.id,player);
    }
    if (value.status !== 'waiting' && value.status !== 'completed') record.interrupt(value.status);
    if (record.data.status !== value.status) return null;
    record.data.savedAt = integer(value.savedAt) ? value.savedAt : null;
    return record.data;
  } catch { return null; }
}
export const newResultId = () => globalThis.crypto?.randomUUID?.() || 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);

// Client observations are evidence only for a local casual record, not verification.
export class LocalResult {
  constructor({ matchId = newResultId(), mode = 'solo', transport = 'local', depth, difficulty = 'easy', players, campaign = false }) {
    if (!modes.includes(mode) || !['local','websim','vercel'].includes(transport) ||
        typeof matchId !== 'string' || !matchId.length || matchId.length > 200 ||
        !Number.isInteger(depth) || depth < 1 || depth > 10 || !['easy','medium','hard'].includes(difficulty) ||
        !Array.isArray(players) || players.length !== (['solo','campaign'].includes(mode) ? 1 : 2) ||
        new Set(players.map(p=>p.id)).size !== players.length || players.some(p=>typeof p.id !== 'string' || !p.id.length || p.id.length > 128)) throw new TypeError('Invalid local result context');
    this.data = { schema:RESULT_SCHEMA, matchId, mode, transport, rulesVersion:'tetrais-3d-rules-v8', depth, difficulty, campaign:mode === 'campaign' || campaign === true,
      finalRevision:1, idempotencyKey:matchId+':'+mode+':1', players:players.map(p=>({id:p.id, name:String(p.name || 'Player').slice(0,64), kind:p.kind === 'ai' ? 'ai' : 'human', score:null, durationMs:null, aiAssisted:false, finished:false})),
      durationMs:0, aiAssisted:false, verificationStatus:'unverified-casual', status:'waiting', outcome:null, savedAt:null };
  }

  observe(playerId, {score, durationMs, aiAssisted = false}) {
    if (this.data.status !== 'waiting') return;
    const player = this.data.players.find(p=>p.id === playerId);
    if (!player || player.finished || !integer(score) || !integer(durationMs)) return;
    Object.assign(player,{score,durationMs,aiAssisted:player.aiAssisted || aiAssisted === true});
    this.data.aiAssisted ||= player.aiAssisted;
    this.data.durationMs = Math.max(this.data.durationMs,durationMs);
  }

  finish(playerId, {score, durationMs, aiAssisted = false}) {
    if (this.data.status !== 'waiting') return false;
    const player = this.data.players.find(p=>p.id === playerId);
    if (!player || player.finished || !integer(score) || !integer(durationMs) || typeof aiAssisted !== 'boolean') return false;
    aiAssisted ||= player.aiAssisted;
    Object.assign(player,{score,durationMs,aiAssisted,finished:true});
    this.data.aiAssisted ||= aiAssisted;
    this.data.durationMs = Math.max(this.data.durationMs,durationMs);
    if (this.data.players.every(p=>p.finished)) {
      this.data.status = 'completed';
      const best = Math.max(...this.data.players.map(p=>p.score));
      const winners = this.data.players.filter(p=>p.score === best);
      this.data.outcome = winners.length > 1 ? 'tie' : winners[0].id;
    }
    return true;
  }

  interrupt(status = 'disconnected') {
    if (this.data.status !== 'waiting' || !['disconnected','forfeit','stopped'].includes(status)) return false;
    this.data.status = status;
    this.data.outcome = null; // A disconnect is not proof of a completed match or a winner.
    return true;
  }

  save(storage = globalThis.localStorage) {
    // An allowlisted projection: never retain chat, observations, prompts or credentials.
    const result = JSON.parse(JSON.stringify(this.data));
    try {
      const raw = storage.getItem(RESULT_STORAGE_KEY) || '[]';
      if (raw.length > 512000) throw Error('Local results storage is too large');
      const entries = JSON.parse(raw);
      if (!Array.isArray(entries)) throw Error('Local results storage is invalid');
      const safeEntries = entries.map(projectLocalResult).filter(Boolean);
      const existing = safeEntries.find(entry=>entry.idempotencyKey === result.idempotencyKey);
      if (existing && existing.status !== 'waiting') return {result:existing,saved:true};
      result.savedAt = Date.now();
      const retained = safeEntries.filter(entry=>entry.idempotencyKey !== result.idempotencyKey).slice(-49);
      storage.setItem(RESULT_STORAGE_KEY,JSON.stringify([...retained,result]));
      this.data.savedAt = result.savedAt;
      return {result,saved:true};
    } catch {
      return {result,saved:false};
    }
  }
}
