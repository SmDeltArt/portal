import { ARENA_UNAVAILABLE, hostedArenaConnections, verifyArenaPlayers } from '../arena/launch-readiness.js';

export function initializeArenaLaunch({ apiSettings, configure, getSound, onOpen = () => {}, connections = hostedArenaConnections, openArena = null }) {
  const $ = id => document.getElementById(id);
  const opener = $('aiArenaModeBtn'), dialog = $('aiArenaDialog'), start = $('aiArenaStart');
  let generation = 0, controller, approval, launching = false;
  const message = text => { $('aiArenaMessage').textContent = text; };
  const cancel = () => {
    generation++; controller?.abort(); approval = null; launching = false;
    start.disabled = true; dialog.classList.remove('arena-introducing');
  };
  const close = () => { cancel(); dialog.close(); opener.focus(); };
  const renderPlayers = players => {
    $('aiArenaPlayers').replaceChildren(...players.map(player => {
      const row = document.createElement('div'); row.className = 'arena-player';
      const title = document.createElement('h3'); title.textContent = 'AI PLAYER '+player.id;
      const identity = document.createElement('p'); identity.textContent = player.provider+' / '+player.model;
      const state = document.createElement('p'); state.textContent = player.status || 'Checking playable adapter…';
      row.append(title, identity, state); return row;
    }));
  };
  opener.addEventListener('click', async () => {
    if(openArena){cancel();openArena();return;}
    cancel(); const version = generation;
    controller = new AbortController();
    onOpen();
    message('Reading AI configurations…'); $('aiArenaSelection').textContent = '';
    renderPlayers(['A','B'].map(id => ({id,provider:'—',model:'—',status:'Loading API Settings…'})));
    dialog.showModal(); $('aiArenaConfigure').focus();
    try {
      const players = await apiSettings.getPlayers();
      if (version !== generation || !dialog.open) return;
      renderPlayers(players);
      $('aiArenaSelection').textContent = players.every(player => player.provider === 'websim') ? 'WebSim × WebSim unavailable' : '';
      const result = await verifyArenaPlayers(players, connections, controller.signal);
      if (version !== generation || !dialog.open) return;
      renderPlayers(result.players); approval = result.ready ? { result, players } : null;
      start.disabled = !approval;
      message(approval ? 'Both playable AI connections verified.' : (result.reason || ARENA_UNAVAILABLE));
    } catch {
      if (version === generation && dialog.open) message('AI configurations unavailable. '+ARENA_UNAVAILABLE);
    }
  });
  $('aiArenaCancel').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', cancel);
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Tab') {
      const buttons = [...dialog.querySelectorAll('button')].filter(button => !button.disabled && !button.hidden);
      const first = buttons[0], last = buttons.at(-1);
      if (event.shiftKey && event.target === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
    }
    event.stopPropagation();
  });
  dialog.addEventListener('keyup', event => event.stopPropagation());
  $('aiArenaConfigure').addEventListener('click', () => { close(); configure(); });
  start.addEventListener('click', async () => {
    if (!approval || launching || start.disabled) return;
    const version = generation, approved = approval;
    launching = true; start.disabled = true;
    try {
      // Recheck current unsaved embedded choices before any transition or sound.
      const current = await apiSettings.getPlayers();
      if (version !== generation || !dialog.open) return;
      if (JSON.stringify(current) !== JSON.stringify(approved.players)) throw Error('AI configuration changed. Cancel and reopen AI ARENA to verify again.');
      const fresh = await verifyArenaPlayers(current, connections, controller.signal);
      if (version !== generation || !dialog.open) return;
      if (!fresh.ready) throw Error(ARENA_UNAVAILABLE);
      const sound = getSound();
      sound?.initContext();
      dialog.classList.add('arena-introducing');
      message('Starting validated AI Arena…');
      // One invocation, through the existing Game FX mute/volume/sample path.
      void sound?.playHighScoreMessage(() => version === generation && !controller.signal.aborted);
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        await new Promise(resolve => setTimeout(resolve, 600));
      }
      if (version !== generation || controller.signal.aborted) return;
      // Production never reaches this branch until real adapters AND a real
      // action-validating coordinator are integrated. No demo/local substitution.
      await fresh.runner.start({ players: fresh.players, signal: controller.signal });
      if (version === generation) close();
    } catch (error) {
      if (version === generation) { approval = null; message(error.message || ARENA_UNAVAILABLE); }
    } finally {
      if (version === generation) { launching = false; dialog.classList.remove('arena-introducing'); }
    }
  });
  window.addEventListener('pagehide', cancel);
  return { close };
}
