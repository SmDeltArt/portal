import {EDITION} from '../../src/config/edition.js';
import {REQUEST_STATUSES} from '../../src/arena/request-status.js';
import { importMatchExport, downloadMatchExport, hasMatchCheckpoint, saveMatchCheckpoint, readMatchCheckpoint, clearMatchCheckpoint } from '../../src/arena/MatchRecording.js';
import { SharedBonusManager } from '../../src/game/SharedBonusManager.js';
import { SharedBonusPresentationManager } from '../../src/ui/SharedBonusPresentationManager.js';
import { arenaBonusDiagram } from '../../src/ui/arena-bonus-diagram.js';
import { AI_RULES_VERSION } from '../../src/ai/environment.js';
import { ArenaBoardSizingManager } from '../../src/ui/ArenaSizingManager.js';
import { initializeModelLighting } from '../../src/ui/ModelLightingManager.js';
initializeModelLighting();
import { CompetitorHUDManager } from '../../src/ui/CompetitorHUDManager.js';
import { RenderManager } from '../../src/render/RenderManager.js';
import { createArenaChallenge, createArenaEnvironment } from '../../src/arena/ArenaMatchManager.js';
import { VisualArenaMatch } from '../../src/arena/VisualArenaMatch.js';
import { replayRace } from '../../src/arena/RaceReplay.js';
import { LocalHeuristicAgentAdapter } from '../../src/arena/LocalHeuristicAgentAdapter.js';
import { HumanArenaAdapter } from '../../src/arena/HumanArenaAdapter.js';
import { readSettings, snapshotMatch, immutableConfiguration, matchModeLabel, SETTINGS_KEY } from '../settings/match-configuration.js';
import { StreamPreviewManager } from './stream-preview-manager.js';
import { initializeEmbeddedArena } from './embedded-arena.js';
import { CompetitionCameraManager } from '../../src/render/CompetitionCameraManager.js';
import { initializeCameraControls } from '../../src/ui/CameraControls.js';
import { ArenaPresentationManager,readArenaPreferences,writeArenaPreferences } from '../../src/ui/ArenaPresentationManager.js';
import { createPanisCommentator } from '../../src/ui/panis-edition.js';
import {ReplayMediaGate} from '../../src/ui/ArenaRecordingManager.js';
import {setRecordingCursorTrail} from '../../src/ui/RecordingCursorTrail.js';
import {initializeArenaDesk} from '../../src/ui/ArenaDeskManager.js';
import {initializePlayedGames} from '../../src/ui/PlayedGamesPanel.js';
import {archivePlayedGame} from '../../src/arena/PlayedGames.js';
import {initializeScoreLogPanel} from '../../src/ui/ScoreLogPanel.js';
import {initMusicPlaylist} from '../../src/audio/MusicPlaylist.js';
import { practiceMatch } from '../../src/arena/competition-configuration.js';
import { COMPETITION_CLOCK } from '../../src/arena/competition-contract.js';

// Retain controller nodes after removing operator UI from the embedded DOM.
const nodes=new Map([...document.querySelectorAll('[id]')].map(node=>[node.id,node]));
const $ = id => nodes.get(id) || document.getElementById(id);
const query = new URLSearchParams(location.search);
const streamView = ['stream','spectator'].includes(query.get('view'));
const publicEdition = !EDITION.liveArena;
const embeddedView=query.get('view')==='embedded' && window.parent!==window;
let host=null;
let cameraManager=null,cameraControls=null,previousCameraState=null,presentationActive=true;
let layoutObserver=null,boardSizing=null,presentation=null,runningMatch=null;
let panis=null,desk=null,soundtrack=null;
let demoLoad=0;
let recordingMode=false,recordingPlaying=false,recordingStarting=0,recordingFinishing=false;
const mediaGate=new ReplayMediaGate();
let presentationPreferences={effects:true,commentary:'off'};
function configurePresentation(payload){presentationPreferences=payload;presentation.configure(payload);panis?.configure(payload);if(streamPreview){const video=payload.commentary==='video';streamPreview.panel.hidden=video;if(video){streamPreview.video.pause();streamPreview.stage.hidden=true;}}}
function pauseMatch(){current?.pause();panis?.setPaused(true);syncMatchControls();}
function resumeMatch(){if(current?.resume())panis?.setPaused(false);syncMatchControls();}
async function authorizeContinuation(){try{await current?.authorizeContinuation();}catch{/* Match cancellation interrupts authorization. */}syncMatchControls();}
function liveMatchStatus(){
  if(current.canContinue)return 'SUSPENDED · Connection restored. Choose Play / Continue.';
  if(current.needsAuthorization)return 'SUSPENDED · Authorize continuation to use the existing match budget.';
  if(current.suspended)return 'SUSPENDED · Waiting for the provider connection. Boards and moves are preserved. The match time cap still applies.';
  return 'LIVE · Independent model decisions in progress.';
}
let savedCheckpoint=hasMatchCheckpoint();
function saveGameplay(record){if(saveMatchCheckpoint(record))savedCheckpoint=true;}
async function openSavedCheckpoint(){
  if(current?.running)return;
  const record=readMatchCheckpoint();
  await importReplay({size:0,text:async()=>JSON.stringify(record)});
  seek(record.rounds.length);
}
let current=null, report=null, views=[], previews=[], frame=0, seen=[0,0], human=null, streamPreview=null;
let replayData=null, replayTimer=null, replayRound=0, pendingRound=null;
const mode = () => $('mode').value;
function sessionOwner() {
  try {
    const owner=window.opener;
    const expected=new URL('../settings/index.html',location.href);
    if (owner && !owner.closed && owner.location.origin === location.origin && owner.location.pathname === expected.pathname) return owner.TetraisArenaSession;
  } catch { /* Cross-origin openers have no authority. */ }
  return null;
}
function identities(players) {
  document.querySelector('.player.b').hidden=players.length===1;
  document.querySelector('.boards').style.gridTemplateColumns=players.length===1?'1fr':'';
  for(const [index,p] of players.entries()) {
    const side=['A','B'][index];
    $('name'+side).textContent=p.displayName||p.provider;$('board'+side).dataset.provider=p.provider;$('board'+side).dataset.avatar=p.avatar||'tetrais';
    $('identity'+side).textContent=p.model; $('board'+side).playerProfile=p.profile;
    $('board'+side).setAttribute('aria-label',p.provider+' / '+p.model+' 3D board');
  }
}
function practicePlayers() {return configuredSnapshot().players;}
function describeMode(mode, { mode: format, targetScore = 1000, players = [] }) {
  const challenge = format === 'fixed-placement' ? 'FIXED PLACEMENT' : 'RACE TO ' + targetScore.toLocaleString();
  $('modeDescription').textContent = challenge + ' · ' + matchModeLabel(mode, players);
}

