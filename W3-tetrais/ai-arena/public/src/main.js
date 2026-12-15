import {EDITION} from './config/edition.js';
import {initializeArenaSettingsSizing,initializeAPISettingsPanel,initializeArenaPanel,initializeArenaLaunch} from './ui/edition-ui.js';
import { initializeScoreLogPanel } from './ui/ScoreLogPanel.js';
// TetrAIs 3D Entry Point and App Bootstrapper
import { initializeControlBars } from './ui/ControlBars.js';
import { initializeGameCameraPanel } from './ui/CameraControls.js';
import { PULSE_STYLES } from './audio/fx-config.js';
import { SoundManager } from './audio/SoundManager.js';
import { initMusicPlaylist } from './audio/MusicPlaylist.js';
import { CampaignSaveManager } from './game/CampaignSaveManager.js';
import { CAMPAIGN_STAGES } from './game/constants.js';
import { GameManager } from './game/GameManager.js';
import { initializeModelLighting } from './ui/ModelLightingManager.js';
import { initializePlayerProfile } from './ui/PlayerProfileManager.js';
import { MultiplayerController } from './multiplayer/controller.js';
import { createMultiplayerTransportFactory } from './multiplayer/factory.js';
import { getMultiplayerConfig } from './config/multiplayer.js';
import { AIPilot } from './ai/pilot.js';
import { GameChat } from './ai/chat.js';
import { initializeControlFrameBridge } from '../control/bridge.js';
import { SettingsHelpManager } from './SettingsHelpManager.js';
import { TetrAIsPanelLayoutManager } from './TetrAIsPanelLayoutManager.js';

let mainGame = null;
let welcomeSound = null;
let duelController = null;
let aiPilot = null;
let panelLayout = null;
let arenaControl = null;
let musicPlaylist = null;
let refreshCampaignActions = () => {};

function initPanelLayout() {
  panelLayout = new TetrAIsPanelLayoutManager({
    onInteract: () => mainGame?.input?.cancelAllGestures(),
    onEnterDesktop: () => {
      const screen = document.getElementById('tutorial-screen');
      if (mainGame) mainGame.closeSettingsModal();
      else if (screen) screen.style.display = 'none';
    },
  });
}

function initMusicControls() {
  musicPlaylist = initMusicPlaylist({picker:document.getElementById('arenaMusicTrack')});
  document.getElementById('fxPulseStyle').replaceChildren(...PULSE_STYLES.map(style => new Option(style.id, style.id)));
  // Settings also work before the first game exists.
  welcomeSound = new SoundManager();
  document.removeEventListener('pointerdown', welcomeSound.unlockAudio, true);
  document.removeEventListener('keydown', welcomeSound.unlockAudio, true);
  const card = document.getElementById('fxSoundSettings');
  const syncWelcomeFX = () => {
    const sound = welcomeSound;
    document.getElementById('fxVolumeControl').value = sound.fxVolume;
    document.getElementById('gameFXVolume').value = sound.gameFXVolume;
    document.getElementById('fxPulseEnabled').checked = sound.pulseEnabled;
    document.getElementById('fxPulseStyle').value = sound.pulseStyle;
    document.getElementById('gameFXEnabled').checked = sound.gameFXEnabled;
    const mute = document.getElementById('fxSoundButton');
    mute.setAttribute('aria-pressed', String(!sound.fxMuted));
    mute.setAttribute('aria-label', sound.fxMuted ? 'Unmute pulse' : 'Mute pulse');
    mute.innerHTML = '<i class="fa-solid ' + (sound.fxMuted ? 'fa-volume-mute' : 'fa-volume-up') + '" aria-hidden="true"></i>';
  };
  const onWelcomeFX = (event) => {
    if (mainGame || !welcomeSound) return;
    const sound = welcomeSound;
    const target = event.target.closest('button,input,select');
    if (!target) return;
    if (event.type === 'click') {
      if (target.id === 'fxSoundButton') { sound.fxMuted = !sound.fxMuted; sound.savePreferences(); syncWelcomeFX(); }
      return;
    }
    if (target.id === 'fxVolumeControl') sound.fxVolume = Number(target.value);
    else if (target.id === 'gameFXVolume') sound.gameFXVolume = Number(target.value);
    else if (target.id === 'fxPulseEnabled') sound.setPulsePreferences({ enabled: target.checked });
    else if (target.id === 'fxPulseStyle') sound.setPulsePreferences({ style: target.value });
    else if (target.id === 'gameFXEnabled') sound.setGameFXEnabled(target.checked);
    sound.savePreferences();
  };
  card.addEventListener('change', onWelcomeFX);
  card.addEventListener('input', onWelcomeFX);
  card.addEventListener('click', onWelcomeFX);
  syncWelcomeFX();
}

