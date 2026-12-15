import {importMatchExport, MATCH_EXPORT_SCHEMA} from './MatchRecording.js';
import {validMatchId} from './MatchTelemetry.js';

export const MAX_MATCH_BYTES = 20_000_000;
const CATALOGUE_SCHEMA = 'tetrais-public-replay-catalog/v1';

export function validateArchiveMatch(bundle) {
  if (bundle?.schema !== MATCH_EXPORT_SCHEMA) throw Error('Choose a Match + report export.');
  const match = importMatchExport(bundle);
  if (!match.recording.players.some(player => player.actions.length)) throw Error('This match contains no playable actions.');
  return match;
}

export function videoLink(value) {
  if (!value) return '';
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('Use an HTTPS link for the video.');
  return url.href;
}

function openArchive() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('tetrais-match-archive', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('matches', {keyPath: 'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Match storage is unavailable in this browser.'));
    request.onblocked = () => reject(new Error('Close other Archive tabs and try again.'));
  });
}

async function archiveRequest(mode, operation) {
  const database = await openArchive();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction('matches', mode);
      const request = operation(transaction.objectStore('matches'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(new Error('The browser could not access match storage.'));
    });
  } finally {
    database.close();
  }
}

export const localArchiveEntries = () => archiveRequest('readonly', store => store.getAll());

export function saveArchiveMatch(bundle, {title, video}) {
  validateArchiveMatch(bundle);
  return archiveRequest('readwrite', store => store.put({
    id: bundle.matchId,
    title: title.trim().slice(0, 100),
    video: videoLink(video),
    bundle
  }));
}

async function readArchiveJson(url, byteLimit) {
  const response = await fetch(url, {redirect: 'error', cache: 'no-cache'});
  if (!response.ok || !response.body) throw Error('Archive file unavailable.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let json = '';
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) return JSON.parse(json + decoder.decode());
      bytes += value.byteLength;
      if (bytes > byteLimit) {
        await reader.cancel();
        throw Error('Archive file is larger than the supported limit.');
      }
      json += decoder.decode(value, {stream: true});
    }
  } finally {
    reader.releaseLock();
  }
}

export async function publishedArchiveEntries(base) {
  const catalogue = await readArchiveJson(new URL('catalogue.json', base), 500_000);
  if (catalogue.schema !== CATALOGUE_SCHEMA || !Array.isArray(catalogue.entries)) throw Error('Invalid archive catalogue.');
  return catalogue.entries.filter(entry => validMatchId(entry?.id));
}

export async function publishedArchiveMatch(base, entry) {
  if (!validMatchId(entry?.id)) throw Error('Invalid archive match ID.');
  const url = new URL('matches/' + entry.id + '/match.json', base);
  const bundle = await readArchiveJson(url, MAX_MATCH_BYTES);
  validateArchiveMatch(bundle);
  if (bundle.matchId !== entry.id) throw Error('The match does not match the catalogue entry.');
  return bundle;
}

export async function archiveReplay(base, id, source) {
  if (!validMatchId(id)) throw Error('Invalid archive match ID.');
  if (source === 'local') {
    const entry = await archiveRequest('readonly', store => store.get(id));
    if (!entry || entry.bundle?.matchId !== id) throw Error('This match is not saved in this browser.');
    validateArchiveMatch(entry.bundle);
    return entry.bundle;
  }
  const entry = (await publishedArchiveEntries(base)).find(match => match.id === id);
  return publishedArchiveMatch(base, entry);
}
