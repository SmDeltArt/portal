import {EDITION} from '../config/edition.js';
import { downloadMatchExport } from '../arena/MatchRecording.js';
import { SharedBonusManager } from '../game/SharedBonusManager.js';
import { SharedBonusPresentationManager } from '../ui/SharedBonusPresentationManager.js';
import { readPlayerProfile } from '../ui/PlayerProfileManager.js';
import { VisualArenaMatch } from '../arena/VisualArenaMatch.js';
import { HumanArenaAdapter } from '../arena/HumanArenaAdapter.js';
import { LocalHeuristicAgentAdapter } from '../arena/LocalHeuristicAgentAdapter.js';
import { practiceMatch } from '../arena/competition-configuration.js';
import { replayRace } from '../arena/RaceReplay.js';
import { CAMPAIGN_STAGES, LEGACY_CAMPAIGN_STAGES } from '../game/constants.js';
import { LocalResult, newResultId } from '../game/LocalResult.js';
import { GameManager } from '../game/GameManager.js';
import { AIPilot } from '../ai/pilot.js';
import { CompetitorHUDManager } from '../ui/CompetitorHUDManager.js';
import { CompetitionCameraManager } from '../render/CompetitionCameraManager.js';
import { GameChat, parseAICommand } from '../ai/chat.js';
import { MultiplayerAdapter } from './adapter.js';
import { canTransitionSession, formatOpponentScore, isNewerSequence, validRenderObservation } from './session.js';

export class MultiplayerController {
  constructor({
    getMainGame,
    setMainGame,
    beforeGameChange = () => {},
    onReplay = () => {},
    createHumanSession = null,
    transportFactory = (onMessage, onStatus) => new MultiplayerAdapter(onMessage, onStatus),
  }) {
    this.onReplay=onReplay;this.createHumanSession=createHumanSession;
    this.getMainGame = getMainGame;
    this.setMainGame = setMainGame;
    this.beforeGameChange = beforeGameChange;
    this.sessionState = 'idle';
    this.sessionGeneration = 0;
    this.roomCode = null;
    this.matchId = null;
    this.matchRevision = -1;
    this.lastOpponentSequence = new Map();
    this.lastStartedMatchKey = null;
    this.adapter = transportFactory(
      (message) => this.handleMessage(message),
      (status) => this.handleTransportStatus(status)
    );
    this.playerId = null;
    this.ready = false;
    this.matchActive = false;
    this.opponentGame = null;
    this.opponentPilot = null;
    this.opponentName = 'Opponent';
    this.chatPanel = null;
    this.chatAI = false;
    this.resizeObserver = null;
    this.createInterface();
    if (typeof this.adapter.resumeSavedSession === 'function') {
      this.adapter.resumeSavedSession().catch(() => {});
    }
  }

