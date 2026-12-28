import { archivePlayedGame, listPlayedGames, sortPlayedGames, watchPlayedGames } from '../arena/PlayedGames.js';
import { matchExportFilename } from '../arena/MatchRecording.js';
import { panisRewardArt, panisRewardDirectory } from '../arena/panis-rewards.js';
import { panisAssetRoot, panisOverlayArt } from './panis-edition.js';
import { EDITION } from '../config/edition.js';

const format = new Intl.NumberFormat();
const colors = ['#64dce8', '#d0a1ef'];
const SVG = 'http://www.w3.org/2000/svg';

export function scoreProgressionPaths(players, finalRound, width = 300, height = 88) {
  const maxScore = Math.max(1, ...players.map(player => player.score));
  const end = Math.max(1, finalRound);
  return players.map(({ scoreProgression, score }) => {
    let path = 'M0 ' + height;
    for (const point of scoreProgression) {
      path += 'H' + (width * point.round / end) + 'V' + (height * (1 - point.score / maxScore));
    }
    return path + 'H' + width + 'V' + (height * (1 - score / maxScore));
  });
}

function node(tag, text, className) {
  const result = document.createElement(tag);
  if (text !== undefined) result.textContent = text;
  if (className) result.className = className;
  return result;
}

function svg(tag, attributes) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function playerLabel(player) { return player.id + ' · ' + player.model; }

function chart(entry, expanded = false) {
  const { players, bundle } = entry;
  const finalRound = bundle.report.outcome.round ?? bundle.recording.rounds.length;
  const graph = svg('svg', {
    viewBox: '0 0 340 112', role: 'img',
    'aria-label': 'Score progression through round ' + finalRound + '. ' + players.map(player => playerLabel(player) + ' finished with ' + format.format(player.score)).join('. ')
  });
  const plot = svg('g', { transform: 'translate(26 8)' });
  plot.append(svg('path', { d: 'M0 0V88H300', fill: 'none', stroke: '#7894a7' }));
  scoreProgressionPaths(players, finalRound).forEach((path, index) => {
    plot.append(svg('path', { d: path, fill: 'none', stroke: colors[index], 'stroke-width': 2.5 }));
  });
  graph.append(plot);
  if (expanded) {
    for (const [x, y, label, align] of [[22, 14, format.format(Math.max(...players.map(p => p.score))), 'end'], [22, 96, '0', 'end'], [26, 109, '0', 'start'], [326, 109, 'Round ' + finalRound, 'end']]) {
      const text = svg('text', { x, y, 'text-anchor': align, fill: 'currentColor', 'font-size': 9 });
      text.textContent = label;
      graph.append(text);
    }
  }
  return graph;
}

