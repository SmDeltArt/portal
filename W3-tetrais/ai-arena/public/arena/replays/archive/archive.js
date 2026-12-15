import {
  MAX_MATCH_BYTES, localArchiveEntries, publishedArchiveEntries, publishedArchiveMatch,
  saveArchiveMatch, validateArchiveMatch, videoLink
} from '../../../src/arena/MatchArchive.js';
import {renderBonusReward} from '../../../src/ui/bonus-badge.js';

const base = new URL('./', location.href);
const gallery = document.querySelector('#gallery');
const status = document.querySelector('#status');
const sort = document.querySelector('#sort');
const format = document.querySelector('#format');
const form = document.querySelector('#match-import');
const template = document.querySelector('#match-card');
const matches = new Map();
const numbers = new Intl.NumberFormat();
const dates = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium'});

function normalize(entry, source) {
  const {recording, report} = validateArchiveMatch(entry.bundle);
  const challenge = recording.challenge;
  const players = report.statistics.players;
  const result = report.outcome;
  const isRace = challenge.mode === 'race-1000' || challenge.mode === 'race-target';
  const event = isRace ? 'Race to ' + numbers.format(recording.target || 1000)
    : challenge.mode === 'fixed-placement' ? 'Fixed placement' : 'Tactical Arena';
  const formatLabel = [event, 'Depth ' + challenge.depth, challenge.rulesVersion || report.rulesVersion].join(' · ');
  const reward = players.flatMap((player, side) => player.bonusAchievements.map(item => ({...item, side})))
    .reduce((best, item) =>
      item.multiplier > best.multiplier || (item.multiplier === best.multiplier && item.points > best.points) ? item : best,
    {multiplier: 0, points: 0});
  const rewardPoint = players[reward.side]?.scoreProgression.find(point =>
    point.placement === reward.placement && point.round === reward.round && point.points === reward.points);
  let video = '';
  try { video = videoLink(entry.video); } catch { /* Invalid optional metadata leaves the replay available. */ }
  return {
    id: report.matchId,
    source,
    title: entry.title?.trim() || (recording.players.map(player => player.displayName || player.model).join(' vs ')),
    players: recording.players.map(player => player.displayName || player.model),
    format: formatLabel,
    date: Date.parse(recording.execution?.startedAtUtc || entry.bundle.exportedAtUtc),
    score: Math.max(...players.map(player => player.score)),
    reward,
    rewardPoint,
    result: result.winner === 'draw' ? 'Draw' : result.winner ? result.winner + ' wins' : 'No winner',
    progression: players.map(player => player.scoreProgression),
    video,
    sample: entry.sample === true
  };
}