function initMobileFloatables() {
  document.querySelectorAll('.floatable-container').forEach((panel) => {
    const layout = panelLayout?.desktop ? 'desktop' : 'mobile';
    if (panel.classList.contains('control-bar') && panel.dataset.dragLayout !== layout) {
      try {
        const saved = JSON.parse(localStorage.getItem('tetrais_bar_' + panel.id + '_' + layout));
        if (saved && Number.isFinite(saved.bottom) && (Number.isFinite(saved.left) || Number.isFinite(saved.right))) {
          for (const [key, value] of Object.entries({ dragBottom: saved.bottom, dragLeft: saved.left, dragRight: saved.right })) {
            if (Number.isFinite(value)) panel.dataset[key] = String(value);
            else delete panel.dataset[key];
          }
          Object.assign(panel.style, { left: '0px', top: '0px', right: 'auto', bottom: 'auto', transform: 'none' });
        }
      } catch {}
    }
    if (!panel.classList.contains('control-bar') && panel.dataset.dragLayout && panel.dataset.dragLayout !== layout) {
      ['left', 'top', 'right', 'bottom', 'transform'].forEach((property) => panel.style.removeProperty(property));
    }
    panel.dataset.dragLayout = layout;

    const stage = document.querySelector('.game-column');
    const fit = () => {
      if (!panel.style.left || !panel.offsetParent || panel.hidden) return;
      const parent = panel.offsetParent;
      const bar = panel.classList.contains('control-bar');
      const maxX = Math.max(0, parent.clientWidth - panel.offsetWidth - (bar ? 10 : 0));
      const camera = bar && !panelLayout?.desktop ? 94 : 8;
      const maxY = Math.max(0, parent.clientHeight - panel.offsetHeight - camera);
      const protectsHUD=bar || panel.classList.contains('ai-pilot-overlay');
      const minY = protectsHUD ? Math.min(maxY, parseFloat(getComputedStyle(stage).getPropertyValue('--hud-height')) || 0) : 0;
      const preferredX = panel.dataset.dragRight !== undefined
        ? parent.clientWidth - panel.offsetWidth - Number(panel.dataset.dragRight)
        : Number(panel.dataset.dragLeft ?? parseFloat(panel.style.left));
      const preferredY = panel.dataset.dragBottom !== undefined
        ? parent.clientHeight - panel.offsetHeight - Number(panel.dataset.dragBottom)
        : parseFloat(panel.style.top) || 0;
      panel.style.left = Math.max(bar ? Math.min(10, maxX) : 0, Math.min(maxX, preferredX)) + 'px';
      panel.style.top = Math.max(minY, Math.min(maxY, preferredY)) + 'px';
    };
    fit();
    if (!panel.dataset.fitBound) {
      panel.dataset.fitBound = 'true';
      const observer = new ResizeObserver(fit);
      observer.observe(stage);
      observer.observe(panel);
    }
    const handle = panel.querySelector('[data-drag-handle]');
    if (!handle || handle.dataset.dragBound) return;
    handle.dataset.dragBound = 'true';

    let drag = null;
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const parent = panel.offsetParent || panel.parentElement;
      const panelRect = panel.getBoundingClientRect();
      const parentRect = parent.getBoundingClientRect();
      drag = {
        pointerId: event.pointerId,
        parent,
        left: panelRect.left - parentRect.left + parent.scrollLeft,
        top: panelRect.top - parentRect.top + parent.scrollTop,
        startX: event.clientX,
        startY: event.clientY,
      };
      panel.style.position = 'absolute';
      panel.style.left = `${drag.left}px`;
      panel.style.top = `${drag.top}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
      panel.style.transform = 'none';
      handle.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    handle.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const left = Math.max(0, Math.min(drag.parent.clientWidth - panel.offsetWidth, drag.left + event.clientX - drag.startX));
      const top = Math.max(0, Math.min(drag.parent.clientHeight - panel.offsetHeight, drag.top + event.clientY - drag.startY));
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      if (panel.classList.contains('control-bar')) {
        const swapped = !panelLayout?.desktop && document.body.classList.contains('left-handed-mobile');
        if ((panel.id === 'rotate-buttons-float') !== swapped) {
          panel.dataset.dragRight = String(drag.parent.clientWidth - panel.offsetWidth - left);
          delete panel.dataset.dragLeft;
        } else {
          panel.dataset.dragLeft = String(left);
          delete panel.dataset.dragRight;
        }
        panel.dataset.dragBottom = String(drag.parent.clientHeight - panel.offsetHeight - top);
      }
      fit();
      drag.startX = event.clientX;
      drag.startY = event.clientY;
      drag.left = parseFloat(panel.style.left);
      drag.top = parseFloat(panel.style.top);
    });

    const stopDragging = (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (panel.classList.contains('control-bar')) {
        try {
          localStorage.setItem('tetrais_bar_' + panel.id + '_' + panel.dataset.dragLayout, JSON.stringify({
            bottom: Number(panel.dataset.dragBottom),
            left: panel.dataset.dragLeft === undefined ? null : Number(panel.dataset.dragLeft),
            right: panel.dataset.dragRight === undefined ? null : Number(panel.dataset.dragRight),
          }));
        } catch {}
      }
      drag = null;
    };
    handle.addEventListener('pointerup', stopDragging);
    handle.addEventListener('pointercancel', stopDragging);
  });
}

function initInteractiveButtons() {
  const interactiveButtons = [
    'rotateXButton',
    'rotateYButton',
    'rotateZButton',
    'DropPieceButton',
    'settingsButton',
    'pauseButton',
    ...Array.from(document.querySelectorAll('#controlTable button[id]')).map(
      (btn) => btn.id
    ),
  ];

  interactiveButtons.forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;

    btn.addEventListener('touchstart', () => btn.classList.add('active-btn'), {
      passive: true,
    });
    btn.addEventListener('touchend', (e) => {
      btn.classList.remove('active-btn');
      if (id === 'DropPieceButton' || id === 'settingsButton') {
        e.preventDefault();
        btn.click();
      }
    });

    btn.addEventListener('mousedown', () => btn.classList.add('active-btn'));
    btn.addEventListener('mouseup', () => btn.classList.remove('active-btn'));
  });
}

function initWelcomeScreen() {
  const hasPlayed = localStorage.getItem('tetrais_has_played');
  const savedName = localStorage.getItem('playerName') || '';
  const playerInput = document.getElementById('playerNameInput');
  const welcomeScreen = document.getElementById('welcome-screen');
  initializePlayerProfile();
  initializeModelLighting(document.getElementById('modelLightingToggle'));
  const avatarChoice=document.getElementById('playerAvatarChoice');avatarChoice.value=localStorage.getItem('tetrais_player_avatar')||'tetrais';avatarChoice.addEventListener('change',()=>localStorage.setItem('tetrais_player_avatar',avatarChoice.value));
  const welcomeDepth = document.getElementById('welcomeGridDepth');
  const welcomeDepthValue = document.getElementById('welcomeGridDepthValue');
  const savedDepth = Math.min(10, Math.max(1, parseInt(localStorage.getItem('tetrais_grid_depth') || '10', 10)));

  if (playerInput) playerInput.value = savedName;
  if (welcomeDepth) welcomeDepth.value = savedDepth;
  if (welcomeDepthValue) welcomeDepthValue.textContent = savedDepth;
  welcomeDepth?.addEventListener('input', () => {
    const depth = parseInt(welcomeDepth.value, 10);
    if (welcomeDepthValue) welcomeDepthValue.textContent = depth;
    localStorage.setItem('tetrais_grid_depth', String(depth));
  });

  document.getElementById('closeWelcomeButton')?.addEventListener('click', () => {
    welcomeScreen.style.display = 'none';
    const target = panelLayout?.desktop ? 'campaignPanelButton' : 'settingsButton';
    document.getElementById(target)?.focus();
  });

  const saves = new CampaignSaveManager();
  const status = document.getElementById('campaignSaveStatus');
  const saveButton = document.getElementById('saveCampaignButton');
  const inMatch = () => duelController?.matchActive || duelController?.roomCode;
  refreshCampaignActions = () => {
    saveButton.disabled = !mainGame?.campaignMode || Boolean(inMatch());
    try {
      const entry = saves.read();
      status.textContent = entry ? (entry.migrated ? 'Legacy stage available: Load starts a fresh board at its matching depth.' :
        'Saved: Stage ' + entry.save.engine.state.campaignStage + ' · Depth ' + entry.save.engine.state.depth + ' · ' + entry.save.engine.state.difficulty) : 'No Campaign save on this browser.';
    } catch (error) { status.textContent = error.message; }
  };
  const prepareLaunch = () => {
    if(panelLayout?.arenaActive)panelLayout.setArenaActive(false);
    welcomeSound?.destroy();
    welcomeSound = null;
    localStorage.setItem('playerName', playerInput?.value.trim() || 'Player');
    localStorage.setItem('tetrais_has_played', 'true');
    welcomeScreen.style.display = 'none';
    mainGame?.input?.cancelAllGestures();
    if (aiPilot?.running) aiPilot.stop('Game mode changed');
  };
  const selectedDifficulty = () => {
    const value = document.querySelector('input[name="difficulty"]:checked')?.value;
    return value === '2' ? 'hard' : value === '1.5' ? 'medium' : 'easy';
  };

  for (const [id, mode] of [['aiRoomBtn', 'ai'], ['humanRoomBtn', 'human'], ['campaignAIBtn', 'campaign-ai']]) {
    document.getElementById(id).addEventListener('click', () => {
      prepareLaunch();
      if (duelController.matchActive) duelController.leaveRoom();
      const config = { campaignMode: mode === 'campaign-ai', gridDepth: Number(welcomeDepth.value), difficulty: selectedDifficulty() };
      if (mode === 'human') { duelController.syncMatchSettings(config); duelController.open(); }
      else if(mode==='ai')duelController.openAISetup(config);else duelController.startAIMatch(config);
      refreshCampaignActions();
    });
  }
  const startWithMode = (campaign, saved = null) => {
    const name = playerInput ? playerInput.value.trim() || 'Player' : 'Player';
    localStorage.setItem('playerName', name);
    localStorage.setItem('tetrais_has_played', 'true');
    localStorage.setItem('tetrais_campaign_mode', campaign ? 'true' : 'false');

    prepareLaunch();
    if (duelController?.matchActive) duelController.leaveRoom();
    if (mainGame) mainGame.destroy();

    const depth = campaign ? (saved?.engine.state.depth ?? CAMPAIGN_STAGES[0].depth) : Math.min(10, Math.max(1, parseInt(welcomeDepth?.value || '10', 10)));
    const depthSlider = document.getElementById('gridDepthControl');
    if (depthSlider) {
      depthSlider.value = depth;
      depthSlider.disabled = campaign;
      const depthVal = document.getElementById('gridDepthValue');
      if (depthVal) depthVal.textContent = depth;
    }

    mainGame = new GameManager({
      campaignMode: campaign,
      campaignStage: saved?.engine.state.campaignStage ?? 1,
      campaignDifficulty: saved?.engine.state.difficulty ?? (campaign ? 'easy' : selectedDifficulty()),
      gridDepth: depth,
    });
    if (saved) mainGame.restoreCampaign(saved);
    else mainGame.start();
    refreshCampaignActions();
  };

  saveButton.addEventListener('click', () => {
    if (inMatch()) { status.textContent = 'Leave the match or room before saving solo Campaign progress.'; return; }
    try {
      const previous = saves.read();
      if (previous && !window.confirm('Replace the saved Campaign progress on this browser?')) return;
      saves.save(mainGame);
      refreshCampaignActions();
      status.textContent += ' Saved locally; not synchronized between devices.';
    } catch (error) { status.textContent = error.message; }
  });
  document.getElementById('loadCampaignButton').addEventListener('click', () => {
    if (inMatch()) { status.textContent = 'Leave the match or room before loading solo Campaign progress.'; return; }
    try {
      const entry = saves.read();
      if (!entry) { status.textContent = 'No Campaign save on this browser.'; return; }
      if (mainGame && !window.confirm(entry.migrated ? 'Legacy preferences contain no board. Start a paused Campaign at the matching depth and difficulty?' : 'Replace the current solo game with this saved Campaign? It will load paused.')) return;
      startWithMode(true,entry.save);
      // Loading never writes or removes an older save or legacy preferences.
    } catch (error) { status.textContent = error.message; }
  });
  document.getElementById('resetCampaignButton').addEventListener('click', () => {
    if (inMatch()) { status.textContent = 'Leave the match or room before resetting solo Campaign progress.'; return; }
    let detail = '';
    try { saves.read(); } catch (error) { detail = error.message + ' '; }
    if (!window.confirm(detail + 'Delete Campaign progress on this browser and start at Stage 1, Easy? High scores and preferences will be kept.')) return;
    try { saves.reset(); startWithMode(true); }
    catch (error) { status.textContent = error.message; }
  });
  refreshCampaignActions();

  document.getElementById('campaignModeBtn')?.addEventListener('click', () => {
    startWithMode(true);
  });

  document.getElementById('directStartBtn')?.addEventListener('click', () => {
    startWithMode(false);
  });

  playerInput?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') startWithMode(true);
  });

  if (!hasPlayed && welcomeScreen) {
    welcomeScreen.style.display = 'block';
  } else {
    const campaign = localStorage.getItem('tetrais_campaign_mode') === 'true';
    startWithMode(campaign);
  }
}

function initAIPilotControls() {
  const stage = document.querySelector('.game-column');
  if (!stage) return;
  const overlay = document.createElement('section');
  overlay.className = 'ai-pilot-overlay floatable-container';
  overlay.setAttribute('aria-label', 'Local AI Pilot');
  // Reuse the supplied Delta polygon; unlike the asset, this icon never loops.
  overlay.innerHTML = `
    <header class="ai-pilot-header">
      <span class="float-drag-handle" data-drag-handle title="Drag AI Pilot" aria-label="Drag AI Pilot">&#8942;</span>
      <button class="ai-pilot-control" type="button" aria-label="Start AI pilot" title="Start AI pilot" aria-pressed="false">AI PILOT</button>
      <button class="ai-pilot-toggle" type="button" aria-label="Expand AI Pilot chat" title="Expand AI Pilot chat" aria-expanded="false" aria-controls="aiPilotActivity">
        <svg viewBox="0 0 256 256" aria-hidden="true"><polygon points="128,51.62 194.15,166.19 61.85,166.19" fill="currentColor" fill-opacity=".08" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/></svg>
      </button>
    </header>`;
  stage.append(overlay);
  const button = overlay.querySelector('.ai-pilot-control');
  const toggle = overlay.querySelector('.ai-pilot-toggle');
  const chat = new GameChat({
    context: 'pilot', label: 'AI Pilot', ai: true,
    handleCommand: (text) => aiPilot.handleChatCommand(text, { canControl: !duelController?.matchActive }),
    getContext: () => duelController?.matchActive ? { available: false, reason: 'Solo Pilot is inactive during matches.' } : aiPilot.getChatContext(),
  });
  const status = chat.element;
  status.id = 'aiPilotActivity';
  status.classList.add('ai-pilot-status', 'ai-pilot-chat');
  status.hidden = true;
  overlay.append(status);
  const liveStatus = document.createElement('div');
  liveStatus.className = 'ai-pilot-live-status';
  liveStatus.textContent = 'Ready';
  status.prepend(liveStatus);
  const appendStatus = (message) => chat.append('Pilot', message, 'activity');
  if (!chat.history.length) chat.append('Local', 'Heuristic Pilot works offline. Commands: strategy, next move, pause, resume, 2x faster, make 5 wrong actions. Free conversation uses WebSim AI when available.', 'system');
  let activityEngine = null;
  aiPilot = new AIPilot(() => mainGame, (message) => {
    const running = aiPilot?.running === true;
    button.textContent = running ? 'STOP AI' : 'AI PILOT';
    button.setAttribute('aria-label', running ? 'Stop AI pilot' : 'Start AI pilot');
    button.title = running ? 'Stop AI pilot' : 'Start AI pilot';
    button.setAttribute('aria-pressed', String(running));
    liveStatus.textContent = message;
    chat.appendActivity(message, { running });
    if (running && mainGame?.engine !== activityEngine) {
      activityEngine = mainGame.engine;
      const record = (text) => {
        if (aiPilot.running) chat.appendActivity(text, { running: true });
      };
      mainGame.engineUnsubscribers.push(
        activityEngine.on('pause', () => record('Pilot paused with the game')),
        activityEngine.on('resume', () => record('Pilot resumed')),
        activityEngine.on('gameOver', () => record('Game over')),
        activityEngine.on('lineClear', ({ bonusRewardApplied, bonusMultiplier }) => {
          if (bonusRewardApplied) record('Bonus reward x' + bonusMultiplier);
        })
      );
    }
  }, { onFractionChange: fraction => {
    const select = document.getElementById('pilotReleaseHeight');
    select.value = String(fraction);
    document.querySelector('label[for="pilotReleaseHeight"]').textContent = 'Pilot action start: '+select.selectedOptions[0].textContent;
    try { localStorage.setItem('tetrais_pilot_release_fraction', String(fraction)); } catch {}
  }});
  const releaseHeight = document.getElementById('pilotReleaseHeight');
  try {
    const saved = localStorage.getItem('tetrais_pilot_release_fraction');
    if ([...releaseHeight.options].some(option => option.value === saved)) releaseHeight.value = saved;
  } catch {}
  aiPilot.setReleaseFraction(releaseHeight.value);
  releaseHeight.addEventListener('change', () => {
    aiPilot.setReleaseFraction(releaseHeight.value);
    try { localStorage.setItem('tetrais_pilot_release_fraction', releaseHeight.value); } catch {}
  });
  button.addEventListener('click', () => {
    if (duelController?.matchActive) return;
    if (aiPilot.running) aiPilot.stop();
    else {
      try { aiPilot.start(); }
      catch (error) { appendStatus(error.message); }
    }
  });
  let rotation = 0;
  toggle.addEventListener('click', () => {
    const expanded = toggle.getAttribute('aria-expanded') !== 'true';
    rotation += 120;
    toggle.querySelector('svg').style.transform = 'rotate(' + rotation + 'deg)';
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? 'Collapse AI Pilot chat' : 'Expand AI Pilot chat');
    toggle.title = toggle.getAttribute('aria-label');
    if (!expanded && status.contains(document.activeElement)) toggle.focus();
    status.hidden = !expanded;
    if (expanded) chat.messages.scrollTop = chat.messages.scrollHeight;
    initMobileFloatables();
  });
  // Native resizing changes the chat body, never the AI or its conversation.
  const fitOverlay = () => {
    if (!overlay.getClientRects().length) return;
    status.style.maxWidth = Math.max(1, stage.clientWidth - 20) + 'px';
    status.style.maxHeight = Math.max(50, stage.clientHeight - 50) + 'px';
    const left = Math.max(0, Math.min(overlay.offsetLeft, stage.clientWidth - overlay.offsetWidth));
    const top = Math.max(0, Math.min(overlay.offsetTop, stage.clientHeight - overlay.offsetHeight));
    if (left !== overlay.offsetLeft) overlay.style.left = left + 'px';
    if (top !== overlay.offsetTop) overlay.style.top = top + 'px';
  };
  const observer = new ResizeObserver(fitOverlay);
  observer.observe(stage);
  observer.observe(overlay);
  overlay.addEventListener('keydown', (event) => event.stopPropagation());
  overlay.addEventListener('keyup', (event) => event.stopPropagation());
}

function initSettingsButtons() {
  const openTutorial = () => {
    delete document.documentElement.dataset.panelClosed;
    if (!panelLayout?.desktop) {
      if (mainGame) mainGame.openSettingsModal();
      else document.getElementById('tutorial-screen').style.display = 'flex';
    }
    document.querySelector('[data-panel-view="' + panelLayout.activeView + '"]')?.focus();
    mainGame?.renderer?.handleResize();
  };
  const closeTutorial = () => {
    if (panelLayout?.desktop) document.documentElement.dataset.panelClosed = 'true';
    if (mainGame) mainGame.closeSettingsModal();
    else document.getElementById('tutorial-screen').style.display = 'none';
    document.getElementById('settingsButton')?.focus();
    mainGame?.renderer?.handleResize();
  };
  document.getElementById('settingsButton')?.addEventListener('click', openTutorial);
  document.getElementById('closeTutorialButton')?.addEventListener('click', closeTutorial);
  document.getElementById('campaignPanelButton')?.addEventListener('click', () => {
    if (!panelLayout?.desktop) closeTutorial();
    const welcome = document.getElementById('welcome-screen');
    refreshCampaignActions();
    welcome.style.display = 'block';
    document.getElementById('closeWelcomeButton').hidden = false;
    document.getElementById('campaignModeBtn')?.focus();
  });
}

function repositionDesktopPanels() {
  panelLayout?.updateLayout();
}

function initSettingsChatPanel() {
  const output = document.getElementById('settingsChatMessages');
  const buttons = document.querySelectorAll('[data-chat-view]');
  const reset = document.getElementById('settingsChatReset');
  if (!output || !reset) return;
  let mode = 'match';
  const storageKey = () => `tetrais_chat_${mode}`;
  const render = () => {
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.chatView === mode)));
    let messages = [];
    try { messages = JSON.parse(localStorage.getItem(storageKey()) || '[]'); } catch {}
    output.replaceChildren();
    if (!Array.isArray(messages) || !messages.length) {
      const empty = document.createElement('div');
      empty.className = 'settings-chat-line';
      empty.dataset.kind = 'system';
      empty.textContent = 'No chat messages yet.';
      output.append(empty);
    }
    for (const message of Array.isArray(messages) ? messages : []) {
      const line = document.createElement('div');
      line.className = 'settings-chat-line';
      if (message.kind) line.dataset.kind = message.kind;
      line.textContent = `${message.sender}: ${message.text}`;
      output.append(line);
    }
    output.scrollTop = output.scrollHeight;
  };
  buttons.forEach((button) => button.addEventListener('click', () => { mode = button.dataset.chatView; render(); }));
  reset.addEventListener('click', () => {
    localStorage.removeItem(storageKey());
    render();
    window.dispatchEvent(new CustomEvent('tetrais-chat-history-reset', { detail: { mode } }));
  });
  window.addEventListener('tetrais-chat-history', render);
  render();
}

window.addEventListener('resize', () => {
  repositionDesktopPanels();
  mainGame?.updateMobileControlTable();
  initMobileFloatables();
  if (mainGame?.renderer) mainGame.renderer.handleResize();
  duelController?.handleResize();
});

export function initializeApp() {
  document.documentElement.dataset.edition=EDITION.id;
  initializeControlBars();
  initPanelLayout();
  if(EDITION.arena)initializeArenaSettingsSizing();
  const openArena=()=>{
    if(!EDITION.arena)return;
    panelLayout.setActiveView('arena');
    if(!panelLayout.desktop)document.getElementById('settingsButton').click();
  };
  const apiSettings = EDITION.apiSettings?initializeAPISettingsPanel({ onOpen: () => mainGame?.input?.cancelAllGestures(), onArena:openArena }):null;
  if(EDITION.arena)arenaControl=initializeArenaPanel({apiSettings,panelLayout,getMusic:()=>musicPlaylist,onOpen:()=>{
    mainGame?.input?.cancelAllGestures();
    aiPilot?.stop('Arena opened');
    duelController?.opponentGame?.input?.cancelAllGestures();
    if(mainGame?.competition)mainGame.competition.pause?.(true);
    else if(mainGame?.engine && !mainGame.engine.isPaused && !mainGame.engine.isGameOver)mainGame.engine.pause();
    if(!duelController?.isAIMatch&&duelController?.opponentGame?.engine&&!duelController.opponentGame.engine.isPaused&&!duelController.opponentGame.engine.isGameOver)duelController.opponentGame.engine.pause();
  }});
  const hud = document.getElementById('game-hud');
  new ResizeObserver(() => {
    const stage = hud.parentElement;
    const height = Math.ceil(hud.offsetTop + hud.offsetHeight);
    if (stage.style.getPropertyValue('--hud-height') === height + 'px') return;
    stage.style.setProperty('--hud-height', height + 'px');
    initMobileFloatables();
    mainGame?.renderer?.handleResize();
    duelController?.handleResize();
  }).observe(hud);
  initializeControlFrameBridge();
  initMusicControls();
  initInteractiveButtons();
  initSettingsButtons();
  repositionDesktopPanels();
  initSettingsChatPanel();
  new SettingsHelpManager();
  initWelcomeScreen();
  if(EDITION.arena)initializeArenaLaunch({
    openArena,
    apiSettings,
    getSound: () => mainGame?.sound || welcomeSound,
    onOpen: () => mainGame?.input?.cancelAllGestures(),
    configure: () => {
      panelLayout.setActiveView('api');
      document.getElementById('settingsButton').click();
      document.getElementById('apiSettingsFrame').focus();
    },
  });
  initAIPilotControls();
  duelController = new MultiplayerController({
    onReplay:record=>{if(!EDITION.replayControls)throw Error('Replay controls are unavailable in this edition.');if(!EDITION.arena)throw Error('Replay viewer is unavailable in this edition.');return arenaControl.loadReplay(record);},
    createHumanSession:EDITION.liveArena?config=>apiSettings.createSession({mode:'human',arena:{challenge:'race-1000',depth:config.gridDepth,difficulty:config.difficulty,targetScore:config.targetScore,pieces:config.pieces,seed:config.seed}}):null,
    transportFactory: createMultiplayerTransportFactory(EDITION.websimRooms?{transport:'websim'}:EDITION.id==='full'&&getMultiplayerConfig().transport==='vercel'?getMultiplayerConfig():{transport:'disabled'}),
    getMainGame: () => mainGame,
    setMainGame: (game) => { mainGame = game; },
    beforeGameChange: () => {
      welcomeSound?.destroy();
      welcomeSound = null;
      mainGame?.closeSettingsModal();
      if (aiPilot?.running) aiPilot.stop('Multiplayer started');
    },
  });
  initializeGameCameraPanel(()=>duelController?.cameraManager||mainGame?.cameraController);
  const roomButton = document.querySelector('.duel-entry-button');
  if (roomButton && EDITION.websimRooms) {
    roomButton.hidden=false;document.getElementById('humanRoomBtn').hidden=false;
    roomButton.classList.add('settings-action-button');
    roomButton.innerHTML = '<i class="fa-solid fa-people-arrows" aria-hidden="true"></i>';
    roomButton.setAttribute('aria-label', 'Room 1×1');
    roomButton.title = 'Room 1×1';
    document.getElementById('controlGrid').insertBefore(roomButton, document.getElementById('campaignPanelButton').nextSibling);
  }
  initializeScoreLogPanel(()=>({game:mainGame,opponent:duelController?.opponentGame,arenaActive:panelLayout.arenaActive,replay:panelLayout.arenaActive?arenaControl?.scoreContext():null}));
  initMobileFloatables();
}