export function initializePlayedGames(trigger, { openReplay }) {
  const dialog = node('dialog', undefined, 'arena-played-games');
  dialog.setAttribute('aria-label', 'Arena High Scores');
  dialog.innerHTML = '<header><h2>High Scores</h2><button type="button" data-close>Close</button></header>'
    + '<details><summary>Verified competitive high scores</summary><p>No verified competitive scores are available.</p></details>'
    + '<section data-games aria-label="Played Games"><h3>Played Games</h3><p>Local results · Unranked</p>'
    + '<div class="played-games-actions"><label>Sort by <select><option value="date">Date</option><option value="score">Score</option><option value="model">AI model</option><option value="challenge">Challenge</option><option value="reward">Reward</option></select></label>'
    + '<label>Import match report <input type="file" accept=".json,application/json"></label></div>'
    + '<p data-status role="status"></p><div data-cards class="played-games-grid"></div></section>'
    + '<section data-detail hidden><button type="button" data-back>Back to Played Games</button><div data-content></div></section>';
  document.body.append(dialog);

  const get = selector => dialog.querySelector(selector);
  const games = get('[data-games]'), detail = get('[data-detail]'), cards = get('[data-cards]');
  const content = get('[data-content]'), sort = get('select'), status = get('[data-status]');
  let catalog, rewards, rewardRequest, serial = 0;

  const action = (label, run) => {
    const button = node('button', label);
    button.type = 'button';
    button.addEventListener('click', run);
    return button;
  };
  const showDetail = (title, ...children) => {
    content.replaceChildren(node('h3', title), ...children);
    games.hidden = true;
    detail.hidden = false;
    get('[data-back]').focus();
  };
  const showGames = () => {
    detail.hidden = true;
    content.replaceChildren();
    games.hidden = false;
  };
  const winnerLabel = entry => {
    const winner = entry.players.find(player => player.id === entry.winner);
    return winner ? playerLabel(winner) + ' wins' : entry.winner === 'draw' ? 'Draw' : 'No winner';
  };
  const scores = entry => {
    const row = node('div', undefined, 'played-games-scores');
    entry.players.forEach((player, index) => {
      const side = node('div');
      side.style.setProperty('--played-color', colors[index]);
      side.append(node('span', playerLabel(player)), node('strong', format.format(player.score)));
      row.append(side);
    });
    return row;
  };
  function rewardArt(entry) {
    if (EDITION.id !== 'full') return null;
    const award = panisRewardArt(entry.reward, rewards);
    const overlay = ['A', 'B'].includes(entry.winner) && panisOverlayArt(catalog, 'arena-winner');
    if (!award && !overlay) return null;
    const figure = node('figure', undefined, 'played-games-reward');
    const caption = node('figcaption', award ? award.label + (award.path ? '' : ' · artwork unavailable') : 'Panis & Ludi victory');
    const image = node('img');
    image.loading = 'lazy';
    image.alt = '';
    const url = award?.path ? new URL(award.path, panisAssetRoot).href : overlay;
    if (url) image.src = url;
    image.addEventListener('error', () => {
      if (overlay && image.src !== overlay) { image.src = overlay; caption.textContent = award.label + ' · artwork unavailable'; }
      else { image.remove(); if (award) caption.textContent = award.label + ' · artwork unavailable'; }
    });
    if (url) figure.append(image);
    figure.append(caption);
    return figure;
  }
  function card(entry) {
    const tile = node('article', undefined, 'played-games-card');
    const date = node('time', new Date(entry.date).toLocaleString());
    date.dateTime = entry.date;
    const actions = node('div', undefined, 'played-games-actions');
    const graph = action('Score graph', () => showDetail('Score progression', scores(entry), chart(entry, true)));
    const replay = action('Replay', async () => {
      replay.disabled = true;
      try { await openReplay(entry.bundle.recording); dialog.close(); }
      catch { status.textContent = 'Finish or stop the active match before opening this replay.'; }
      finally { replay.disabled = false; }
    });
    const json = action('JSON report', () => {
      const text = JSON.stringify(entry.bundle, null, 2);
      const data = node('pre', text);
      const download = action('Download JSON', () => {
        const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        const link = node('a');
        link.href = url;
        link.download = matchExportFilename(entry.bundle.recording, 'match-report', new Date(entry.date));
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      showDetail('Match report · ' + entry.matchId, download, data);
    });
    actions.append(graph, replay, json);
    tile.append(node('h4', winnerLabel(entry)), scores(entry), date, node('p', entry.challenge), chart(entry));
    const figure = rewardArt(entry);
    if (figure) tile.append(figure);
    tile.append(actions);
    return tile;
  }

  async function render() {
    const thisRender = ++serial;
    try {
      const entries = sortPlayedGames(await listPlayedGames(), sort.value);
      if (thisRender !== serial || !dialog.open) return;
      if (EDITION.id === 'full' && !rewardRequest && entries.some(entry => entry.reward)) {
        rewardRequest = fetch(new URL(panisRewardDirectory + 'rewards.json', panisAssetRoot))
          .then(response => response.ok ? response.json() : null)
          .then(value => { if (value) { rewards = value; void render(); } }).catch(() => {});
      }
      cards.replaceChildren(...entries.map(card));
      if (!entries.length) cards.append(node('p', 'No completed matches have been archived in this browser.'));
    } catch {
      if (thisRender === serial) status.textContent = 'Played Games storage could not be opened in this browser.';
    }
  }

  trigger.addEventListener('click', () => {
    showGames();
    status.textContent = '';
    dialog.showModal();
    void render();
    if (EDITION.id === 'full' && !catalog) {
      void fetch(new URL('catalog.json', panisAssetRoot)).then(response => response.ok ? response.json() : null)
        .then(value => { if (value) { catalog = value; void render(); } }).catch(() => {});
    }
  });
  get('[data-close]').addEventListener('click', () => dialog.close());
  get('[data-back]').addEventListener('click', () => { showGames(); sort.focus(); });
  dialog.addEventListener('close', () => { showGames(); trigger.focus(); });
  sort.addEventListener('change', render);
  get('input').addEventListener('change', async event => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    input.disabled = true;
    try {
      if (file.size > 20000000) throw Error('File too large');
      const saved = await archivePlayedGame(JSON.parse(await file.text()));
      status.textContent = !saved ? 'Played Games archives completed Arena matches.' : saved.inserted ? 'Match added to Played Games.' : 'This match is already in Played Games.';
      void render();
    } catch { status.textContent = 'Import failed. Check that the match report is valid and browser storage is available.'; }
    finally { input.value = ''; input.disabled = false; }
  });
  const unwatch = watchPlayedGames(() => { if (dialog.open) void render(); });
  window.addEventListener('pagehide', event => { if (!event.persisted) unwatch(); });
}