  createInterface() {
    this.stage = document.querySelector('.game-column');
    if (!this.stage) return;

    this.launchButton = document.createElement('button');
    this.launchButton.className = 'duel-entry-button human-room-entry';
    this.launchButton.hidden = true;
    this.launchButton.type = 'button';
    this.launchButton.textContent = '1v1 ROOM';
    this.launchButton.setAttribute('aria-label', 'Open 1v1 multiplayer room');
    this.stage.append(this.launchButton);

    this.modal = document.createElement('section');
    this.modal.className = 'duel-modal';
    this.modal.dataset.sessionState = this.sessionState;
    this.modal.hidden = true;
    this.modal.innerHTML = `
      <div class="duel-card" role="dialog" aria-modal="true" aria-labelledby="duel-title">
        <h2 id="duel-title">TetrAIs 3D / 1v1</h2>
        <p>Host or join a human multiplayer room.</p>
        <div class="duel-match-settings">
          <label for="duel-mode">Mode
            <select id="duel-mode"><option value="direct">Direct</option><option value="campaign">Campaign</option></select>
          </label>
          <label for="duel-depth">Direct depth <output id="duel-depth-value">10</output>
            <input type="range" id="duel-depth" min="1" max="10" step="1" value="10">
          </label>
          <label for="duel-difficulty">Difficulty
            <select id="duel-difficulty"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
          </label>
        </div>
        <div class="duel-actions">
          <button type="button" id="duel-create" class="duel-primary">Host 1×1</button>
        </div>
        <div class="duel-actions">
          <input id="duel-code-input" maxlength="6" placeholder="ROOM CODE" aria-label="Room code">
          <button type="button" id="duel-join">Join 1×1</button>
        </div>
        <div id="duel-room-panel" hidden>
          <p>Room code</p><p class="duel-lobby-code" id="duel-room-code"></p>
          <ul class="duel-player-list" id="duel-players"></ul>
          <div class="duel-actions">
            <button type="button" id="duel-ready" class="duel-primary">Ready</button>
            <button type="button" id="duel-leave">Leave</button>
          </div>
        </div>
        <p class="duel-status" id="duel-status" aria-live="polite"></p>
        <button type="button" id="duel-close">Close</button>
      </div>`;
    document.body.append(this.modal);

    this.launchButton.addEventListener('click', () => this.open());
    this.matchModeControl = this.modal.querySelector('#duel-mode');
    this.matchDepthControl = this.modal.querySelector('#duel-depth');
    this.matchDepthValue = this.modal.querySelector('#duel-depth-value');
    this.matchDifficultyControl = this.modal.querySelector('#duel-difficulty');
    this.syncMatchSettings();
    const saveMatchSettings = () => {
      this.syncMatchSettings();
      localStorage.setItem('tetrais_campaign_mode', String(this.matchModeControl.value === 'campaign'));
      if (this.matchModeControl.value === 'direct') {
        localStorage.setItem('tetrais_grid_depth', this.matchDepthControl.value);
      }
    };
    this.matchModeControl.addEventListener('change', saveMatchSettings);
    this.matchDepthControl.addEventListener('input', saveMatchSettings);
    this.modal.querySelector('#duel-close').addEventListener('click', () => this.closeModal());
    this.modal.querySelector('#duel-create').addEventListener('click', () => this.createRoom());
    this.modal.querySelector('#duel-join').addEventListener('click', () => this.joinRoom());
    this.modal.querySelector('#duel-ready').addEventListener('click', () => {
      this.ready = !this.ready;
      this.adapter.setReady(this.ready);
      this.setSessionState(this.ready ? 'ready' : 'lobby');
      this.renderReadyButton();
    });
    this.modal.querySelector('#duel-leave').addEventListener('click', () => this.leaveRoom());
    this.modal.querySelector('#duel-code-input').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') this.joinRoom();
    });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.stage);
  }

  syncMatchSettings(settings) {
    if (settings) {
      this.matchModeControl.value = settings.campaignMode ? 'campaign' : 'direct';
      this.matchDepthControl.value = settings.gridDepth || 10;
      this.matchDifficultyControl.value = settings.difficulty || 'easy';
    } else if (!this.matchSettingsInitialized) {
      const currentGame = this.getMainGame();
      this.matchDifficultyControl.value = currentGame?.engine.difficulty || 'easy';
      const savedMode = localStorage.getItem('tetrais_campaign_mode');
      this.matchModeControl.value = savedMode !== null
        ? (savedMode === 'true' ? 'campaign' : 'direct')
        : currentGame?.campaignMode ? 'campaign' : 'direct';
      this.matchDepthControl.value =
        localStorage.getItem('tetrais_grid_depth') || currentGame?.gridDepth || 10;
      this.matchSettingsInitialized = true;
    }
    const campaign = this.matchModeControl.value === 'campaign';
    this.matchDepthControl.disabled = campaign || this.matchSettingsLocked === true;
    this.matchModeControl.disabled = this.matchSettingsLocked === true;
    this.matchDifficultyControl.disabled = this.matchSettingsLocked === true;
    this.matchDepthValue.textContent = campaign ? '6 network stages · depths 2-10' : this.matchDepthControl.value;
  }

  getMatchConfig(settings = null) {
    const campaignMode = settings?.campaignMode ?? this.matchModeControl.value === 'campaign';
    return {
      campaignMode,
      gridDepth: campaignMode ? 2 : Math.min(10, Math.max(1, parseInt(settings?.gridDepth ?? this.matchDepthControl.value, 10) || 10)),
      difficulty: settings?.difficulty || this.matchDifficultyControl?.value || this.getMainGame()?.engine.difficulty || 'easy',
    };
  }

  open() {
    document.getElementById('welcome-screen').style.display = 'none';
    this.getMainGame()?.input?.cancelAllGestures();
    this.modal.hidden = false;
    this.setStatus('Create a room or enter a six-character code.');
  }

  closeModal() {
    if (!this.matchActive) this.modal.hidden = true;
  }

  setStatus(text) {
    const node = this.modal?.querySelector('#duel-status');
    if (node) node.textContent = text;
  }

  setSessionState(state, statusText = null) {
    if (!canTransitionSession(this.sessionState, state)) return false;
    this.sessionState = state;
    if (this.modal) this.modal.dataset.sessionState = state;
    if (statusText) this.setStatus(statusText);
    return true;
  }

  handleTransportStatus(status) {
    if (this.matchActive && (this.isAIMatch || this.turnBasedMatch)) return;
    if (status === 'connected') {
      if (this.sessionState === 'reconnecting') {
        const restoredState = this.matchActive ? 'playing' : this.roomCode ? 'lobby' : null;
        if (restoredState) this.setSessionState(restoredState, 'Room connection restored.');
        else this.setStatus('Room connection restored.');
      } else {
        this.setStatus('Connected.');
      }
      return;
    }
    if (status === 'connecting') {
      this.setSessionState('connecting');
      this.setStatus('Connecting...');
      return;
    }
    if (status === 'reconnecting') {
      this.setSessionState('reconnecting', 'Connection lost. Trying to resume the room...');
      return;
    }
    if (status === 'resume-unavailable' || status.startsWith('resume-unavailable:') || status.startsWith('reconnect-limit:') || status.startsWith('connection-failed:') || status === 'disconnected') {
      const reason = status.replace(/^[^:]+:?\s*/, '').replace(/\s*Rejoin manually\.?$/i, '') || 'Room resume is unavailable.';
      this.closeInterruptedNetworkSession(reason);
      return;
    }
    this.setStatus(status);
  }

  closeInterruptedNetworkSession(statusText) {
    this.retainInterruptedResult('disconnected');
    if (this.matchActive && !this.isAIMatch && !this.turnBasedMatch) {
      this.beforeGameChange();
      this.getMainGame()?.destroy();
      this.destroyDuelViews();
      const config = this.returnConfig || { gridDepth: 10 };
      this.returnConfig = null;
      this.isAIMatch = false;
      const soloGame = new GameManager(config);
      this.setMainGame(soloGame);
      soloGame.start();
    }
    this.ready = false;
    this.matchSettingsLocked = false;
    this.syncMatchSettings();
    this.roomCode = null;
    this.matchId = null;
    this.matchRevision = -1;
    this.lastOpponentSequence.clear();
    this.modal.hidden = false;
    this.modal.querySelector('#duel-room-panel').hidden = true;
    this.setSessionState('closed', statusText + ' Rejoin manually.');
  }

  beginRoomAction(action) {
    this.sessionGeneration++;
    this.pendingRoomAction = action;
    this.ready = false;
    this.roomCode = null;
    this.matchId = null;
    this.matchRevision = -1;
    this.lastOpponentSequence.clear();
    this.lastStartedMatchKey = null;
    this.matchSettingsLocked = false;
    this.modal.querySelector('#duel-room-panel').hidden = true;
    this.setSessionState('connecting', action === 'create' ? 'Connecting to room...' : 'Joining room...');
    return this.sessionGeneration;
  }

  async createRoom() {
    if (this.pendingRoomAction) return;
    const generation = this.beginRoomAction('create');
    try {
      const accepted = await this.adapter.createRoom(this.getMatchConfig());
      if (accepted === false) throw new Error('The room request could not be sent.');
      if (generation === this.sessionGeneration && this.pendingRoomAction) this.setStatus('Waiting for room confirmation...');
    } catch (error) {
      if (generation !== this.sessionGeneration) return;
      this.pendingRoomAction = null;
      this.setSessionState('closed', error.message);
    }
  }

  async joinRoom() {
    const code = this.modal.querySelector('#duel-code-input').value.trim().toUpperCase();
    if (code.length !== 6) {
      this.setStatus('Enter the six-character room code.');
      return;
    }
    if (this.pendingRoomAction) return;
    const generation = this.beginRoomAction('join');
    try {
      const accepted = await this.adapter.joinRoom(code);
      if (accepted === false) throw new Error('The join request could not be sent.');
      if (generation === this.sessionGeneration && this.pendingRoomAction) this.setStatus('Waiting for room confirmation...');
    } catch (error) {
      if (generation !== this.sessionGeneration) return;
      this.pendingRoomAction = null;
      this.setSessionState('closed', error.message);
    }
  }

  startAIMatch(settings = null) {
    if (this.matchActive) return;
    document.getElementById('welcome-screen').style.display = 'none';
    const config = this.getMatchConfig(settings);
    if (config.campaignMode) config.gridDepth = CAMPAIGN_STAGES[0].depth;
    this.adapter.leave();
    this.resetSessionForLocalMatch();
    const seed = Math.floor(Math.random() * 0x100000000);
    this.startMatch(seed, null, true, config);
  }

  openAISetup(settings={}) {
    if(!this.aiSetup){
      const modal=document.createElement('section');modal.className='duel-modal';modal.hidden=true;
      modal.innerHTML=`<div class="duel-card" role="dialog" aria-modal="true" aria-labelledby="ai-setup-title"><h2 id="ai-setup-title">Player vs AI</h2><div class="duel-match-settings"><label>Game<select id="ai-game-format"><option value="normal">Normal game</option><option value="race-1000">Race to target</option></select></label><label>Race opponent<select id="ai-race-opponent"><option value="local">Local heuristic · no model inference</option><option value="configured">Configured AI · active A/B model from API Settings</option></select></label><label>Target score<input id="ai-race-target" type="number" min="100" max="100000" step="100" value="1000"></label><label>Difficulty<select id="ai-race-difficulty"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label><label>Board depth<input id="ai-race-depth" type="number" min="1" max="10" value="10"></label></div><details><summary>Advanced match settings</summary><label>Placement limit<input id="ai-race-cap" type="number" min="1" max="500" value="200"></label><label>Seed<input id="ai-race-seed" maxlength="60" value="HUMAN-RACE"></label><label>Match time cap (seconds)<input id="ai-race-time" type="number" min="1" max="300" value="300"></label></details><p id="ai-setup-note">Normal game uses continuous gravity. Race uses action gravity; waiting for human input adds no simulation time. The explicit match time cap still runs.</p><p id="ai-setup-error" role="status"></p><div class="duel-actions"><button type="button" id="ai-setup-start">Start Player vs AI</button><button type="button" id="ai-setup-close">Close</button></div></div>`;
      document.body.append(modal);this.aiSetup=modal;const $=id=>modal.querySelector('#'+id);
      const format=()=>{const race=$('ai-game-format').value!=='normal';for(const id of ['ai-race-target','ai-race-cap','ai-race-seed','ai-race-time','ai-race-opponent'])$(id).disabled=!race;};$('ai-game-format').addEventListener('change',format);
      $('ai-setup-close').addEventListener('click',()=>{modal.hidden=true;});
      $('ai-setup-start').addEventListener('click',async()=>{
        if(![...modal.querySelectorAll('input')].every(input=>input.disabled||input.checkValidity())){$('ai-setup-error').textContent='Check the highlighted match settings.';return;}
        const config={campaignMode:false,gridDepth:Number($('ai-race-depth').value),difficulty:$('ai-race-difficulty').value};
        try{if($('ai-game-format').value==='normal')this.startAIMatch(config);else await this.startRaceMatch({...config,opponent:$('ai-race-opponent').value,targetScore:Number($('ai-race-target').value),pieces:Number($('ai-race-cap').value),seed:$('ai-race-seed').value.trim(),timeLimitMs:Number($('ai-race-time').value)*1000});modal.hidden=true;}catch(error){$('ai-setup-error').textContent='Invalid match settings: '+error.message;}
      });if(!EDITION.liveArena)modal.querySelector('#ai-race-opponent option[value="configured"]')?.remove();format();
    }
    this.aiSetup.querySelector('#ai-race-depth').value=settings.gridDepth||10;this.aiSetup.querySelector('#ai-race-difficulty').value=settings.difficulty||'easy';this.aiSetup.querySelector('#ai-setup-error').textContent='';this.aiSetup.hidden=false;
  }

  async startRaceMatch(config) {
    if(this.matchActive)return;
    if(!/^[A-Za-z0-9_-]{1,60}$/.test(config.seed))throw Error('Seed uses letters, numbers, underscore or dash.');
    const practiceSnapshot=practiceMatch({challenge:'race-1000',depth:config.gridDepth,difficulty:config.difficulty,targetScore:config.targetScore,pieces:config.pieces,seed:config.seed,execution:{totalTimeoutSeconds:config.timeLimitMs/1000}},'human');
    if(config.opponent==='configured'&&!EDITION.liveArena)throw Error('Live provider execution is unavailable in this edition.');
    const session=config.opponent==='configured'?await this.createHumanSession?.(config):null;
    if(config.opponent==='configured'&&(!session?.snapshot||typeof session?.adapters?.[1]?.plan!=='function')){session?.adapters?.forEach(a=>a?.clearCredentials?.());throw Error('Open API Settings, save the active model and authorize it. No substitute opponent was started.');}
    const snapshot=session?.snapshot||practiceSnapshot;
    if(this.matchActive){session?.adapters.forEach(a=>a?.clearCredentials?.());return;}
    const oldGame=this.getMainGame();this.returnConfig={gridDepth:oldGame?.gridDepth||10,campaignDifficulty:oldGame?.engine.difficulty||'easy'};
    this.beforeGameChange();this.adapter.leave();this.resetSessionForLocalMatch();oldGame?.destroy();this.destroyDuelViews();this.matchActive=true;this.isAIMatch=true;
    this.stage.classList.add('duel-active');this.stage.classList.toggle('duel-split',window.matchMedia('(min-width: 1040px)').matches);this.splitRatio=.5;
    const human=new HumanArenaAdapter(),local=new LocalHeuristicAgentAdapter('B',{evaluation:'engine'}),generation=this.raceGeneration;
    const race=new VisualArenaMatch({...(session?.matchId?{matchId:session.matchId}:{}),seed:snapshot.seed,depth:snapshot.depth,pieces:snapshot.pieces,mode:snapshot.mode,targetScore:snapshot.targetScore,difficulty:snapshot.difficulty,players:snapshot.players.map(p=>p.provider==='human'?{...p,displayName:localStorage.getItem('playerName')||'Player',avatar:localStorage.getItem('tetrais_player_avatar')||'tetrais',profile:readPlayerProfile()}:p),adapters:[human,session?.adapters[1]||{plan:context=>({actions:local.plan(context),tokens:0})}],timeLimitMs:Math.min(snapshot.timeLimitMs,config.timeLimitMs),decisionDeadlineMs:snapshot.decisionDeadlineMs,actionDelayMs:50,onUpdate:()=>{
      if(this.race!==race)return;
      this.opponentHUD?.refresh();if(this.opponentHUD)this.opponentHUD.status.textContent=race.states[1].status;
      if(game?.competitorHUD)game.competitorHUD.status.textContent=race.running?(race.paused?'Paused':human.submit?'Your turn · '+(20-human.actionsUsed)+' actions':'Waiting for AI'):'Finished';
    }});this.race=race;this.raceConfig={...config};let game;
    const pause=paused=>{if(!race.running)return;paused?race.pause():race.resume();game.input?.cancelAllGestures();game.ui?.setPauseState(paused);game.sound?.setGameActive(!paused);if(game.competitorHUD)game.competitorHUD.status.textContent=paused?'Paused':'Your turn';};
    const restart=()=>{const saved=this.raceConfig;this.leaveRoom();this.startRaceMatch(saved).catch(error=>this.setStatus(error.message));};
    const competition={engine:race.states[0].environment.engine,isPaused:()=>!!race.paused,submit:action=>race.running&&!race.paused&&!!human.submit?.(action),pause,restart};
    this.createOpponentPanel(null,true,config.difficulty,{gridDepth:config.gridDepth,competition:{engine:race.states[1].environment.engine}});
    this.opponentHUD.target=snapshot.targetScore;this.opponentHUD.setBrand(snapshot.players[1].provider,snapshot.players[1].model);this.opponentHUD.refresh();this.opponentGame.start();
    game=new GameManager({gridDepth:config.gridDepth,campaignDifficulty:config.difficulty,resultMode:'human-1xai',disableStarfield:true,competition});this.setMainGame(game);game.start();
    this.sharedBonusView=new SharedBonusPresentationManager(this.stage);this.sharedBonusView.bind(race.bonuses);this.stage.dataset.sharedBonus='true';
    game.cameraController?.destroy();this.cameraManager=new CompetitionCameraManager([game.renderer,this.opponentGame.renderer],{bindInputs:[false,true],sync:false});game.cameraController=this.cameraManager;this.cameraManager.publish();
    this.createChatPanel(true);if(this.chatButton)this.chatButton.hidden=true; // Race has no separate chat authorization or provider.
    this.racePromise=race.run().then(record=>{
      if(this.race!==race||generation!==this.raceGeneration)return;
      replayRace(record);this.lastHumanRaceRecord=record;for(const state of race.states)state.environment.engine.pause();
      game.competitorHUD.status.textContent='Finished';this.opponentHUD.status.textContent='Finished';
      const panel=document.createElement('section');panel.className='duel-race-result';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Race result');
      const text=document.createElement('p'),reason=record.outcome?.reason||record.reason;
      const outcome=record.winner==='draw'?'Draw':record.winner==='A'?'You win':record.winner==='B'?'AI wins':'No winner';
      text.textContent=outcome+' · '+({threshold:'Target reached','top-out':'Top-out','piece-cap':'Placement limit',cancelled:'Cancelled','time-cap':'Match time limit'}[reason]||reason)+' · '+record.players.map(p=>p.score).join(' / ');panel.append(text);
      for(const [label,action]of this.raceResultActions(record,restart)){const button=document.createElement('button');button.type='button';button.textContent=label;button.addEventListener('click',action);panel.append(button);}this.stage.append(panel);this.raceResult=panel;
    });requestAnimationFrame(()=>this.handleResize());
  }

  raceResultActions(record,restart) {
    const actions=[['Restart',restart],['Exit',()=>this.leaveRoom()]];
    if(EDITION.replayControls){
      actions.push(['Save replay',()=>this.saveHumanReplay(record)],['Match + report',()=>downloadMatchExport(record)]);
      if(EDITION.arena)actions.push(['View replay',()=>{this.leaveRoom();Promise.resolve(this.onReplay(record)).catch(()=>this.setStatus('Replay handoff unavailable. Save the replay and import it in Arena.'));}]);
    }
    return actions;
  }

  saveHumanReplay(record) {
    if(!EDITION.replayControls)throw Error('Replay controls are unavailable in this edition.');
    downloadMatchExport(record,{legacy:true});
  }

  resetSessionForLocalMatch() {
    this.sessionGeneration++;
    this.pendingRoomAction = null;
    this.roomCode = null;
    this.matchId = null;
    this.matchRevision = -1;
    this.lastOpponentSequence.clear();
    this.setSessionState('idle');
  }

  startTurnBasedAIMatch() {
    if (this.matchActive) return;
    this.modal.hidden = true;
    this.modal.querySelector('#duel-room-panel').hidden = true;
    const oldGame = this.getMainGame();
    this.returnConfig = oldGame
      ? {
          campaignMode: oldGame.campaignMode,
          campaignStage: oldGame.campaignStage,
          gridDepth: oldGame.gridDepth,
          campaignDifficulty: oldGame.engine.difficulty,
        }
      : {
          campaignMode: localStorage.getItem('tetrais_campaign_mode') === 'true',
          gridDepth: localStorage.getItem('tetrais_campaign_mode') === 'true'
            ? 2
            : parseInt(localStorage.getItem('tetrais_grid_depth') || '10', 10),
          campaignDifficulty: 'easy',
        };
    const config = this.getMatchConfig();
    this.adapter.leave();
    this.resetSessionForLocalMatch();
    const seed = Math.floor(Math.random() * 0x100000000);
    this.beforeGameChange();
    oldGame?.destroy();
    this.destroyDuelViews();
    this.matchActive = true;
    this.turnBasedMatch = true;
    this.currentTurn = 'player';
    this.turnScores = { player: 0, ai: 0 };
    this.stage.classList.add('turn-based-ai');

    const game = new GameManager({
      campaignStages: LEGACY_CAMPAIGN_STAGES,
      campaignMode: config.campaignMode,
      campaignDifficulty: config.difficulty,
      gridDepth: config.gridDepth,
      seed,
      resultMode:'human-1xai',
      disableStarfield: true,
      onHumanAction: () => this.opponentPilot?.recordHumanAction(),
    });
    this.setMainGame(game);
    this.createTurnPanel();
    this.turnModeUnsubscribers = [
      game.engine.on('lineClear', ({ points }) => {
        this.turnScores[this.currentTurn] += points;
        this.updateTurnPanel();
      }),
      game.engine.on('pieceLock', () => {
        if (this.currentTurn !== 'player' || game.engine.isGameOver) return;
        queueMicrotask(() => {
          if (this.turnBasedMatch && this.currentTurn === 'player' && !game.engine.isGameOver) {
            this.startSharedAITurn();
          }
        });
      }),
      game.engine.on('gameOver', () => {
        if (this.turnLabel) this.turnLabel.textContent = 'Game over';
        if (this.turnStatus) this.turnStatus.textContent = 'Final score';
      }),
    ];
    this.opponentPilot = new AIPilot(
      () => game,
      (status) => {
        if (this.turnStatus) this.turnStatus.textContent = status;
        if (status.startsWith('AI stopped:') || status === 'No legal placement' || status === 'Could not apply placement') {
          this.setSharedTurn('player');
        }
      },
      {
        singlePiece: true,
        adaptiveStart: false,
        onPieceComplete: () => this.setSharedTurn('player'),
      }
    );
    this.setupMatchResult(game, null, true, config);
    game.start();
    this.setSharedTurn('player');
    this.createChatPanel(true);
  }

  createChatPanel(isAI) {
    this.chatAI = isAI;
    const panel = document.createElement('section');
    panel.className = 'duel-chat';
    panel.setAttribute('aria-label', isAI ? 'Chat with AI opponent' : 'Match chat');
    const header = document.createElement('header');
    header.className = 'duel-chat-header';
    header.textContent = isAI ? 'AI CHAT' : 'MATCH CHAT';
    this.chat = new GameChat({
      context: isAI ? 'ai' : 'match', label: isAI ? 'AI opponent' : 'Match chat', ai: isAI,
      handleCommand: (text) => this.handleOpponentChatCommand(text),
      getContext: () => ({ ...this.opponentPilot?.getChatContext(), mode: this.turnBasedMatch ? 'shared turns' : 'separate boards', currentTurn: this.currentTurn }),
      onSend: (text) => this.adapter.sendChat(text),
    });
    const toggle=document.createElement('button');toggle.type='button';toggle.className='duel-chat-toggle';
    toggle.textContent='×';toggle.title='Close chat';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','duel-chat-content');
    this.chat.element.id='duel-chat-content';this.chat.element.hidden=true;panel.classList.add('is-collapsed');panel.hidden=true;
    this.toggleChat=()=>{const expanded=panel.hidden;toggle.setAttribute('aria-expanded',String(expanded));this.chatButton?.setAttribute('aria-expanded',String(expanded));this.chat.element.hidden=!expanded;panel.hidden=!expanded;panel.classList.toggle('is-collapsed',!expanded);};toggle.addEventListener('click',this.toggleChat);
    header.append(toggle);panel.append(header, this.chat.element);
    const chatHost = this.opponentPanel || this.stage;
    chatHost.append(panel);
    this.chatPanel = panel;
    let drag = null;
    const onDown = (event) => {
      if (event.button !== 0 || event.target.closest('button, input')) return;
      const panelBounds = panel.getBoundingClientRect();
      const stageBounds = chatHost.getBoundingClientRect();
      drag = { x: event.clientX, y: event.clientY, left: panelBounds.left - stageBounds.left, top: panelBounds.top - stageBounds.top };
      panel.style.right = 'auto';
      event.preventDefault();
    };
    const onMove = (event) => {
      if (!drag) return;
      const bounds = chatHost.getBoundingClientRect();
      const left = Math.max(0, Math.min(bounds.width - panel.offsetWidth, drag.left + event.clientX - drag.x));
      const top = Math.max(0, Math.min(bounds.height - panel.offsetHeight - 52, drag.top + event.clientY - drag.y));
      panel.style.left = left + 'px';
      panel.style.top = top + 'px';
    };
    const onUp = () => { drag = null; };
    header.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    this.chatDragDisposers = [
      () => header.removeEventListener('pointerdown', onDown),
      () => window.removeEventListener('pointermove', onMove),
      () => window.removeEventListener('pointerup', onUp),
      () => window.removeEventListener('pointercancel', onUp),
    ];

    this.chat.append('System', isAI ? 'Local commands: strategy, next move, go 2x faster, make 5 wrong actions. Free conversation uses WebSim AI when available.' : 'Messages are visible to both players.', 'system');
  }

  appendChatMessage(sender, text, kind = '') {
    this.chat?.append(sender, text, kind);
  }

  handleOpponentChatCommand(text) {
    const command = parseAICommand(text);
    if (!command) return null;
    if (command.type === 'invalid') return command.message;
    if (!this.matchActive || !this.chatAI || !this.opponentPilot) return 'AI opponent commands require an active AI match.';
    // Opponent chat may tune its own pilot, never pause/resume the player's game.
    if (command.type === 'fraction') return 'Action-start preferences belong to the solo Pilot; opponent settings are separate.';
    if (command.type === 'pause' || command.type === 'resume') return 'Opponent chat cannot pause or resume your game. Use the match controls.';
    if (command.type === 'speed') {
      const speed = this.opponentPilot.setSpeedMultiplier(this.opponentPilot.speedMultiplier * command.factor);
      return 'AI opponent pacing set to ' + speed.toFixed(2) + 'x (range 0.25x to 4x).';
    }
    if (command.type === 'mistakes') return this.opponentPilot.queueWrongActions(command.count) + ' deliberate mistake(s) queued for the AI opponent.';
    const context = this.opponentPilot.getChatContext();
    return 'The opponent favors clears, bonuses and stack safety. Proposed next action: '+JSON.stringify(context.nextAction)+'; expected clears '+context.expectedXLines+' X / '+context.expectedZLines+' Z'+(this.turnBasedMatch && this.currentTurn !== 'ai'?' (waiting for its turn)':'')+'.';
  }

  createTurnPanel() {
    this.turnPanel = document.createElement('div');
    this.turnPanel.className = 'duel-turn-panel';
    this.turnLabel = document.createElement('strong');
    this.turnScoresLabel = document.createElement('span');
    this.turnStatus = document.createElement('span');
    const endButton = document.createElement('button');
    endButton.type = 'button';
    endButton.textContent = 'End Match';
    endButton.addEventListener('click', () => this.leaveRoom());
    this.turnPanel.append(this.turnLabel, this.turnScoresLabel, this.turnStatus, endButton);
    this.stage.append(this.turnPanel);
    this.updateTurnPanel();
  }

  updateTurnPanel() {
    if (!this.turnPanel) return;
    this.turnLabel.textContent = this.currentTurn === 'ai' ? 'AI turn' : 'Player 1 turn';
    this.turnScoresLabel.textContent = 'P1 ' + this.turnScores.player + '  /  AI ' + this.turnScores.ai;
  }

  startSharedAITurn() {
    if (this.turnBasedMatch && this.currentTurn === 'player') {
      this.setSharedTurn('ai');
    }
  }

  setSharedTurn(turn) {
    if (!this.turnBasedMatch) return;
    this.currentTurn = turn;
    this.getMainGame()?.setAIPilot(turn === 'ai');
    this.updateTurnPanel();
    if (this.turnStatus) this.turnStatus.textContent = turn === 'ai' ? 'AI is planning' : 'Your move';
    if (turn === 'ai') this.opponentPilot?.start({ preserveHumanPace: true });
  }

  leaveRoom() {
    this.retainInterruptedResult('forfeit');
    this.sessionGeneration++;
    this.pendingRoomAction = null;
    const wasInMatch = this.matchActive;
    this.matchSettingsLocked = false;
    this.syncMatchSettings();
    this.beforeGameChange();
    this.adapter.leave();
    this.ready = false;
    this.destroyDuelViews();
    if (wasInMatch) {
      this.getMainGame()?.destroy();
      const returnConfig = this.returnConfig || { gridDepth: 10 };
      const soloGame = new GameManager(returnConfig);
      this.returnConfig = null;
      this.setMainGame(soloGame);
      soloGame.start();
      this.syncMatchSettings({
        campaignMode: returnConfig.campaignMode,
        gridDepth: returnConfig.gridDepth,
        difficulty: returnConfig.campaignDifficulty,
      });
    }
    this.modal.querySelector('#duel-room-panel').hidden = true;
    this.roomCode = null;
    this.matchId = null;
    this.matchRevision = -1;
    this.lastOpponentSequence.clear();
    this.lastStartedMatchKey = null;
    this.setSessionState('idle', 'You left the room.');
  }

  handleMessage(message) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return;
    if (['lobby','match-start'].includes(message.type)) {
      if (!Array.isArray(message.players) || message.players.length > 2 ||
          message.players.some(player => !player || typeof player.id !== 'string' || player.id.length > 128 ||
            (player.username !== undefined && (typeof player.username !== 'string' || player.username.length > 64)))) return;
    }
    if (message.type === 'connected') {
      this.playerId = message.playerId;
      if (this.sessionState !== 'closed') this.setStatus('Connected as ' + (message.username || 'Guest') + '.');
    } else if (message.type === 'lobby') {
      if (['idle', 'closed'].includes(this.sessionState) && !this.pendingRoomAction) return;
      this.renderLobby(message);
    } else if (message.type === 'match-start') {
      if (this.matchActive || !['lobby', 'ready', 'reconnecting'].includes(this.sessionState)) return;
      const metadata = message.transport;
      if (metadata?.matchId && this.matchId && metadata.matchId !== this.matchId) return;
      if (metadata?.revision !== undefined && metadata.revision < this.matchRevision) return;
      const players = Array.isArray(message.players) ? message.players : [];
      const key = metadata?.matchId
        ? metadata.matchId + ':' + (metadata.revision ?? message.seed)
        : [message.seed, ...players.map((player) => player.id).sort()].join(':');
      if (key === this.lastStartedMatchKey) return;
      this.lastStartedMatchKey = key;
      if (typeof message.matchId === 'string' && message.matchId.length <= 200) this.matchId = message.matchId;
      if (metadata) {
        this.roomCode = metadata.roomCode;
        this.matchId = metadata.matchId;
        this.matchRevision = metadata.revision ?? this.matchRevision;
        this.playerId = metadata.playerId || this.playerId;
      }
      const opponent = players.find((player) => player.id !== this.playerId);
      this.opponentName = opponent?.username || 'Opponent';
      this.setSessionState('playing');
      this.startMatch(message.seed, opponent, false, message.settings);
    } else if (message.type === 'opponent-state') {
      if (!this.matchActive || this.isAIMatch || this.turnBasedMatch) return;
      this.renderOpponentState(message);
    } else if (message.type === 'match-interrupted') {
      if (!this.matchActive || this.isAIMatch || this.turnBasedMatch || message.matchId !== this.matchId) return;
      if (this.localMatchResult?.data.status === 'completed') return;
      this.retainInterruptedResult('disconnected');
      this.setStatus('Opponent disconnected; result retained locally, not a completed match.');
    } else if (message.type === 'match-ended') {
      if (message.transport?.matchId && message.transport.matchId !== this.matchId) return;
      this.resetOnlineMatchView();
      this.setSessionState('finished', 'Match ended: ' + (message.reason || 'awaiting the server result.'));
    } else if (message.type === 'match-result') {
      if (message.transport?.matchId && message.transport.matchId !== this.matchId) return;
      const outcome = message.winnerPlayerId === null
        ? 'Draw'
        : message.winnerPlayerId === this.playerId ? 'You won' : 'You lost';
      this.finishOnlineMatch('Transport-reported result (unverified): ' + outcome + '.');
    } else if (message.type === 'chat') {
      if (message.player?.id === this.playerId) return;
      this.appendChatMessage(message.player?.username || message.from || 'Opponent', message.text || '');
    } else if (message.type === 'error') {
      this.pendingRoomAction = null;
      if (['ROOM_CLOSED', 'MATCH_CLOSED', 'RESUME_EXPIRED'].includes(message.code)) {
        this.closeInterruptedNetworkSession(message.message);
      } else if (this.sessionState === 'connecting') {
        this.setSessionState('closed', message.message);
      } else {
        this.setStatus(message.message);
      }
    }
  }

  resetOnlineMatchView() {
    if (!this.matchActive || this.isAIMatch || this.turnBasedMatch) return;
    this.beforeGameChange();
    this.getMainGame()?.destroy();
    this.destroyDuelViews();
    const config = this.returnConfig || { gridDepth: 10 };
    this.returnConfig = null;
    const soloGame = new GameManager(config);
    this.setMainGame(soloGame);
    soloGame.start();
  }

  finishOnlineMatch(statusText) {
    this.resetOnlineMatchView();
    this.adapter.leave();
    this.ready = false;
    this.matchSettingsLocked = false;
    this.syncMatchSettings();
    this.roomCode = null;
    this.matchId = null;
    this.matchRevision = -1;
    this.lastOpponentSequence.clear();
    this.modal.hidden = false;
    this.modal.querySelector('#duel-room-panel').hidden = true;
    this.setSessionState('finished', statusText);
  }

  restoreOnlineMatchForLobby() {
    this.beforeGameChange();
    this.getMainGame()?.destroy();
    this.destroyDuelViews();
    const config = this.returnConfig || { gridDepth: 10 };
    this.returnConfig = null;
    this.isAIMatch = false;
    const soloGame = new GameManager(config);
    this.setMainGame(soloGame);
    soloGame.start();
  }

  renderLobby(message) {
    const metadata = message.transport;
    if (metadata?.matchId && this.matchId === metadata.matchId &&
        metadata.revision !== undefined && metadata.revision < this.matchRevision) return;
    if (metadata) {
      this.roomCode = metadata.roomCode || message.code;
      this.matchId = metadata.matchId || this.matchId;
      this.matchRevision = metadata.revision ?? this.matchRevision;
      this.playerId = metadata.playerId || this.playerId;
    }
    const interruptedOnline = this.matchActive && !this.isAIMatch && !this.turnBasedMatch && message.players.length < 2;
    if (interruptedOnline) { this.retainInterruptedResult('disconnected'); this.restoreOnlineMatchForLobby(); }
    this.pendingRoomAction = null;
    this.modal.hidden = false;
    this.matchSettingsLocked = true;
    this.syncMatchSettings(message.settings);
    this.modal.querySelector('#duel-room-panel').hidden = false;
    this.modal.querySelector('#duel-room-code').textContent = message.code;
    const list = this.modal.querySelector('#duel-players');
    list.replaceChildren();
    this.ready = message.players.find((player) => player.id === this.playerId)?.ready || false;
    for (const player of message.players) {
      const row = document.createElement('li');
      const username = player.username || 'Guest';
      if (player.username) {
        const avatar = document.createElement('img');
        avatar.src = `https://images.websim.com/avatar/${encodeURIComponent(username)}`;
        avatar.alt = '';
        row.append(avatar);
        const profile = document.createElement('a');
        profile.href = `https://websim.com/@${encodeURIComponent(username)}`;
        profile.target = '_blank';
        profile.rel = 'noopener';
        profile.textContent = `@${username}`;
        row.append(profile);
      } else {
        row.append(document.createTextNode('Guest'));
      }
      const state = document.createElement('span');
      state.className = 'duel-player-ready';
      state.textContent = player.ready ? 'Ready' : 'Waiting';
      row.append(state);
      list.append(row);
    }
    this.renderReadyButton();
    this.modal.querySelector('#duel-ready').disabled = false;
    this.setSessionState(this.ready ? 'ready' : 'lobby');
    this.setStatus(message.players.length === 2 ? 'Both players must be ready to start.' : 'Waiting for one opponent...');
    if (interruptedOnline) this.setStatus('Opponent disconnected. The room is open for another player.');
  }

  renderReadyButton() {
    const button = this.modal?.querySelector('#duel-ready');
    if (button) button.textContent = this.ready ? 'Cancel ready' : 'Ready';
  }

  startMatch(seed, opponent, againstAI = false, settings = null) {
    if (this.matchActive) return;
    this.modal.hidden = true;
    this.modal.querySelector('#duel-room-panel').hidden = true;
    const oldGame = this.getMainGame();
    this.returnConfig = oldGame
      ? {
          campaignMode: oldGame.campaignMode,
          campaignStage: oldGame.campaignStage,
          gridDepth: oldGame.gridDepth,
          campaignDifficulty: oldGame.engine.difficulty,
        }
      : {
          campaignMode: localStorage.getItem('tetrais_campaign_mode') === 'true',
          gridDepth: localStorage.getItem('tetrais_campaign_mode') === 'true'
            ? 2
            : parseInt(localStorage.getItem('tetrais_grid_depth') || '10', 10),
          campaignDifficulty: 'easy',
        };
    const matchConfig = this.getMatchConfig(settings || {
      campaignMode: false,
      gridDepth: 10,
      difficulty: oldGame?.engine.difficulty || 'easy',
    });
    if (againstAI && matchConfig.campaignMode) matchConfig.gridDepth = CAMPAIGN_STAGES[0].depth;
    const { campaignMode, gridDepth, difficulty } = matchConfig;
    this.beforeGameChange();
    oldGame?.destroy();
    this.destroyDuelViews();
    this.matchActive = true;
    this.isAIMatch = againstAI;

    this.stage.classList.add('duel-active');this.stage.classList.toggle('duel-split',window.matchMedia('(min-width: 1040px)').matches);this.splitRatio=.5;
    this.createOpponentPanel(opponent, againstAI, difficulty, { ...matchConfig, seed });

    const game = new GameManager({
      campaignStages: againstAI ? CAMPAIGN_STAGES : LEGACY_CAMPAIGN_STAGES,
      campaignMode,
      campaignDifficulty: difficulty,
      gridDepth,
      seed,
      resultMode:againstAI ? 'human-1xai' : 'human-1x1',
      disableStarfield: true,
      ...(againstAI
        ? { onHumanAction: () => this.opponentPilot?.recordHumanAction() }
        : {
            statePublisher: (observation) => this.adapter.publishState(observation),
            statePublishInterval: 120,
          }),
    });
    this.setMainGame(game);
    this.setupMatchResult(game, opponent, againstAI, matchConfig);
    game.start();
    if (againstAI) {
      this.bindOpponentPause(game);
      this.opponentGame.start();
      this.sharedBonuses=new SharedBonusManager([game.engine,this.opponentGame.engine],{seed,realtime:true});
      this.sharedBonusView=new SharedBonusPresentationManager(this.stage);this.sharedBonusView.bind(this.sharedBonuses);
      this.stage.dataset.sharedBonus='true';
      this.opponentPilot = new AIPilot(
        () => this.opponentGame,
        (status) => {
          if (this.opponentScore) this.opponentScore.textContent = (this.opponentGame?.engine.score || 0) + ' pts';
          if (this.opponentStatus) this.opponentStatus.textContent = status;
        },
        { adaptiveStart: false }
      );
      this.opponentPilot.start();
    }
    this.createChatPanel(againstAI);
    game.cameraController?.destroy();
    this.cameraManager=new CompetitionCameraManager([game.renderer,this.opponentGame.renderer],{bindInputs:[false,true],sync:false});
    game.cameraController=this.cameraManager;this.cameraManager.publish();
    requestAnimationFrame(() => this.handleResize());
  }

  bindOpponentPause(game) {
    let coupled=false;
    const pause=()=>{const engine=this.opponentGame?.engine;if(engine&&!engine.isGameOver&&!engine.isPaused){coupled=true;engine.pause();}};
    const resume=()=>{if(coupled){coupled=false;const engine=this.opponentGame?.engine;if(engine&&!engine.isGameOver)engine.resume();}};
    this.resultUnsubscribers.push(game.engine.on('pause',pause),game.engine.on('resume',resume));
  }

  createOpponentPanel(opponent, isAI = false, difficulty = 'easy', matchConfig = {}) {
    this.opponentPanel = document.createElement('section');
    this.opponentPanel.id = 'duel-opponent-view';
    const header = document.createElement('header');
    header.className = 'duel-opponent-header';
    const username = isAI ? 'AI Opponent' : opponent?.username || 'Opponent';
    if (opponent?.username && !isAI) {
      const avatar = document.createElement('img');
      avatar.className = 'duel-opponent-avatar';
      avatar.src = `https://images.websim.com/avatar/${encodeURIComponent(username)}`;
      avatar.alt = '';
      header.append(avatar);
      const profile = document.createElement('a');
      profile.href = `https://websim.com/@${encodeURIComponent(username)}`;
      profile.target = '_blank';
      profile.rel = 'noopener';
      profile.textContent = `@${username}`;
      header.append(profile);
    } else {
      const label = document.createElement('span');
      label.textContent = isAI ? 'AI / ' + difficulty.toUpperCase() : username;
      header.append(label);
    }
    this.opponentScore = document.createElement('span');
    this.opponentScore.className = 'duel-opponent-score';
    this.opponentScore.textContent = isAI ? '0 pts' : 'Waiting for board';
    header.append(this.opponentScore);
    this.opponentStatus = null;
    if (isAI) {
      this.opponentStatus = document.createElement('span');
      this.opponentStatus.className = 'duel-opponent-status';
      this.opponentStatus.textContent = 'Ready';
      header.append(this.opponentStatus);
    }
    this.layoutButton = document.createElement('button');
    this.layoutButton.className = 'duel-layout-toggle';
    this.layoutButton.type = 'button';
    this.layoutButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v16H3zM12 4v16"/></svg>';this.layoutButton.title='Switch split / overlay';this.layoutButton.setAttribute('aria-label','Switch split / overlay');this.layoutButton.setAttribute('aria-pressed',String(this.stage.classList.contains('duel-split')));
    this.layoutButton.addEventListener('click', (event) => {
      event.stopPropagation();
      this.toggleDuelLayout();
    });
    header.append(this.layoutButton);
    this.leaveMatchButton = document.createElement('button');
    this.leaveMatchButton.className = 'duel-leave-button';
    this.leaveMatchButton.setAttribute('aria-label', 'Leave active match');
    this.leaveMatchButton.type = 'button';
    this.leaveMatchButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9M7 5a8 8 0 1 0 10 0"/></svg>';this.leaveMatchButton.title='Leave active match';
    this.leaveMatchButton.addEventListener('click', (event) => {
      event.stopPropagation();
      this.leaveRoom();
    });
    header.append(this.leaveMatchButton);
    this.chatButton=document.createElement('button');this.chatButton.type='button';this.chatButton.className='duel-chat-button';this.chatButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H7l-4 3zM7 9h10M7 13h7"/></svg>';this.chatButton.title='AI chat';this.chatButton.setAttribute('aria-label','Toggle opponent chat');this.chatButton.setAttribute('aria-expanded','false');this.chatButton.addEventListener('click',()=>this.toggleChat?.());header.append(this.chatButton);
    this.opponentPanel.append(header);
    this.bindOverlayDrag(header);

    this.opponentCanvas = document.createElement('div');
    this.opponentCanvas.id = 'duel-opponent-canvas';
    this.opponentPanel.append(this.opponentCanvas);
    this.stage.append(this.opponentPanel);

    this.opponentCanvas.addEventListener('keydown',event=>event.stopPropagation());
    this.resizeObserver.observe(this.opponentCanvas);
    this.opponentGame = new GameManager({
      container: this.opponentCanvas,
      campaignStages: isAI ? CAMPAIGN_STAGES : LEGACY_CAMPAIGN_STAGES,
      campaignMode: matchConfig.campaignMode,
      campaignDifficulty: difficulty,
      gridDepth: matchConfig.gridDepth,
      seed: matchConfig.seed,
      competition:matchConfig.competition||null,
      isOpponent: true,
      disableStarfield: true,
    });
    // Preserve the existing match/renderer. Only replace its developer-style HUD.
    for(const child of [...header.children])if(child.tagName!=='BUTTON')child.remove();
    this.opponentHUD=new CompetitorHUDManager({container:header,engine:this.opponentGame.engine,identity:username,
      subtitle:isAI?'Local Pilot · '+difficulty:'Remote player',native:true});this.opponentHUD.setBrand(isAI?'local-practice':'human',isAI?'Local Pilot · '+difficulty:'Remote player');this.installSplitSeparator();
  }

  toggleDuelLayout() {
    const wasSplit=this.stage.classList.contains('duel-split');
    if(!wasSplit)this.overlaySize={width:this.opponentPanel.offsetWidth,height:this.opponentPanel.offsetHeight};
    this.stage.classList.toggle('duel-split',!wasSplit);this.layoutButton.setAttribute('aria-pressed',String(!wasSplit));
    for(const property of ['left','top','right','width','height'])this.opponentPanel.style.removeProperty(property);
    if(wasSplit&&this.overlaySize){this.opponentPanel.style.width=this.overlaySize.width+'px';this.opponentPanel.style.height=this.overlaySize.height+'px';}
    this.applySplit();requestAnimationFrame(()=>this.handleResize());
  }

  applySplit() {
    const width=this.stage.clientWidth,min=Math.min(.45,240/Math.max(width,1));
    this.splitRatio=Math.max(min,Math.min(1-min,this.splitRatio??.5));
    this.stage.style.setProperty('--duel-split',this.splitRatio*100+'%');
    this.splitSeparator?.setAttribute('aria-valuenow',String(Math.round(this.splitRatio*100)));
  }

  installSplitSeparator() {
    const bar=document.createElement('div');bar.className='duel-separator';bar.tabIndex=0;bar.setAttribute('role','separator');bar.setAttribute('aria-label','Resize gameplay columns');bar.setAttribute('aria-orientation','vertical');bar.setAttribute('aria-valuemin','20');bar.setAttribute('aria-valuemax','80');this.stage.append(bar);this.splitSeparator=bar;
    let dragging=false;
    const move=event=>{if(!dragging||!this.stage.classList.contains('duel-split'))return;const bounds=this.stage.getBoundingClientRect();this.splitRatio=(event.clientX-bounds.left)/bounds.width;this.applySplit();this.handleResize();};
    const down=event=>{if(event.button!==0)return;event.preventDefault();dragging=true;bar.setPointerCapture(event.pointerId);};
    const up=()=>{dragging=false;};
    const key=event=>{if(!['ArrowLeft','ArrowRight','Home'].includes(event.key))return;event.preventDefault();event.stopPropagation();this.splitRatio=event.key==='Home'?.5:(this.splitRatio??.5)+(event.key==='ArrowLeft'?-.025:.025);this.applySplit();this.handleResize();};
    bar.addEventListener('pointerdown',down);bar.addEventListener('pointermove',move);bar.addEventListener('pointerup',up);bar.addEventListener('pointercancel',up);bar.addEventListener('keydown',key);
    this.splitDisposer=()=>{bar.remove();this.splitSeparator=null;};this.applySplit();
  }

  bindOverlayDrag(header) {
    let drag = null;
    const onDown = (event) => {
      if (this.stage.classList.contains('duel-split') || event.target.closest('button')) return;
      const panelBounds = this.opponentPanel.getBoundingClientRect();
      const stageBounds = this.stage.getBoundingClientRect();
      drag = {
        x: event.clientX,
        y: event.clientY,
        left: panelBounds.left - stageBounds.left,
        top: panelBounds.top - stageBounds.top,
      };
      this.opponentPanel.style.right = 'auto';
      event.preventDefault();
    };
    const onMove = (event) => {
      if (!drag) return;
      const bounds = this.stage.getBoundingClientRect();
      const left = Math.max(0, Math.min(bounds.width - this.opponentPanel.offsetWidth, drag.left + event.clientX - drag.x));
      const top = Math.max(0, Math.min(bounds.height - this.opponentPanel.offsetHeight, drag.top + event.clientY - drag.y));
      this.opponentPanel.style.left = left + 'px';
      this.opponentPanel.style.top = top + 'px';
    };
    const onUp = () => { drag = null; };
    header.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    this.overlayDragDisposers = [
      () => header.removeEventListener('pointerdown', onDown),
      () => window.removeEventListener('pointermove', onMove),
      () => window.removeEventListener('pointerup', onUp),
    ];
  }

  renderOpponentState(message) {
    if (!this.opponentGame || !validRenderObservation(message.observation)) return;
    const metadata = message.transport;
    if (message.matchId && message.matchId !== this.matchId) return;
    if (metadata?.matchId && metadata.matchId !== this.matchId) return;
    if (metadata?.revision !== undefined && metadata.revision < this.matchRevision) return;
    if (metadata?.sequence !== undefined) {
      const sequenceKey = metadata.playerId || message.player?.id || 'opponent';
      const lastSequence = this.lastOpponentSequence.get(sequenceKey) ?? 0;
      if (!isNewerSequence(lastSequence, metadata.sequence)) return;
      this.lastOpponentSequence.set(sequenceKey, metadata.sequence);
    }
    if (metadata?.revision !== undefined) this.matchRevision = metadata.revision;
    if (this.localMatchResult && message.player?.id !== this.resultOpponentId && metadata?.playerId !== this.resultOpponentId) return;
    this.opponentGame.renderObservation(message.observation);
    this.lastResultObservation = message.observation;
    if (message.observation.isGameOver === true) {
      this.localMatchResult?.finish(this.resultOpponentId,message.observation);
      this.showMatchResult();
    }
    if (this.opponentScore) this.opponentScore.textContent = formatOpponentScore(message.observation);
    this.opponentHUD?.update(message.observation);
  }

  handleResize() {
    if(this.matchActive)this.applySplit();
    if(this.opponentPanel&&!this.stage.classList.contains('duel-split')){
      const bounds=this.stage.getBoundingClientRect(),panel=this.opponentPanel;
      if(panel.offsetWidth>bounds.width-12)panel.style.width=Math.max(100,bounds.width-12)+'px';
      if(panel.offsetHeight>bounds.height-12)panel.style.height=Math.max(100,bounds.height-12)+'px';
      if(panel.style.left)panel.style.left=Math.max(0,Math.min(parseFloat(panel.style.left),bounds.width-panel.offsetWidth))+'px';
      if(panel.style.top)panel.style.top=Math.max(0,Math.min(parseFloat(panel.style.top),bounds.height-panel.offsetHeight))+'px';
    }
    this.getMainGame()?.renderer?.handleResize();
    this.opponentGame?.renderer?.handleResize();
  }

  setupMatchResult(game, opponent, againstAI, config) {
    this.resultPlayerId = againstAI ? 'local-human' : this.playerId || 'local-human';
    this.resultOpponentId = againstAI ? 'local-ai' : opponent?.id || 'opponent';
    this.lastResultObservation = null;
    this.resultFinalizing = false;
    this.localMatchResult = new LocalResult({matchId:this.matchId || newResultId(),mode:againstAI ? 'human-1xai' : 'human-1x1',
      transport:againstAI ? 'local' : this.adapter instanceof MultiplayerAdapter ? 'websim' : 'vercel',
      depth:config.gridDepth,difficulty:config.difficulty,campaign:config.campaignMode,
      players:[{id:this.resultPlayerId,name:localStorage.getItem('playerName') || 'You'}, {id:this.resultOpponentId,name:againstAI ? 'Local AI' : opponent?.username || 'Opponent',kind:againstAI ? 'ai' : 'human'}]});
    const finish = () => {
      if (this.resultFinalizing || !this.localMatchResult || this.localMatchResult.data.status !== 'waiting') return;
      if (againstAI) {
        this.resultFinalizing = true;
        this.opponentPilot?.stop('Match finished');
        if (this.turnBasedMatch) {
          this.localMatchResult.finish(this.resultPlayerId,{score:this.turnScores.player,durationMs:Math.floor(game.gameplayTimeMs || 0),aiAssisted:false});
          this.localMatchResult.finish(this.resultOpponentId,{score:this.turnScores.ai,durationMs:Math.floor(game.gameplayTimeMs || 0),aiAssisted:true});
        } else {
          // Freeze both totals before ending the still-active opponent. Game rules
          // are unchanged; this is a match lifecycle stop, never a ranked proof.
          for (const [id,entry] of [[this.resultPlayerId,game],[this.resultOpponentId,this.opponentGame]]) {
            if (entry) this.localMatchResult.finish(id,{score:entry.engine.score,durationMs:Math.floor(entry.gameplayTimeMs || 0),aiAssisted:entry.aiAssisted === true || id === this.resultOpponentId});
          }
          if (!game.engine.isGameOver) game.engine.gameOver();
          if (this.opponentGame && !this.opponentGame.engine.isGameOver) this.opponentGame.engine.gameOver();
        }
      } else {
        this.localMatchResult.finish(this.resultPlayerId,{score:game.engine.score,durationMs:Math.floor(game.gameplayTimeMs || 0),aiAssisted:game.aiAssisted === true});
      }
      this.showMatchResult();
    };
    this.resultUnsubscribers = [game.engine.on('gameOver',finish)];
    if (againstAI && this.opponentGame) this.resultUnsubscribers.push(this.opponentGame.engine.on('gameOver',finish));
  }

  showMatchResult() {
    if (!this.localMatchResult) return;
    this.getMainGame()?.ui?.showLocalResult?.(this.localMatchResult.save());
    const waiting = this.localMatchResult.data.status === 'waiting';
    if (this.opponentStatus) this.opponentStatus.textContent = waiting ? 'Waiting for both final scores / local only' : 'Match '+this.localMatchResult.data.status+' / UNVERIFIED CASUAL';
  }

  retainInterruptedResult(status) {
    const result = this.localMatchResult;
    if (!result || result.data.status !== 'waiting') return;
    const game = this.getMainGame();
    if (game) result.observe(this.resultPlayerId,{score:this.turnBasedMatch ? this.turnScores.player : game.engine.score,durationMs:Math.floor(game.gameplayTimeMs || 0),aiAssisted:game.aiAssisted === true});
    const opponent = this.opponentGame;
    const observed = this.isAIMatch && opponent ? {score:opponent.engine.score,durationMs:Math.floor(opponent.gameplayTimeMs || 0),aiAssisted:true} : this.lastResultObservation;
    if (observed) result.observe(this.resultOpponentId,observed);
    result.interrupt(status);
    this.showMatchResult();
  }

  destroyDuelViews() {
    this.sharedBonusView?.destroy();this.sharedBonusView=null;this.sharedBonuses?.destroy();this.sharedBonuses=null;delete this.stage.dataset.sharedBonus;
    this.raceGeneration=(this.raceGeneration||0)+1;this.race?.cancel();this.race?.destroy();this.race=null;this.raceResult?.remove();this.raceResult=null;
    this.splitDisposer?.();this.splitDisposer=null;this.toggleChat=null;this.chatButton=null;this.overlaySize=null;
    this.cameraManager?.destroy();this.cameraManager=null;
    this.opponentHUD?.destroy();this.opponentHUD=null;
    this.retainInterruptedResult('stopped');
    this.resultUnsubscribers?.forEach(unsubscribe=>unsubscribe());
    this.resultUnsubscribers = [];
    this.localMatchResult = null;
    this.chatDragDisposers?.forEach((dispose) => dispose());
    this.chatDragDisposers = [];
    this.chat?.destroy();
    this.chat = null;
    this.chatPanel?.remove();
    this.chatPanel = null;
    this.opponentPilot?.stop('Opponent stopped');
    this.opponentPilot = null;
    this.turnModeUnsubscribers?.forEach((unsubscribe) => unsubscribe());
    this.turnModeUnsubscribers = [];
    this.turnPanel?.remove();
    this.turnPanel = null;
    this.turnBasedMatch = false;
    this.currentTurn = null;
    this.resizeObserver?.disconnect();
    this.opponentGame?.destroy();
    this.opponentGame = null;
    this.overlayDragDisposers?.forEach((dispose) => dispose());
    this.opponentPanel?.remove();
    this.opponentPanel = null;
    this.opponentCanvas = null;
    this.opponentScore = null;
    this.opponentStatus = null;
    this.layoutButton = null;
    this.leaveMatchButton = null;
    this.stage?.classList.remove('duel-active', 'duel-split', 'turn-based-ai');
    this.matchActive = false;
    if (this.stage) this.resizeObserver?.observe(this.stage);
  }
}
