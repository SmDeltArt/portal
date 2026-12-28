import { importMatchExport, MATCH_EXPORT_SCHEMA } from './MatchRecording.js';
import { RACE_REPLAY_VERSION } from './RaceReplay.js';
import { panisMilestone } from './panis-rewards.js';

const DB_NAME = 'tetrais-arena-played-games';
const STORE = 'matches';
export const PLAYED_GAMES_UPDATED = 'tetrais-played-games-updated';

function openArchive() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: 'matchId' });
      store.createIndex('victory', 'victory');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function preparePlayedGame(input, source, now = new Date().toISOString()) {
  const { recording, report } = importMatchExport(input);
  if (recording.schema !== RACE_REPLAY_VERSION || report.outcome.status !== 'completed') return null;
  const { matchId, outcome, statistics } = report;
  const winner = statistics.players.find(player => player.id === outcome.winner);
  const date = [report.execution?.endedAtUtc, input.exportedAtUtc, now].find(value => typeof value === 'string' && Number.isFinite(Date.parse(value)));
  const challenge = recording.challenge;
  return {
    matchId, date: new Date(date).toISOString(), source, winner: outcome.winner,
    challenge: (challenge.mode === 'fixed-placement' ? challenge.piecesPerAgent + ' placements' : 'Race to ' + recording.target)
      + ' · ' + challenge.difficulty + ' · Depth ' + challenge.depth,
    players: statistics.players,
    ...(source === 'played' && winner ? { victory: JSON.stringify(winner.provider === 'human' ? ['human'] : [winner.provider, winner.model]) } : {}),
    bundle: { schema: MATCH_EXPORT_SCHEMA, matchId, exportedAtUtc: input.schema === MATCH_EXPORT_SCHEMA ? input.exportedAtUtc : now, recording, report }
  };
}

async function transaction(mode, run) {
  const db = await openArchive();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || Error('Played Games storage was interrupted.'));
      run(tx.objectStore(STORE), value => { result = value; });
    });
  } finally { db.close(); }
}

export async function archivePlayedGame(input, { playedHere = false, rewardsEnabled = false } = {}) {
  const entry = preparePlayedGame(input, playedHere ? 'played' : 'imported');
  if (!entry) return null;
  const saved = await transaction('readwrite', (store, done) => {
    const existing = store.get(entry.matchId);
    existing.onsuccess = () => {
      if (existing.result) { done({ inserted: false, entry: existing.result }); return; }
      const insert = () => { store.add(entry); done({ inserted: true, entry }); };
      if (!entry.victory || !rewardsEnabled) { delete entry.victory; insert(); return; }
      const victories = store.index('victory').count(entry.victory);
      victories.onsuccess = () => {
        entry.wins = victories.result + 1;
        entry.reward = panisMilestone(entry.wins);
        insert();
      };
    };
  });
  if (saved.inserted) {
    window.dispatchEvent(new Event(PLAYED_GAMES_UPDATED));
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(DB_NAME);
      channel.postMessage(entry.matchId);
      channel.close();
    }
  }
  return saved;
}

export function listPlayedGames() {
  return transaction('readonly', (store, done) => {
    const request = store.getAll();
    request.onsuccess = () => done(request.result);
  });
}

export function watchPlayedGames(refresh) {
  window.addEventListener(PLAYED_GAMES_UPDATED, refresh);
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(DB_NAME) : null;
  if (channel) channel.onmessage = refresh;
  return () => {
    window.removeEventListener(PLAYED_GAMES_UPDATED, refresh);
    channel?.close();
  };
}

const sortValue = {
  date: entry => Date.parse(entry.date),
  score: entry => Math.max(...entry.players.map(player => player.score)),
  model: entry => entry.players.map(player => player.model).join(' / '),
  challenge: entry => entry.challenge,
  reward: entry => entry.reward || 0
};
export function sortPlayedGames(entries, field) {
  const value = sortValue[field] || sortValue.date;
  return [...entries].sort((a, b) => {
    const x = value(a), y = value(b);
    return (typeof x === 'number' ? y - x : x.localeCompare(y, undefined, { numeric: true }))
      || sortValue.date(b) - sortValue.date(a) || a.matchId.localeCompare(b.matchId);
  });
}