function updateMode() {
  if (current?.running) return;
  mediaGate.cancel();recordingPlaying=false;recordingStarting++;
  panis?.reset({intro:false});
  pauseReplay();
  const live=mode()==='live';
  $('practiceChoice').hidden=mode()!=='practice'; $('liveChoice').hidden=!live;
  $('start').hidden=mode()==='replay'; $('start').textContent=live?'Start configured live match':'Start practice';
  $('humanControls').hidden=!((live&&$('liveKind').value==='human')||(mode()==='practice'&&$('practiceStrategy').value==='human'));
  if (mode()==='replay') {
    if (report && replayData) seek(replayRound);
    else {
      describeMode('replay', configuredSnapshot());
      $('status').textContent='REPLAY · Import a recorded match to begin.';
    }
    return;
  }
  replayStates=[];
  const snapshot=configuredSnapshot($('liveKind').value);
  describeMode(mode(), snapshot);
  const players=live?snapshot.players:practicePlayers(); identities(players);
  $('configSummary').textContent=(snapshot.mode==='fixed-placement'?'Fixed-placement battle':'Race to '+(snapshot.targetScore??1000).toLocaleString())+' · Depth '+snapshot.depth+' · '+snapshot.pieces+' placements · Seed '+snapshot.seed+(live?' · Saved request cap':' · 0 external requests');
  current?.destroy(); current=null;
  const challenge=createArenaChallenge({seed:snapshot.seed,depth:snapshot.depth,mode:snapshot.mode,difficulty:snapshot.difficulty??'easy',piecesPerAgent:snapshot.pieces});
  const envs=players.map(()=>createArenaEnvironment(challenge)); envs.forEach(e=>e.engine.start());
  mount(envs.map(environment=>({environment})),snapshot.depth); previews=envs;
  $('status').textContent=live?'LIVE SETUP · Showing the saved matchup. Start when ready.':'OFFLINE · '+($('practiceStrategy').value==='mirror'?'Mirror Test: identical deterministic strategy.':$('practiceStrategy').value==='human'?'You vs Local AI: equal action clock and placement barrier.':'Balanced vs Stack-safe: two deterministic strategies.');
}
let sharedBonusView,replayBonuses;
function draw(states) {
  sharedBonusView??=new SharedBonusPresentationManager(document.querySelector('.boards'),{diagram:arenaBonusDiagram});
  const shared=current?.bonuses||replayBonuses;sharedBonusView.bind(shared);document.querySelector('.boards').dataset.sharedBonus=String(!!shared);
  states.forEach((state, index) => {
    const side = ['A','B'][index], engine = state.environment.engine, renderer = views[index]?.renderer;
    if (!renderer) return;
    const grid=JSON.stringify(engine.grid);
    if(views[index].lastGrid!==grid){renderer.rebuildMergedGridMesh(engine.grid);views[index].lastGrid=grid;}
    renderer.renderActivePiece(engine.currentPiece);
    renderer.renderGhostPiece(engine.getObservation().projectedPiece, engine.currentPiece?.color);
    renderer.updateCameraPosition(engine.getHighestFilledY());
    renderer.updateBaseGridColor(engine.linesCleared);
    if(views[index].hud?.engine!==engine){views[index].hud?.destroy();views[index].hud=new CompetitorHUDManager({container:$('board'+side).parentElement,engine,native:true,identity:$('name'+side).textContent,subtitle:$('identity'+side).textContent});}
    const fixed = engine.challenge.mode === 'fixed-placement';
    const target=mode()==='replay'?(report?.target??1000):(current?.target??configuredSnapshot().targetScore??1000);
    views[index].hud.identity.textContent=$('name'+side).textContent;views[index].hud.setBrand($('board'+side).dataset.provider||$('name'+side).textContent,$('identity'+side).textContent,$('board'+side).dataset.avatar||'tetrais',$('board'+side).playerProfile);$('board'+side).parentElement.dataset.provider=$('board'+side).dataset.provider||$('name'+side).textContent;views[index].hud.target=fixed?0:target;views[index].hud.update(engine);views[index].hud.status.textContent=state.status||'Ready';
    $('score'+side).textContent = engine.score + (fixed ? '' : ' / '+target.toLocaleString());
    $('progress'+side).parentElement.hidden = fixed;
    $('progress'+side).max=target;$('progress'+side).setAttribute('aria-label','Progress to '+target.toLocaleString());
    $('progress'+side).parentElement.firstChild.textContent='Progress to '+target.toLocaleString()+' ';
    $('progress'+side).value = Math.min(target, engine.score);
    $('status'+side).textContent = state.status || 'Waiting for Start';
    if(state.provider==='human'&&human?.submit)$('status'+side).textContent=(current?.paused?'Paused':'Your turn')+' · '+Math.max(0,20-(human.actionsUsed||0))+' actions left';
    $('pieces'+side).textContent = state.pieces || 0;
    $('lines'+side).textContent = engine.linesCleared;
    if($('clearUnits'+side))$('clearUnits'+side).textContent=engine.linesCleared+' clear units';
    if($('nextName'+side))$('nextName'+side).textContent='Next '+(engine.nextPieceShape?.name||'—');
    $('latency'+side).textContent = state.latencyMs ? (state.latencyMs/1000).toFixed(1)+' s' : '—';
    $('tokens'+side).textContent = state.usageKnown === false ? 'Not reported' : state.tokens || 0;
    const cost=current?.telemetry.cost(index)||report?.execution?.players[index]?.cost;
    if($('cost'+side))$('cost'+side).textContent=cost?.usd!=null?'$'+cost.usd.toFixed(4)+' USD'+(cost.status==='partial'?' estimated subtotal':' estimated'):'—';
    const history=current?.telemetry.connections[index]||report?.execution?.players[index]?.connections||[];
    if($('connections'+side))$('connections'+side).textContent=history.slice(-6).map(event=>'Round '+event.round+' · '+event.event).join(' / ')||'—';
    for (const action of (state.actions || []).slice(seen[index])) {
      const li = document.createElement('li'); li.textContent = side + ' · ' + JSON.stringify(action);
      $('moves').append(li);
    }
    seen[index] = state.actions?.length || 0;
    while ($('moves').children.length > 120) $('moves').firstElementChild.remove();
  });
  if (current?.running) renderEvents(current.timeline.events);
}
function destroyViews() {
  sharedBonusView?.bind(null);
  if(cameraManager){previousCameraState=cameraManager.snapshot();cameraManager.destroy();cameraManager=null;}
  for (const view of views) { view.hud?.destroy(); view.observer.disconnect(); view.renderer.destroy(); }
  views = [];
  for (const env of previews) env.destroy();
  previews = [];
}
function mount(states, depth) {
  if(views.length===states.length && views.length) {
    for(const env of previews)env.destroy();previews=[];
    for(const view of views){if(view.renderer.depth!==depth)view.renderer.setGridDepth(depth);view.lastGrid=null;}
    updateArenaLayout();draw(states);return;
  }
  destroyViews();
  views = states.map((state, index) => {
    const container = $('board'+['A','B'][index]);
    const renderer = new RenderManager({ container, depth, enableStarfield: false, performancePreset: 'low' });
    renderer.ambientLight.intensity = 1.1;
    const observer = new ResizeObserver(() => renderer.handleResize()); observer.observe(container);
    return { renderer, observer };
  });
  cameraManager=new CompetitionCameraManager(views.map(view=>view.renderer),{sync:false});cameraManager.cinematicReplay=recordingMode;cameraManager.restore(previousCameraState);
  updateArenaLayout();draw(states);
}
function updateArenaLayout() {
  if(embeddedView&&views.length)document.querySelector('.boards').dataset.cameraLayout='columns';
}

