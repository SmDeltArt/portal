import { DEFAULT_VISUAL_MATCH_SECONDS, MAX_VISUAL_MATCH_SECONDS } from '../../src/arena/competition-contract.js';
export const SETTINGS_KEY = 'tetrais:ai-arena:text-settings:v4';
export const SETTINGS_SCHEMA = 'tetrais-ai-arena-settings/v4';
const number = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.max(min,Math.min(max,Math.floor(Number(value)))) : fallback;
export function immutableConfiguration(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(immutableConfiguration); Object.freeze(value); }
  return value;
}
// Explicit projection keeps credentials and arbitrary imported fields out of storage/exports.
export function normalizeSettings(input = {}) {
  const settings = {};
  for (const side of ['A','B']) {
    const p = input[side] || {};
    settings[side] = {
      provider: /^[a-z0-9-]{1,40}$/.test(p.provider || '') ? p.provider : side === 'A' ? 'openai' : 'moonshot',
      model: /^[a-zA-Z0-9_.:/@+\-]{1,130}$/.test(p.model || '') ? p.model : side === 'A' ? 'gpt-5-mini' : 'kimi-k3.1-pro',
      timeout: number(p.timeout,1,120,60), tokens:number(p.tokens,128,4096,2048),
      // Retain v4 advisory dollar values without claiming billing enforcement.
      budget: Math.max(0, Math.min(1000, Number(p.budget) || 0)),
    };
  }
  settings.challenge = ['tactical','blitz','race-1000','fixed-placement'].includes(input.challenge) ? input.challenge : 'race-1000';
  settings.depth = number(input.depth,1,10,4);
  settings.targetScore = number(input.targetScore,100,100000,1000);
  settings.targetScore = Math.round(settings.targetScore/100)*100;
  settings.difficulty = ['easy','medium','hard'].includes(input.difficulty) ? input.difficulty : 'easy';
  settings.pieces = number(input.pieces,1,settings.challenge === 'fixed-placement' ? 25 : 500,settings.challenge === 'fixed-placement' ? 12 : 200);
  settings.seed = /^[A-Za-z0-9_-]{1,60}$/.test(input.seed || '') ? input.seed : 'A0-261026-01';
  settings.activeModel = input.activeModel === 'B' ? 'B' : 'A';
  settings.authMode = 'byok'; // Migrate both v4 authorization modes to the same user-key mechanism.
  const e = input.execution || {};
  settings.execution = { maxRequests:number(e.maxRequests,2,1000,Math.min(1000,settings.pieces*2)),
    tokenAllowance:number(e.tokenAllowance,1000,1000000,100000), totalTimeoutSeconds:number(e.totalTimeoutSeconds,1,MAX_VISUAL_MATCH_SECONDS,DEFAULT_VISUAL_MATCH_SECONDS) };
  const session=input.session||{};
  settings.session={durationSeconds:number(session.durationSeconds,60,3600,1800),maxRequests:number(session.maxRequests,2,10000,1000),tokenAllowance:number(session.tokenAllowance,1000,10000000,1000000),requestsPerMinute:number(session.requestsPerMinute,1,120,30)};
  return immutableConfiguration(settings);
}
export function readSettings(storage = localStorage) {
  for (const [key,schema] of [[SETTINGS_KEY,SETTINGS_SCHEMA],['tetrais:ai-arena:text-settings:v3','tetrais-ai-arena-settings/v3']]) {
    try { const value = JSON.parse(storage.getItem(key) || 'null'); if (value?.schema === schema) return normalizeSettings(value.settings); } catch { /* safe defaults */ }
  }
  return normalizeSettings();
}
export function saveConfiguration(input, storage = localStorage) {
  const settings = normalizeSettings(input);
  storage.setItem(SETTINGS_KEY,JSON.stringify({schema:SETTINGS_SCHEMA,settings}));
  return settings;
}
export function matchModeLabel(mode, players = []) {
  if (mode === 'replay') return 'Replay · unranked';
  if (mode !== 'live') return 'Local practice · unranked';
  const cloud = players.some(({provider}) => ['openai','moonshot','ollama-cloud'].includes(provider));
  const local = players.some(({provider}) => provider === 'ollama');
  if (cloud && local) return 'Cloud + local AI · unranked';
  if (cloud) return 'Cloud AI · unranked';
  if (local) return 'Local AI · unranked';
  return 'Live · unranked';
}
export function snapshotMatch(input, mode = 'battle') {
  const settings = normalizeSettings(input);
  const sides = mode === 'pilot' ? [settings.activeModel] : mode === 'human' ? [settings.activeModel] : ['A','B'];
  const players = sides.map(side => ({ sourceSide:side, provider:settings[side].provider,model:settings[side].model,timeoutMs:settings[side].timeout*1000,maxTokens:settings[side].tokens }));
  if (mode === 'human') players.unshift({provider:'human',model:'human-controls'});
  return immutableConfiguration({settings, players, seed:settings.seed,depth:settings.depth,pieces:settings.pieces,
    targetScore:settings.targetScore,difficulty:settings.difficulty,
    mode:settings.challenge === 'fixed-placement' ? 'fixed-placement' : 'race-1000',
    timeLimitMs:settings.execution.totalTimeoutSeconds*1000,
    decisionDeadlineMs:Math.max(...players.map(p=>p.timeoutMs || 0)) });
}