function drawScores(canvas, match) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const {width, height} = canvas;
  const left = 24, right = width - 24, top = 40, bottom = height - 23;
  const palette = ['#55dce9', '#c5f988'];
  ctx.fillStyle = '#0c1a2a';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#24445a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = left; x <= right; x += 37) {
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
  }
  for (let y = top; y <= bottom; y += 23) {
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
  }
  ctx.stroke();
  const duration = match.progression.reduce((max, track) => Math.max(max, track.at(-1)?.simulationMs || 0), 1);
  match.progression.forEach((track, i) => {
    ctx.beginPath();
    ctx.strokeStyle = palette[i];
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    let previousY = bottom;
    ctx.moveTo(left, previousY);
    for (const point of track) {
      const x = left + (right - left) * point.simulationMs / duration;
      const y = bottom - (bottom - top - 8) * point.score / Math.max(match.score, 1);
      ctx.lineTo(x, previousY);
      ctx.lineTo(x, y);
      previousY = y;
    }
    ctx.lineTo(right, previousY);
    ctx.stroke();
  });
  if (match.rewardPoint) {
    const point = match.rewardPoint;
    const x = left + (right - left) * point.simulationMs / duration;
    const y = bottom - (bottom - top - 8) * point.score / Math.max(match.score, 1);
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1a2a';
    ctx.fill();
    ctx.strokeStyle = palette[match.reward.side];
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function cardFor(match) {
  const card = template.content.firstElementChild.cloneNode(true);
  const set = (selector, value) => { card.querySelector(selector).textContent = value; };
  set('h3', match.title);
  set('.date', dates.format(match.date));
  set('.players', match.players.join(' vs '));
  set('.score', numbers.format(match.score));
  set('.reward', match.reward.multiplier ? match.reward.multiplier + '×' : '—');
  if (match.reward.multiplier) card.querySelector('.reward').title = numbers.format(match.reward.points) + ' points';
  set('.result', match.result);
  set('.source', match.sample ? 'Demo match' : match.source === 'local' ? 'On this device' : 'Published match');
  const chart = card.querySelector('canvas');
  chart.setAttribute('aria-label', 'Score progression for ' + match.title);
  drawScores(chart, match);
  if (match.reward.multiplier) {
    const badge = card.querySelector('.preview-reward');
    badge.hidden = false;
    renderBonusReward(badge, match.reward.multiplier, {effects: false});
    badge.title = numbers.format(match.reward.points) + ' bonus points'
      + (match.reward.round === null ? '' : ' · Round ' + match.reward.round);
  }
  const replay = new URL('../../battle/index.html', base);
  replay.search = new URLSearchParams({mode: 'replay', archive: match.id, source: match.source});
  card.querySelector('.replay').href = replay.href;
  if (match.video) {
    const link = card.querySelector('.video');
    link.href = match.video;
    link.hidden = false;
  }
  return card;
}

const comparisons = {
  score: (a, b) => b.score - a.score,
  reward: (a, b) => b.reward.multiplier - a.reward.multiplier || b.reward.points - a.reward.points,
  recent: (a, b) => b.date - a.date
};

function render() {
  const selected = format.value;
  const formats = [...new Set([...matches.values()].map(match => match.format))].sort();
  format.replaceChildren(new Option('All formats', ''), ...formats.map(name => new Option(name, name)));
  if (formats.includes(selected)) format.value = selected;
  const shown = [...matches.values()].filter(match => !format.value || match.format === format.value);
  const compare = comparisons[sort.value];
  shown.sort((a, b) => compare(a, b) || b.date - a.date || a.title.localeCompare(b.title));
  const groups = new Map();
  for (const match of shown) {
    const name = sort.value === 'score' ? match.format : '';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(match);
  }
  gallery.replaceChildren();
  for (const [name, group] of groups) {
    const section = document.createElement('section');
    if (name) {
      const heading = document.createElement('h2');
      heading.textContent = name;
      section.append(heading);
    }
    const grid = document.createElement('div');
    grid.className = 'cards';
    grid.append(...group.map(cardFor));
    section.append(grid);
    gallery.append(section);
  }
  status.textContent = shown.length ? shown.length + (shown.length === 1 ? ' match' : ' matches') : 'No saved matches. Import a Match + report export to add one.';
}

sort.addEventListener('change', render);
format.addEventListener('change', render);
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  const {file, title, video} = Object.fromEntries(new FormData(form));
  button.disabled = true;
  try {
    if (!file?.size || file.size > MAX_MATCH_BYTES) throw Error('Choose a Match + report file up to 20 MB.');
    let bundle;
    try { bundle = JSON.parse(await file.text()); } catch { throw Error('This file is not valid JSON.'); }
    const entry = {bundle, title, video: videoLink(video)};
    const match = normalize(entry, 'local');
    await saveArchiveMatch(bundle, entry);
    matches.set(match.id, match);
    form.reset();
    format.value = '';
    render();
    status.textContent = match.title + ' saved. ' + status.textContent;
  } catch (error) {
    status.textContent = 'Import failed. ' + error.message;
  } finally {
    button.disabled = false;
  }
});

const published = async () => {
  const entries = await publishedArchiveEntries(base);
  return Promise.allSettled(entries.map(async entry => normalize({...entry, bundle: await publishedArchiveMatch(base, entry)}, 'published')));
};
const local = async () => (await localArchiveEntries()).map(entry => {
  try { return {status: 'fulfilled', value: normalize(entry, 'local')}; }
  catch { return {status: 'rejected'}; }
});
const sources = await Promise.allSettled([published(), local()]);
let unavailable = 0;
for (const source of sources) {
  if (source.status === 'rejected') { unavailable++; continue; }
  for (const match of source.value) {
    if (match.status === 'fulfilled') {
      if (!matches.has(match.value.id) || match.value.source === 'local') matches.set(match.value.id, match.value);
    } else unavailable++;
  }
}
render();
if (unavailable) status.textContent += ' Some archive entries or storage could not be loaded.';