class PracticeAdapter extends LocalHeuristicAgentAdapter {
  async plan(context) { await new Promise(resolve=>setTimeout(resolve,0)); return {actions:super.plan(context),tokens:0}; }
}
function configuredSnapshot(kind) {
  if(typeof embeddedView!=='undefined' && embeddedView)return host?.configuration?.snapshot || (mode()==='practice'?practiceMatch({},$('practiceStrategy').value):snapshotMatch({},kind));
  return mode()==='practice'?practiceMatch(readSettings(),$('practiceStrategy').value):snapshotMatch(readSettings(),kind);
}
let starting = false;
async function start() {
  if (starting || current?.running || mode()==='replay' || ((streamView || publicEdition) && mode()==='live')) return;
  starting = true;
  pauseReplay();
  try {
    let snapshot, adapters, ledger, owner, operatorMatchId;
    const live=mode()==='live';
    human=null;
    if(live) {
      if(typeof embeddedView!=='undefined' && embeddedView) {
        snapshot=host.configuration.snapshot;adapters=host.adapters();
      } else {
        owner=sessionOwner(); if(!owner) throw Error('OPEN_ARENA_FROM_API_SETTINGS');
        const session=await owner.create({mode:$('liveKind').value},document);
        ({snapshot,adapters,ledger}=session);operatorMatchId=session.matchId;
      }
      adapters=adapters.map(a=>a || (human=new HumanArenaAdapter()));
    } else {
      snapshot=configuredSnapshot();
      const mirror=$('practiceStrategy').value==='mirror';
      adapters=snapshot.players.map((player,index)=>player.provider==='human'?(human=new HumanArenaAdapter()):new PracticeAdapter(['A','B'][index],{strategy:!mirror&&index&&$('practiceStrategy').value!=='human'?'stack-safe':'balanced',evaluation:mirror?'legacy':'engine'}));
    }
    const players=live?snapshot.players:practicePlayers(); identities(players);
    describeMode(mode(), snapshot);
    current?.destroy();
    current=new VisualArenaMatch({...((host?.configuration?.matchId||operatorMatchId)?{matchId:host?.configuration?.matchId||operatorMatchId}:{}),seed:snapshot.seed,depth:snapshot.depth,pieces:snapshot.pieces,mode:snapshot.mode,targetScore:snapshot.targetScore,difficulty:snapshot.difficulty,
      timeLimitMs:snapshot.timeLimitMs,decisionDeadlineMs:snapshot.decisionDeadlineMs,players,adapters,placementChoices:live,autoReconnect:live,onCheckpoint:live?saveGameplay:undefined,
      actionDelayMs:live && !matchMedia('(prefers-reduced-motion: reduce)').matches?100:0,
      onUpdate:states=>{draw(states);syncMatchControls();if(live&&current?.running){$('status').textContent=liveMatchStatus();if(panis&&panis.paused!==current.paused)panis.setPaused(current.paused);}if(owner) states.forEach((state,index)=>{
        const badge=state.status.includes('MODEL READY')?'MODEL READY':state.status==='TIMEOUT'?'TIMEOUT':state.status==='ERROR'?'ERROR':null;
        try{if(badge && snapshot.players[index].sourceSide)owner.setStatus(snapshot.players[index].sourceSide,badge);}catch{/* Settings closed. */}
      });}});
    presentation?.cues([],{effects:false});
    panis?.reset();
    report=null;replayData=null;replayRound=0;pendingRound=null;$('replayStatus').textContent='Match running · Replay available after Stop or finish.';seen=[0,0];$('moves').replaceChildren();$('raceEvents').replaceChildren();
    mount(current.states,snapshot.depth);$('start').disabled=true;$('mode').disabled=true;$('stop').disabled=false;$('export').disabled=true;$('exportMatchReport').disabled=true;
    $('status').textContent=live?'LIVE · Independent model decisions in progress.':'PRACTICE · Offline competition running.';
    panis?.begin();
    runningMatch=current.run();
    const result=await runningMatch; report=immutableConfiguration(structuredClone(result));
    let archiveFailed=false;
    if(report.status==='completed'){
      await archivePlayedGame(report,{playedHere:true,rewardsEnabled:EDITION.id==='full'}).catch(()=>{archiveFailed=true;});
    }
    if(live){
      if(report.status==='completed'){clearMatchCheckpoint(report.matchId);savedCheckpoint=hasMatchCheckpoint();}
      else saveGameplay(report);
    }
    const calls=ledger?.snapshot().calls || 0;
    $('status').textContent=describeResult(report)+' · '+(typeof embeddedView!=='undefined' && embeddedView && live?'Provider ledger held by parent':calls+' requests dispatched')+' · '+matchModeLabel(mode(), players);
    if(owner && report.status!=='completed') for(const p of snapshot.players) if(p.sourceSide) {
      try { owner.setStatus(p.sourceSide,/timeout|time-cap/.test(report.reason)?'TIMEOUT':/relay|auth/.test(report.reason)?'OFFLINE':'ERROR'); } catch { /* Closing Settings must not change the result. */ }
    }
    renderEvents(report.events);
    prepareReplay(report);$('export').disabled=false;$('exportMatchReport').disabled=false;
    if(archiveFailed)$('replayStatus').textContent+=' Played Games storage is unavailable. Export the match report to keep a copy.';
  } catch(error) {
    if(error.message==='CLOUD_START_CANCELLED'){$('status').textContent='Cloud start cancelled. No provider request sent.';return;}
    if(error.code==='MODEL_UNTESTED'){$('status').textContent='Verify the exact model for each cloud player in API Settings, then start again.';return;}
    const allowed=['OPEN_ARENA_FROM_API_SETTINGS','BILLABLE_CONSENT_REQUIRED_IN_SETTINGS','SAVE_SETTINGS_BEFORE_START','AUTH_REQUIRED_IN_SETTINGS','UNSUPPORTED_ADAPTER','PUBLIC_DISABLED'];
    $('status').textContent='OFFLINE · '+(['A','B'].includes(error.side)?'AI '+error.side+' verification · ':'')+(Object.hasOwn(REQUEST_STATUSES,error.code)?error.code:allowed.includes(error.message)?error.message:'MATCH_START_FAILED')+' · Check API Settings.';
  } finally {starting=false;runningMatch=null;human=null;$('start').disabled=false;$('mode').disabled=false;$('stop').disabled=true;}
}
async function stopMatch(){panis?.clear();current?.cancel();pauseReplay();await runningMatch;syncMatchControls();}
function syncMatchControls(){
  $('pauseMatch').disabled=!current?.running||!!current.paused;
  $('resumeMatch').disabled=!current?.running||!current.paused||(current.suspended&&!current.canContinue);
  $('authorizeContinuation').hidden=!current?.needsAuthorization;
  if($('openSavedCheckpoint'))$('openSavedCheckpoint').disabled=!savedCheckpoint||starting||!!current?.running;
  $('restartMatch').disabled=mode()==='replay';
  for(const button of document.querySelectorAll('[data-move]'))button.disabled=!human?.submit||!!current?.paused;
}
function describeResult(value) {
  const actions=value.players.reduce((sum,p)=>sum+p.actions.length,0);
  if(value.reason==='decision-unrecoverable')return 'MATCH FAILED · The interrupted decision could not be recovered safely · No winner';
  if(value.reason==='time-cap')return 'MATCH STOPPED · Match time limit reached · No winner';
  if(value.status==='failed' && !actions) return 'MATCH FAILED — NO PLAYABLE ACTIONS RECORDED · '+(/timeout/.test(value.reason)?'TIMEOUT':/relay-unavailable/.test(value.reason)?'OFFLINE':'ERROR')+' · '+value.reason;
  if(value.status==='failed') return 'MATCH FAILED · '+value.reason+' · No winner';
  if(value.status==='stopped') return (value.reason==='cancelled'?'MATCH CANCELLED':'MATCH STOPPED')+' · '+value.reason+' · No winner';
  if(!value.winner && value.outcome?.reason==='piece-cap') return 'MATCH UNFINISHED · placement cap';
  return 'MATCH COMPLETED · '+(value.winner==='draw'?'DRAW':value.winner?value.winner+' WINS':'Solo finish')+' · '+value.outcome.reason;
}
function pauseReplay() { recordingPlaying=false;mediaGate.pause();panis?.setPaused(true);if(typeof cameraManager!=='undefined'&&cameraManager)cameraManager.clearShotPaused=true;clearTimeout(replayTimer);replayTimer=null;$('pauseReplay').disabled=true; }
function prepareReplay(value) {
  replayBonuses?.destroy();replayBonuses=null;
  replayStates=[];
  try {
    replayData=replayRace(value,{collectFrames:true});
    const playable=value.players.some(p=>p.actions.length);
    $('replayRound').max=value.rounds.length;$('replayRound').disabled=!playable;
    $('playReplay').disabled=!playable;$('restartReplay').disabled=!playable;
    $('replayStatus').textContent=playable?'LOCAL CONSISTENT · Accepted actions, boards, scores and outcome reconstructed.':describeResult(value);
    replayRound=0;pendingRound=null;
  } catch {replayData=null;$('playReplay').disabled=true;$('restartReplay').disabled=true;$('replayRound').disabled=true;$('replayStatus').textContent='Replay rejected: inconsistent actions, board, score, outcome or events.';}
}
function seek(round) {
  if(!replayData || current?.running) return;
  recordingStarting++;mediaGate.cancel();recordingFinishing=false;pauseReplay();panis?.clear();current?.destroy();current=null;pendingRound=null;
  if(typeof cameraManager!=='undefined')cameraManager?.endClearShot();
  describeMode('replay', {mode:report.challenge.mode,targetScore:report.target});
  replayRound=Math.max(0,Math.min(report.rounds.length,round));
  const states=replayData.frames[replayRound].map((snapshot,index)=>{
    const environment=createArenaEnvironment(report.challenge);environment.engine.deserialize(snapshot.board);
    // Arena tape position is validated replay metadata, separate from the generic save.
    environment.engine.streamCursor=snapshot.streamCursor;
    const state={environment,pieces:snapshot.pieces,actions:structuredClone(snapshot.actions),tokens:report.players[index].tokens,usageKnown:report.players[index].tokens!==null,status:'Replay · round '+replayRound,clearedCells:[]};
    environment.engine.on('clearGeometry',cells=>state.clearedCells.push(...cells));
    environment.engine.on('pieceLock',()=>state.pieces++);return state;
  });
  replayBonuses?.destroy();replayBonuses=report.challenge.rulesVersion===AI_RULES_VERSION?new SharedBonusManager(states.map(s=>s.environment.engine),{seed:report.challenge.seed,round:Math.min(replayRound,replayData.committedRounds??report.rounds.length)}):null;
  seen=[0,0];mount(states,report.depth);previews=states.map(s=>s.environment);replayStates=states;
  renderEvents.bonusSeen=new Set();identities(report.players);updateReplayPosition({effects:false});
  if(replayRound===0)panis?.reset();
}
let replayStates=[];
function updateReplayPosition({effects=true} = {}) {
  $('replayRound').value=replayRound;$('replayPosition').textContent=replayRound+' / '+report.rounds.length;
  $('status').textContent=replaySummary();
  renderEvents(replayData.events.filter(e=>e.round<=replayRound),{effects});
  window.dispatchEvent(new CustomEvent('tetrais-arena-replay',{detail:{presentation:effects?'play':'restore',round:replayRound,atMs:replayRound*1000,events:replayData.events.filter(e=>e.round===replayRound)}}));
}
function replaySummary(){return replayRound>=report.rounds.length?describeResult(report)+' · REPLAY · Recorded outcome':'REPLAY · Round '+replayRound+'/'+report.rounds.length+' · Recorded result: '+(report.winner==='draw'?'Draw':report.winner?report.winner+' wins':'No winner');}
function scoreStops(){
  const rounds=report?.rounds.length||0;
  const clears=replayData?.events.filter(event=>event.type==='clear').map(event=>event.round)||[];
  return {previous:clears.findLast(round=>round<replayRound)??0,next:clears.find(round=>round>replayRound)??rounds};
}
function seekScore(direction,gesture){
  if(!replayData||current?.running)return;
  const {previous,next}=scoreStops();
  const round=direction<0?previous:next;
  if(round===replayRound)return;
  $('mode').value='replay';
  seek(round);
  if(panis?.enabled)void panis.previewScore(replayData.events,replayRound,report.target,gesture);
}
function playbackStep() {
  replayTimer=null;
  if(!replayData || replayRound>=report.rounds.length) {pauseReplay();return;}
  if(!pendingRound) pendingRound={counts:report.rounds[replayRound],used:report.players.map(()=>0),offsets:report.players.map((_,side)=>report.rounds.slice(0,replayRound).reduce((sum,r)=>sum+r[side],0))};
  for(const [side,state] of replayStates.entries()) {
    if(pendingRound.used[side]>=pendingRound.counts[side]) continue;
    const action=report.players[side].actions[pendingRound.offsets[side]+pendingRound.used[side]++];
    const result=state.environment.step(action);
    if(!result.actionSucceeded) {pauseReplay();throw Error('Validated replay action could not be reconstructed');}
    state.actions.push({...result.action});state.status='Replay · round '+(replayRound+1)+' · action '+pendingRound.used[side];
  }
  draw(replayStates);
  if(pendingRound.used.every((count,side)=>count===pendingRound.counts[side])) {
    replayRound++;
    if(replayRound<=(replayData.committedRounds??report.rounds.length))replayBonuses?.advanceRound();
    pendingRound=null;updateReplayPosition();
  }
  if(replayRound<report.rounds.length) {$('pauseReplay').disabled=false;schedulePlayback();}
  else {$('status').textContent=describeResult(report)+' · REPLAY · Recorded outcome';if(recordingMode)finishRecording();else pauseReplay();}
}
function playReplay() {
  if(!replayData || current?.running || !report.players.some(p=>p.actions.length))return;
  $('mode').value='replay';$('practiceChoice').hidden=true;$('liveChoice').hidden=true;$('start').hidden=true;
  $('humanControls').hidden=true;
  if(recordingFinishing){panis?.setPaused(false);recordingPlaying=true;recordingBeat();mediaGate.resume();return;}
  if(!replayStates.length || replayRound>=report.rounds.length) seek(0);
  pauseReplay();mediaGate.cancel();$('pauseReplay').disabled=false;
  if(replayRound===0&&!pendingRound)panis?.begin();else panis?.setPaused(false);
  // Leave round zero visible before the first action. Each later tick applies
  // accepted moves through the same engine step; media never drives this clock.
  recordingPlaying=recordingMode;schedulePlayback();
}
let recordingCameraPrevious=null;
function applyRecordingCamera(active){
  document.body.classList.toggle('arena-stream-cursor',active);
  if(embeddedView)setRecordingCursorTrail(document.querySelector('.boards'),active);
  if(!cameraManager)return;
  if(active){
    if(!recordingCameraPrevious)recordingCameraPrevious=cameraManager.snapshot();
    cameraManager.command({op:'options',settings:{profile:'arena',sync:false,autoRotate:true,eventFocus:true}});
    cameraManager.command({op:'action',side:0,action:'reset'});
    cameraManager.command({op:'action',side:0,action:'balanced'});
    cameraManager.command({op:'options',settings:{autoZoom:true,sync:false}});
  }else if(recordingCameraPrevious){cameraManager.restore(recordingCameraPrevious);recordingCameraPrevious=null;}
  cameraControls?.update(cameraManager.snapshot());
}
function schedulePlayback(){
  const next=()=>{if(recordingMode&&!recordingPlaying)return;replayTimer=setTimeout(playbackStep,Math.max(16,Number($('replayPace').value)/8));};
  if(recordingMode){recordingPlaying=true;mediaGate.resume();mediaGate.hold(recordingBeat(),next);}else next();
}
function recordingBeat(){
  const camera=typeof cameraManager!=='undefined'?cameraManager:null;
  if(camera)camera.clearShotPaused=false;
  return Promise.all([panis?.active?.finished,camera?.clearShot?.done]);
}
function finishRecording(){
  recordingFinishing=true;recordingPlaying=true;mediaGate.resume();
  mediaGate.hold(recordingBeat(),()=>{
    mediaGate.hold(panis?.winner(report.winner),()=>{recordingFinishing=false;pauseReplay();});
  });
}
function setRecordingMode(value){
  recordingStarting++;pauseReplay();mediaGate.cancel();recordingFinishing=false;recordingMode=!!value;
  if(typeof cameraManager!=='undefined'&&cameraManager){cameraManager.endClearShot();cameraManager.cinematicReplay=recordingMode;}
  if(desk)desk.panel.querySelector('[data-action="pacing"]').value=recordingMode?'recording':'normal';
  panis?.restore(replayData?.events.filter(e=>e.round<=replayRound)||[],{target:report?.target||0});
}
async function startRecording(gesture,{restart=true}={}){
  if(!panis||!replayData||current?.running)return;
  setRecordingMode(true);
  if(restart)seek(0);
  else if(replayRound===0&&!pendingRound)panis.reset();
  const version=++recordingStarting;
  configurePresentation({...presentationPreferences,commentary:'video'});
  $('presentationCommentary').value='video';panis?.enableSound(gesture,{recording:true});
  if(panis&&!panis.catalog)await panis.ready;
  if(version!==recordingStarting||!presentationActive)return;
  playReplay();
}
async function importReplay(file) {
  if(current?.running) return;
  if(!file || file.size>20000000) throw Error('Choose a replay smaller than 20 MB');
  const input=JSON.parse(await file.text());
  const candidate=importMatchExport(input).recording;
  loadArchivedReplay(candidate,{autoplay:true});
  await archivePlayedGame(input).catch(()=>{$('replayStatus').textContent='Replay loaded. Played Games storage is unavailable.';});
}
function loadArchivedReplay(candidate,{autoplay=false}={}) {
  if(starting||current?.running)throw Error('Arena is busy');
  pauseReplay();
  const verification=replayRace(candidate,{collectFrames:true});
  report=immutableConfiguration(candidate);replayData=verification;prepareReplay(report);
  $('mode').value='replay';updateMode();seek(0);$('export').disabled=false;$('exportMatchReport').disabled=false;
  $('status').textContent=replaySummary();
  if(autoplay&&!recordingMode&&report.status==='completed'&&report.players.some(p=>p.actions.length))playReplay();
}
function renderEvents(events, {effects=true} = {}) {
  const bonusSeen=renderEvents.bonusSeen??=new Set();
  if(!effects)renderEvents.bonusSeen=new Set(events.map(event=>event.index));
  if(effects)for(const event of events)if(event.type==='bonus'&&!bonusSeen.has(event.index)){bonusSeen.add(event.index);views[['A','B'].indexOf(event.player)]?.hud?.bonus?.earned(event.multiplier,{effects});}
  if(typeof presentation!=='undefined')presentation?.cues(events,{effects});
  const replay=(panis||typeof cameraManager!=='undefined')&&mode()==='replay';
  if(panis){
    const target=(replay?report?.challenge.mode:current?.challenge.mode)==='fixed-placement'?0:(report?.target??current?.target??0);
    panis.cues(events,{effects,target,deferWinner:replay&&recordingMode});
  }
  if(typeof cameraManager!=='undefined'&&cameraManager){
    if(replay&&recordingMode&&effects){
      const cue=panis?.active?.key;
      const side=cue==='bonus-reached'?['A','B'].indexOf(events.findLast(event=>event.type==='bonus')?.player):['lead-a','lead-b'].indexOf(cue);
      if(side>=0)cameraManager.stageClear(side,replayStates[side]?.clearedCells||[],{highlight:presentationPreferences.effects});
    }else cameraManager.observeEvents(events,{effects});
  }
  if(effects)for(const state of replayStates)state.clearedCells.length=0;
  if (typeof streamPreview !== 'undefined'&&presentationPreferences.commentary!=='video') streamPreview?.cues(events,{effects});
  $('raceEvents').replaceChildren();
  for (const event of events) {
    const li = document.createElement('li');
    const detail = event.detail;
    const summary = event.type === 'clear' ? event.player+' +'+detail.points+' points → '+detail.score+' · '+detail.totalCleared+' clear units'+(detail.bonusRewardApplied?' · '+detail.bonusMultiplier+'× bonus':'')
      : event.type === 'bonus' ? event.player+' earns '+event.multiplier+'× bonus ('+event.points+' points on this clear)'
      : event.type === 'bonus-start' ? event.player+' challenge: '+detail.description+' · '+detail.reward+'× · '+detail.duration+' simulation seconds'
      : event.type === 'bonus-end' ? event.player+' bonus challenge ended'
      : event.type === 'lead-change' ? (event.to === 'draw' ? 'Scores tied' : event.to+' takes the lead by '+event.margin)+' · '+event.scores.join(' / ')
      : event.type === 'finish' ? (event.reason === 'piece-cap' ? 'Unfinished: placement cap' : event.winner === 'draw' ? 'Draw: '+event.reason : (event.winner || 'Session')+' finish: '+event.reason)+' · '+event.scores.join(' / ')
      : event.type;
    li.textContent = (event.atMs/1000).toFixed(1)+'s · round '+event.round+' · '+summary;
    $('raceEvents').append(li);
  }
}

async function loadDemo(depth){
  const version=++demoLoad;
  setRecordingMode(EDITION.id==='full');
  try {
    const file=depth===2?'panis-ludi-demo-depth2.json':'panis-ludi-race.json';
    const response=await fetch('../replays/'+file);
    if(!response.ok)throw Error('Missing demo replay');
    const text=await response.text();
    if(version!==demoLoad||current?.running)return;
    await importReplay({size:text.length,text:async()=>text});
    if(recordingMode)cameraManager?.command({op:'options',settings:{profile:'arena',autoRotate:true,autoZoom:true,eventFocus:true}});
    if(EDITION.id==='full')desk?.setDemoDepth(depth);
  }catch{
    if(version===demoLoad)$('replayStatus').textContent='Demo replay unavailable; import a validated local record.';
  }
}

try {
  boardSizing=new ArenaBoardSizingManager(document.querySelector('.boards'));
  layoutObserver=new ResizeObserver(updateArenaLayout);layoutObserver.observe(document.querySelector('.boards'));
  for(const side of ['A','B']) {
    const facts=document.createElement('div');facts.className='competitor-facts';
    for(const name of ['clearUnits','nextName']) {const value=document.createElement('span');value.id=name+side;facts.append(value);}
    $('board'+side).before(facts);
  }
  presentation=new ArenaPresentationManager(document.querySelector('.boards'),{reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches});
  if(!embeddedView)desk=initializeArenaDesk({get:$,transport:(action,gesture)=>{
    if(mode()==='replay'){
      if(action==='restart'){
        if(recordingMode&&panis&&panis.sound===undefined)void startRecording(gesture);
        else $('restartReplay').click();
      }else if(replayTimer!==null||recordingPlaying)pauseReplay();
      else if(recordingMode&&panis&&panis.sound===undefined)void startRecording(gesture,{restart:false});
      else playReplay();
    }else if(action==='restart')$('restartMatch').click();
    else if(current?.running){if(current.paused)resumeMatch();else pauseMatch();}else void start();
  },onRecordingStart:EDITION.id==='full'?(gesture=>void startRecording(gesture)):null,onRecordingMode:setRecordingMode,onMatchSettings:updateMode,onRecordingView:applyRecordingCamera,
    onStep:seekScore,onDemoDepth:depth=>void loadDemo(depth)});
  if(!embeddedView)initializePlayedGames($('arenaHighScores'), {openReplay:loadArchivedReplay});
  const controlsHost=embeddedView?window.parent.document.getElementById('arenaCommentatorDesk'):document.getElementById('commentatorDesk');
  panis=createPanisCommentator(document.querySelector('.boards'),{controlsHost});
  if(EDITION.id==='full')$('presentationCommentary').add(new Option('Panis & Ludi video','video'));
  if(embeddedView) {
    document.body.classList.add('embedded-view');
    for(const node of document.querySelectorAll('.arena-toolbar,.replay-timeline,#configSummary,#advancedResults,.player-stats,footer,#settingsLink'))node.remove();
    document.querySelector('main>header').remove();$('status').remove();
    host=initializeEmbeddedArena({
      humanAction:(action,round)=>!!current?.running&&!current.paused&&round===current.timeline.round&&!!human?.submit?.(action),
      preferences:configurePresentation,recordingCamera:applyRecordingCamera,recordingMode:setRecordingMode,recordingStart:muted=>void startRecording(!muted),
      pauseMatch,resumeMatch,authorizeContinuation,openSavedCheckpoint,
      camera:payload=>{if(!cameraManager)throw Error('NOT_READY');return cameraManager.command(payload);},
      presentation:active=>{presentationActive=active;if(!active){recordingStarting++;pauseReplay();mediaGate.cancel();cameraManager?.endClearShot();}panis?.setVisible(active);if(active)for(const view of views)view.renderer.handleResize();},
      running:()=>!!current?.running,
      configure:value=>{$('mode').value=value.mode;$('practiceStrategy').value=value.strategy;$('liveKind').value=value.liveKind;updateMode();},
      start,stop:stopMatch,play:playReplay,pause:pauseReplay,
      restart:()=>{seek(0);playReplay();},seek:round=>{$('mode').value='replay';seek(round);},scoreSeek:direction=>seekScore(direction,true),
      pace:ms=>{$('replayPace').value=String(ms);},
      load:(record,{paused})=>loadArchivedReplay(record,{autoplay:!paused}),
      record:()=>report,
      state:()=>({human:human&&current?.running?{side:'A',ready:!!human.submit&&!current.paused,round:current.timeline.round,turnLimitMs:current.challenge.perDecisionDeadlineMs,actionsLeft:Math.max(0,20-(human.actionsUsed||0))}:null,clock:COMPETITION_CLOCK,mode:mode(),running:!!current?.running,paused:!!current?.paused,suspended:!!current?.suspended,canContinue:!!current?.canContinue,needsAuthorization:!!current?.needsAuthorization,preferences:presentationPreferences,replaying:replayTimer!==null||recordingPlaying,recordingMode,round:current?.running?current.timeline.round:replayRound,rounds:current?.running?current.challenge.piecesPerAgent:report?.rounds.length||0,
        recordedConfiguration:report?{targetScore:report.target,difficulty:report.challenge.difficulty,depth:report.depth,challenge:report.challenge.mode,pieces:report.challenge.piecesPerAgent,seed:report.seed}:null,
        status:$('status').textContent,replayStatus:$('replayStatus').textContent,canReplay:!!replayData&&!!report?.players.some(p=>p.actions.length),canExport:!!report,savedCheckpoint,
        commentaryAudible:!!panis?.audible,boardRatio:boardSizing?.current??.5,
        players:(current?.states||replayStates).map((s,index)=>({id:['A','B'][index],provider:s.provider||report?.players[index]?.provider||'',model:s.model||report?.players[index]?.model||'',name:views[index]?.hud?.subtitle?.textContent||'',score:s.environment.engine.score,pieces:s.pieces,lines:s.environment.engine.linesCleared,tokens:s.usageKnown?s.tokens:null,connections:(current?.telemetry.connections[index]||report?.execution?.players[index]?.connections||[]).slice(-6)})),camera:cameraManager?.snapshot()||null})
    });
  }
  if(!embeddedView){const panel=document.createElement('section');panel.setAttribute('aria-label','Arena camera controls');$('arenaCameraDesk').append(panel);cameraControls=initializeCameraControls(panel,{onCommand:payload=>cameraManager?.command(payload)});window.addEventListener('tetrais-camera-change',event=>{if(event.detail.id===cameraManager?.id)cameraControls.update(event.detail.state);});}
  const requested=query.get('mode');
  if(['live','battle','human','pilot'].includes(requested)) {$('mode').value='live';if(['human','pilot'].includes(requested))$('liveKind').value=requested;}
  if(requested==='replay')$('mode').value='replay';
  if(streamView || publicEdition) {$('mode').value='practice';for(const option of [...$('mode').options])if(option.value==='live')option.remove();}
  if(streamView) {
    document.body.classList.add('spectator-view');$('settingsLink').remove();
    streamPreview=new StreamPreviewManager({});
    if(desk){document.querySelector('.arena-playfield').append(document.querySelector('.boards'));desk.panel.querySelector('[data-group="commentary"]').append(streamPreview.panel);desk.panel.querySelector('[data-slot="status"]').append(streamPreview.caption);}
  }
  if(!embeddedView){
    initializeModelLighting($('standaloneModelLighting'));
    // Same playlist and persisted selection/volume as the main TETRΔIS soundtrack controls.
    soundtrack=$('backgroundMusic');
    void initMusicPlaylist(desk.musicControls).then(controller=>desk.connectMusic(controller));
    desk.mountHelp();
    initializeScoreLogPanel(()=>{
      const readPlayers=states=>states.map((state,side)=>{
        const id=['A','B'][side],subtitle=views[side]?.hud?.subtitle;
        const name=subtitle&&!subtitle.hidden?subtitle.textContent:$('name'+id).textContent;
        return {name:id+' · '+name,score:state.environment.engine.score,lines:state.environment.engine.linesCleared,pieces:state.pieces};
      });
      if(mode()==='replay'&&replayData&&report){
        return {arenaActive:true,replay:{frames:replayData.frames,round:replayRound,players:readPlayers(replayStates),seek}};
      }
      const arena=current&&{matchId:current.matchId,mode:mode(),players:readPlayers(current.states)};
      return {arenaActive:true,arena};
    });
    try{const saved=readArenaPreferences();if(saved)configurePresentation(saved);}catch{/* Defaults survive unavailable storage. */}
    $('presentationEffects').checked=presentationPreferences.effects;$('presentationCommentary').value=presentationPreferences.commentary;
    for(const id of ['presentationEffects','presentationCommentary'])$(id).addEventListener('change',()=>{try{writeArenaPreferences({effects:$('presentationEffects').checked,commentary:$('presentationCommentary').value});}catch{}});
  }
  $('mode').addEventListener('change',updateMode);$('liveKind').addEventListener('change',updateMode);$('practiceStrategy').addEventListener('change',updateMode);
  $('start').addEventListener('click',start);$('stop').addEventListener('click',stopMatch);
  $('pauseMatch').addEventListener('click',pauseMatch);$('resumeMatch').addEventListener('click',resumeMatch);
  $('authorizeContinuation').addEventListener('click',()=>void authorizeContinuation());
  $('openSavedCheckpoint').addEventListener('click',()=>void openSavedCheckpoint().catch(()=>{$('replayStatus').textContent='Saved gameplay could not be opened.';}));
  $('restartMatch').addEventListener('click',async()=>{await stopMatch();await start();});
  for(const id of ['presentationEffects','presentationCommentary'])$(id).addEventListener('change',()=>{configurePresentation({effects:$('presentationEffects').checked,commentary:$('presentationCommentary').value});});
  $('playReplay').addEventListener('click',playReplay);$('pauseReplay').addEventListener('click',pauseReplay);
  $('restartReplay').addEventListener('click',()=>{seek(0);playReplay();});
  $('replayRound').addEventListener('input',()=>{$('mode').value='replay';seek(Number($('replayRound').value));});
  $('importReplay').addEventListener('change',async e=>{try{await importReplay(e.target.files[0]);}catch{$('replayStatus').textContent='Replay rejected: invalid or inconsistent record.';$('playReplay').disabled=true;$('restartReplay').disabled=true;$('replayRound').disabled=true;replayData=null;}finally{e.target.value='';}});
  $('export').addEventListener('click',()=>{if(report)downloadMatchExport(report,{legacy:true});});
  $('exportMatchReport').addEventListener('click',()=>{if(report)downloadMatchExport(report);});
  $('fullscreen').addEventListener('click',()=>{if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>{$('status').textContent='Use your browser fullscreen control.';});});
  const moves={left:{type:'move',dx:-1,dy:0,dz:0},right:{type:'move',dx:1,dy:0,dz:0},back:{type:'move',dx:0,dy:0,dz:-1},front:{type:'move',dx:0,dy:0,dz:1},rotate:{type:'rotate',axis:'z'},drop:{type:'hardDrop'}};
  for(const button of document.querySelectorAll('[data-move]'))button.addEventListener('click',()=>human?.submit?.(moves[button.dataset.move]));
  document.addEventListener('keydown',e=>{if(!human || e.target.closest('input,select,textarea,button,[contenteditable="true"]') || e.ctrlKey || e.metaKey || e.altKey)return;const action=({arrowleft:moves.left,arrowright:moves.right,arrowup:moves.back,arrowdown:moves.front,' ':moves.drop,q:{type:'rotate',axis:'-z'},e:moves.rotate,w:{type:'rotate',axis:'x'},s:{type:'rotate',axis:'-x'},a:{type:'rotate',axis:'y'},d:{type:'rotate',axis:'-y'}})[e.key.toLowerCase()];if(action){e.preventDefault();human.submit(action);}});
  window.addEventListener('storage',e=>{if(!embeddedView && e.key===SETTINGS_KEY && !starting && !current?.running && mode()!=='replay')updateMode();});
  window.addEventListener('pagehide',()=>{recordingStarting++;mediaGate.cancel();recordingPlaying=false;presentationActive=false;layoutObserver?.disconnect();boardSizing?.destroy();cameraControls?.destroy();pauseReplay();current?.destroy();presentation?.destroy();panis?.destroy();desk?.destroy();soundtrack?.pause();streamPreview?.cleanup();destroyViews();cancelAnimationFrame(frame);});
  updateMode();
  if(requested==='demo')void loadDemo(EDITION.id==='full'&&query.get('depth')==='2'?2:1);
  cameraControls?.update(cameraManager.snapshot());
  const animate=time=>{syncMatchControls();desk?.update({replay:mode()==='replay',playing:replayTimer!==null||recordingPlaying,ready:!!replayData,running:!!current?.running,paused:!!current?.paused,suspended:!!current?.suspended,canContinue:!!current?.canContinue,live:mode()==='live',round:replayRound,rounds:report?.rounds.length||0,commentaryAudible:!!panis?.audible});if(presentationActive && !document.hidden)for(const view of views)if(time-(view.lastRendered??-Infinity)>=view.renderer.frameInterval){view.lastRendered=time;view.renderer.render(time);}frame=requestAnimationFrame(animate);};frame=requestAnimationFrame(animate);
} catch {$('status').textContent='ERROR · Arena initialization failed. Check WebGL and required local assets.';$('start').disabled=true;}
