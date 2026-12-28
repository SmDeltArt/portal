import {EDITION} from '../config/edition.js';
import {REQUEST_STATUSES} from '../arena/request-status.js';
import { importMatchExport, downloadMatchExport } from '../arena/MatchRecording.js';
import { ARENA_FRAME_PROTOCOL, ArenaFrameChannel, frameError } from '../arena/arena-frame-channel.js';
import { arenaOverrides, publicMatchSnapshot } from '../arena/arena-frame-configuration.js';
import { ArenaDecisionBroker } from '../arena/arena-decision-broker.js';
import { readSettings, snapshotMatch, matchModeLabel, SETTINGS_KEY } from '../../arena/settings/match-configuration.js';
import { practiceMatch } from '../arena/competition-configuration.js';
import { replayRace } from '../arena/RaceReplay.js';
import { validateArenaPreferences } from './ArenaPresentationManager.js';
import { initializeCameraControls } from './CameraControls.js';
import {ArenaRecordingView} from './ArenaRecordingManager.js';
import {initializePlayedGames} from './PlayedGamesPanel.js';
import {archivePlayedGame} from '../arena/PlayedGames.js';

const generation=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
export function initializeArenaPanel({apiSettings,panelLayout,getMusic=()=>null,onOpen=()=>{}}) {
  const $=id=>document.getElementById(id), frame=$('arenaFrame'),stage=$('arenaStage');
  const url=new URL('./arena/battle/index.html?view=embedded',location.href),broker=new ArenaDecisionBroker();
  const query=new URLSearchParams(location.search);
  const modeQuery=query.get('mode')||(query.get('')==='mode=demo'?'demo':null);
  const demo=EDITION.id==='full'&&['arena','demo'].includes(modeQuery);
  const playOnLoad=modeQuery==='arena'&&query.get('autoplay')!=='0';
  if(EDITION.id==='full')$('arenaCommentary').add(new Option('Panis & Ludi video','video'));
  let recordingPanelHome=null;
  const recordingView=new ArenaRecordingView(document.querySelector('.container'),{onChange:active=>{
    if(channel)void invoke('recordingCamera',{active});
    const panel=$('music-settings-container'),modal=$('tutorial-screen');
    if(active&&!panelLayout.desktop&&!recordingPanelHome){recordingPanelHome={parent:panel.parentElement,next:panel.nextSibling,display:modal.style.display};document.querySelector('.table-column').append(panel);modal.style.display='none';}
    else if(!active&&recordingPanelHome){recordingPanelHome.parent.insertBefore(panel,recordingPanelHome.next);modal.style.display=recordingPanelHome.display;recordingPanelHome=null;}
    if(!active){panelLayout.desktop=null;panelLayout.updateLayout();}
    $('arenaRecordingView').setAttribute('aria-pressed',String(active));$('arenaRecordingView').textContent=active?'Exit Recording View':'Recording View';
    if(active){for(const group of $('tutorial-arena').querySelectorAll(':scope>.arena-settings-group'))group.open=['Replay','Commentary and Sound'].includes(group.querySelector('summary')?.textContent);panelLayout.setActiveView('arena');$('music-settings-container').hidden=false;document.documentElement.removeAttribute('data-panel-closed');}
    placeGraph();
  }});
  const matchGroup=$('arenaMode').closest('.arena-settings-group');
  const modeField=$('arenaMode').parentElement,toolbar=$('controlGrid'),toolbarHome=document.createComment('Arena toolbar position');
  toolbar.before(toolbarHome);modeField.className='arena-toolbar-only arena-toolbar-mode';
  modeField.firstChild.remove();
  $('arenaMode').setAttribute('aria-label','Arena mode');
  for(const entry of $('arenaMode').options)entry.textContent={practice:'Practice',live:'Live',replay:'Replay'}[entry.value];
  toolbar.insertBefore(modeField,$('toolbarArenaReplay'));
  const restart=document.createElement('button');restart.type='button';restart.id='toolbarArenaRestart';
  restart.className='settings-action-button arena-toolbar-only arena-score-step';
  restart.setAttribute('aria-label','Restart Arena');restart.title='Restart Arena';
  restart.innerHTML='<i class="fa-solid fa-rotate-left" aria-hidden="true"></i>';
  toolbar.insertBefore(restart,$('toolbarArenaReplay'));
  const footer=document.createElement('div');footer.id='arenaBoardFooter';footer.hidden=true;stage.append(footer);
  $('arenaContextPlay').hidden=true;$('arenaContextRestart').hidden=true;
  $('arenaContextRestart').after($('arenaStop'));matchGroup.before($('arenaStatus'));
  const replayExtra=document.createElement('details');replayExtra.innerHTML='<summary>Import and export</summary>';$('arenaImport').parentElement.before(replayExtra);
  const exportActions=document.createElement('div');exportActions.className='arena-actions';
  exportActions.append($('arenaExport'),$('arenaExportMatchReport'));
  replayExtra.append($('arenaImport').parentElement,exportActions);
  const pinned=document.createElement('div');pinned.className='arena-panel-pinned';$('tutorial-arena').prepend(pinned);pinned.append($('tutorial-arena').querySelector('h2'),$('arenaContextPlay').parentElement,$('arenaRecordingView').parentElement,$('arenaStatus'));
  const playlist=$('arenaMusicSettings'),playlistHome=document.createComment('Arena playlist position');
  playlist.before(playlistHome);
  const graph=$('scoreGraphPanel'),scoreButton=$('scorePanelButton'),graphHome=document.createComment('Score chart position');
  graph.before(graphHome);
  const graphFloat=document.createElement('button');graphFloat.type='button';graphFloat.className='arena-graph-float';
  const graphClose=document.createElement('button');graphClose.type='button';graphClose.className='arena-graph-close';
  graphClose.textContent='−';graphClose.setAttribute('aria-label','Collapse Arena Score');
  const graphHeader=graph.querySelector('header');graphHeader.append(graphFloat,graphClose);
  let graphOpen=true,graphFloating=false;
  const placeGraph=()=>{
    const showSidebar=recordingView.active||panelLayout.desktop&&!document.documentElement.hasAttribute('data-panel-closed')&&document.fullscreenElement!==stage;
    const belowBoards=active&&!showSidebar;
    footer.hidden=!belowBoards;
    if(belowBoards&&toolbar.parentElement!==footer)footer.append(toolbar);
    if(!belowBoards&&toolbar.parentElement===footer)toolbarHome.after(toolbar);
    cameraControls.placeBoardActions(belowBoards?footer:null);
    const gear=$('arenaControlsToggle'),gearHome=active&&!showSidebar?stage:$('arenaDeveloperFooter');
    if(gear.parentElement!==gearHome)gearHome.append(gear);
    const overlay=active&&graphOpen&&(!showSidebar||graphFloating)?frame.contentDocument?.querySelector('.boards'):null;
    graph.classList.toggle('arena-score-overlay',!!overlay);
    graph.classList.toggle('arena-score-sidebar',active&&showSidebar&&!overlay);
    if(overlay){if(graph.parentElement!==overlay)overlay.append(graph);}
    else if(active&&showSidebar)pinned.after(graph);
    else graphHome.after(graph);
    if(recordingView.active&&pinned.nextElementSibling!==playlist)pinned.after(playlist);
    if(!recordingView.active&&playlist.previousSibling!==playlistHome)playlistHome.after(playlist);
    graph.hidden=active&&(!graphOpen||!showSidebar&&!overlay);
    graphClose.hidden=!active;
    graphFloat.hidden=!active||!showSidebar;
    graphFloat.textContent=graphFloating?'↙':'↗';
    const floatLabel=graphFloating?'Dock Arena Score':'Float Arena Score';
    graphFloat.setAttribute('aria-label',floatLabel);graphFloat.title=floatLabel;
    scoreButton.setAttribute('aria-controls',active?'scoreGraphPanel':'tutorial-scoreRules');
    if(active)scoreButton.setAttribute('aria-pressed',String(!graph.hidden));
  };
  graphFloat.addEventListener('click',()=>{
    graphFloating=!graphFloating;placeGraph();
    graphFloat.focus({preventScroll:true});
  });
  const panelVisibility=new MutationObserver(placeGraph);
  panelVisibility.observe(document.documentElement,{attributes:true,attributeFilter:['data-panel-closed']});
  document.addEventListener('fullscreenchange',placeGraph);
  let drag;
  graphHeader.addEventListener('pointerdown',event=>{
    if(!graph.classList.contains('arena-score-overlay')||event.target.closest('button'))return;
    const box=graph.getBoundingClientRect(),parent=graph.parentElement.getBoundingClientRect();
    drag={x:event.clientX-box.left,y:event.clientY-box.top,parent,id:event.pointerId};
    graphHeader.setPointerCapture(event.pointerId);
  });
  graphHeader.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId)return;
    const {parent,x,y}=drag;
    const left=Math.max(0,Math.min(parent.width-graph.offsetWidth,event.clientX-parent.left-x));
    const top=Math.max(0,Math.min(parent.height-graph.offsetHeight,event.clientY-parent.top-y));
    graph.style.setProperty('--score-x',left+'px');graph.style.setProperty('--score-y',top+'px');
  });
  graphHeader.addEventListener('lostpointercapture',()=>{drag=null;});
  const collapseGraph=()=>{
    graphOpen=false;placeGraph();
    if(!panelLayout.desktop&&!recordingView.active)$('settingsButton').click();
    scoreButton.focus();
  };
  graphClose.addEventListener('click',()=>{
    if(!graph.classList.contains('arena-score-overlay')||matchMedia('(prefers-reduced-motion: reduce)').matches){collapseGraph();return;}
    graph.classList.add('arena-score-closing');
    graph.addEventListener('animationend',()=>{
      graph.classList.remove('arena-score-closing');
      collapseGraph();
    },{once:true});
  });
  scoreButton.addEventListener('click',event=>{
    if(!active)return;
    event.stopImmediatePropagation();
    graphOpen=!graphOpen;placeGraph();
    if(graphOpen&&!panelLayout.desktop&&!recordingView.active)$('closeTutorialButton').click();
  },{capture:true});
  panelLayout.media.addEventListener('change',()=>queueMicrotask(placeGraph));
  const gameButtons=new Map();
  const cameraControls=initializeCameraControls($('arenaCameraControls'),{onCommand:payload=>command('camera',payload),onFullscreen:()=>document.fullscreenElement?document.exitFullscreen():stage.requestFullscreen()});
  for(const id of ['settingsTableButton','apiSettingsLink'])$(id).addEventListener('click',()=>{if(!footer.hidden)$('settingsButton').click();});
  let channel=null,loaded=false,active=false,busy=false,state={},operation=0,ledgerCalls=0;
  let scoreFrames=null,scoreHistoryRequest=null;
  const loadRecord=async (record,{paused=false}={})=>{
    const {frames}=replayRace(record,{collectFrames:true});
    scoreFrames=frames;
    try {await command('loadReplay',paused?{record,paused:true}:{record});}
    catch(reason){scoreFrames=null;throw reason;}
  };
  initializePlayedGames($('arenaHighScores'), {openReplay:async record=>{
    if(busy||state.running)throw Error('Arena is busy');
    await loadRecord(record,{paused:true});
    $('arenaMode').value='replay';
    controls();
  }});
  let demoPending=demo,commentaryStarted=false,musicMode='paused',musicPlaying=false,autoMusicStarted=false,commentaryAudible=false;
  function restartAutoMusic(){
    if(musicMode!=='auto')return;
    autoMusicStarted=true;
    void Promise.resolve(getMusic()).then(music=>{if(active&&musicMode==='auto')music?.restart();});
  }
  function applyMusic(){
    void Promise.resolve(getMusic()).then(music=>{if(active&&music){if(musicMode==='play'||musicMode==='auto'&&autoMusicStarted)music.play();else music.pause();}});
  }
  $('arenaMusicMode').addEventListener('click',()=>{
    musicMode={paused:'play',play:'auto',auto:'paused'}[musicMode];
    autoMusicStarted=musicMode==='auto'&&musicPlaying;
    const label='Arena music · '+{paused:'Paused',play:'Play',auto:'Auto'}[musicMode];
    const button=$('arenaMusicMode');
    button.dataset.musicMode=musicMode;button.title=label;button.setAttribute('aria-label',label);
    button.firstElementChild.className='fa-solid '+{paused:'fa-music',play:'fa-volume-high',auto:'fa-rotate'}[musicMode];
    applyMusic();
  });
  const preferenceKey='tetrais:arena:presentation:v1';
  try{const saved=validateArenaPreferences(JSON.parse(localStorage.getItem(preferenceKey)));$('arenaEffects').checked=saved.effects;$('arenaCommentary').value=saved.commentary;}catch{/* Default local presentation. */}
  const preferences=()=>({effects:$('arenaEffects').checked,commentary:$('arenaCommentary').value});
  const error=reason=>{
    const {code}=frameError(reason);
    if(reason?.message==='CLOUD_START_CANCELLED')$('arenaStatus').textContent='Cloud start cancelled. No provider request sent.';
    else if(code==='MODEL_UNTESTED')$('arenaStatus').textContent='Verify the exact model for each cloud player in API Settings, then start again.';
    else $('arenaStatus').textContent=(['A','B'].includes(reason?.side)?'AI '+reason.side+' verification · ':'')+code+' · Check the Arena configuration or API Settings.';
  };
  const controls=()=>{
    const running=busy||!!state.running, ready=!!channel, replay=$('arenaMode').value==='replay';
    const waiting=!!state.suspended&&!state.canContinue;
    for(const id of ['arenaMode','arenaStrategy','arenaLiveKind','arenaFormat','arenaDepth','arenaTarget','arenaDifficulty','arenaPieces','arenaSeed','arenaImport'])$(id).disabled=running||(replay&&!['arenaMode','arenaImport'].includes(id));
    $('arenaStart').disabled=!ready||running||$('arenaMode').value==='replay';
    $('arenaMatchPause').disabled=!ready||!state.running||!!state.paused;
    $('arenaMatchResume').disabled=!ready||!state.running||!state.paused||waiting;
    $('arenaMatchResume').setAttribute('aria-label',state.suspended?'Play / Continue':'Resume match');
    $('arenaMatchResume').title=state.suspended?'Play / Continue':'Resume match';
    $('arenaAuthorizeContinuation').hidden=!state.needsAuthorization;
    $('arenaMatchRestart').disabled=!ready||busy||$('arenaMode').value==='replay';
    $('arenaTarget').disabled=running||replay||$('arenaFormat').value==='fixed-placement';
    $('arenaStop').disabled=!ready||!running;
    $('toolbarArenaPause').disabled=!ready||(replay&&!state.canReplay)||waiting;
    restart.disabled=!ready||busy||(replay&&!state.canReplay);
    $('toolbarArenaReplay').disabled=!replay||!state.canReplay||running||state.round<=0;
    $('toolbarArenaNext').disabled=!replay||!state.canReplay||running||state.round>=state.rounds;
    const playing=replay?state.replaying:state.running&&!state.paused;
    const pauseLabel=state.suspended?'Play / Continue':playing?(replay?'Pause replay':'Pause Arena'):(replay?'Play replay':state.running?'Resume Arena':'Start Arena');
    $('toolbarArenaPause').setAttribute('aria-label',pauseLabel);$('toolbarArenaPause').title=pauseLabel;$('toolbarArenaPause').dataset.playing=String(!!playing);$('toolbarArenaPause').querySelector('i').className='fa-solid '+(playing?'fa-pause':'fa-play');

    for(const id of ['arenaStart','arenaMatchPause','arenaMatchResume','arenaMatchRestart','arenaStop','arenaConfigure'])$(id).hidden=replay;
    $('arenaConfigure').hidden=replay||!EDITION.apiSettings;
    $('arenaMatchPause').hidden=replay||!!state.paused;$('arenaMatchResume').hidden=replay||!state.paused;
    $('arenaPause').hidden=!state.replaying;

    for(const id of ['arenaPlay','arenaRestart'])$(id).disabled=!ready||running||!state.canReplay;
    $('arenaPause').disabled=!ready||!state.replaying;
    $('arenaSeek').disabled=!ready||running||!state.canReplay;
    $('arenaExport').disabled=!ready||running||!state.canExport;
    $('arenaExportMatchReport').disabled=$('arenaExport').disabled;
    $('arenaOpenSavedCheckpoint').disabled=!ready||running||!state.savedCheckpoint;
    $('arenaStrategyField').hidden=$('arenaMode').value!=='practice';
    $('arenaLiveField').hidden=$('arenaMode').value!=='live';
    $('arenaMatchSummary').textContent=($('arenaFormat').value==='fixed-placement'?'Fixed placement':'Race to '+$('arenaTarget').value)+' · Depth '+$('arenaDepth').value+' · '+$('arenaDifficulty').value+' · '+$('arenaPieces').value+' cap';
  };
  const consume=value=>{
    if(!value || typeof value.running!=='boolean' || !Number.isInteger(value.round) || !Number.isInteger(value.rounds) || value.round<0 || value.rounds<0 || value.round>500 || value.rounds>500 || typeof value.status!=='string' || value.status.length>600)return;
    state=value;window.dispatchEvent(new CustomEvent('tetrais-arena-state',{detail:{mode:value.mode,running:value.running,round:value.round,matchId:value.matchId,players:(value.players||[]).map(p=>({id:p.id,provider:p.provider,model:p.model,score:p.score,lines:p.lines,pieces:p.pieces}))}}));
    if(value.mode==='replay'&&value.canReplay&&!scoreFrames&&!scoreHistoryRequest)loadScoreHistory();
    if(Number.isFinite(value.boardRatio)&&value.boardRatio>0&&value.boardRatio<1)footer.style.setProperty('--arena-footer-columns','minmax(0,'+value.boardRatio+'fr) minmax(0,'+(1-value.boardRatio)+'fr)');
    const audible=active&&value.commentaryAudible===true;
    if(audible!==commentaryAudible){commentaryAudible=audible;void Promise.resolve(getMusic()).then(music=>music?.setCommentaryActive(commentaryAudible));}
    const playing=!!(value.replaying||value.running&&!value.paused);
    musicPlaying=playing;
    if(playing&&musicMode==='auto'&&!autoMusicStarted)restartAutoMusic();
    if($('arenaMode').value==='replay'&&value.mode==='replay'&&value.recordedConfiguration)try{const recorded=arenaOverrides(value.recordedConfiguration);for(const [id,key] of [['arenaTarget','targetScore'],['arenaDifficulty','difficulty'],['arenaDepth','depth'],['arenaFormat','challenge'],['arenaPieces','pieces'],['arenaSeed','seed']])$(id).value=recorded[key];}catch{/* Reject malformed record metadata. */}
    if(value.camera)cameraControls.update(value.camera);
    $('arenaStatus').textContent=value.paused&&!value.suspended?'PAUSED · Moves and new decisions held; in-flight requests and time caps continue.':value.status;
    $('arenaReplayStatus').textContent=String(value.replayStatus||'').slice(0,600);
    $('arenaSeek').max=value.rounds;$('arenaSeek').value=value.round;
    $('arenaPosition').textContent=value.round+' / '+value.rounds;
    if(broker.active)ledgerCalls=broker.active.ledger.snapshot().calls;
    else if(value.mode!=='replay' && broker.lastUsage?.id===value.matchId)ledgerCalls=broker.lastUsage.calls;
    $('arenaStats').textContent='Provider requests dispatched: '+ledgerCalls+'\n\n'+(value.players||[]).map(p=>{
      const history=Array.isArray(p.connections)?p.connections.slice(-6).map(event=>'Round '+event.round+' · '+event.event):[];
      return [p.id+' · '+p.provider+' / '+p.model,'Score '+p.score+' · placements '+p.pieces+' · clear units '+p.lines+' · tokens '+(p.tokens??'not reported'),...history].join('\n');
    }).join('\n\n').slice(0,2200);
    if(value.finished && broker.active?.id===value.matchId)broker.stop();
    const replay=$('arenaMode').value==='replay';
    if(replay)$('arenaMatchModeLabel').textContent=matchModeLabel('replay');
    if(value.preferences){$('arenaCommentary').value=value.preferences.commentary;$('arenaEffects').checked=value.preferences.effects;}
    if(value.recordingMode!==undefined)$('arenaPlaybackMode').value=value.recordingMode?'recording':'normal';
    $('arenaRecordingStart').disabled=!value.canReplay||value.running;
    $('arenaContextPlay').disabled=!channel||(replay&&!value.canReplay)||(value.suspended&&!value.canContinue);$('arenaContextPlay').textContent=value.suspended?'Play / Continue':replay?(value.replaying?'Pause':'Play'):(value.running?(value.paused?'Resume':'Pause'):'Start');
    controls();
  };
  const dispose=()=>{operation++;broker.stop();channel?.cleanup();channel=null;state={};scoreFrames=null;scoreHistoryRequest=null;busy=false;cameraControls.setEnabled(false);controls();};
  const command=async(method,payload={})=>{
    if(!channel)throw frameError({code:'NOT_READY'});
    return channel.request(method,payload);
  };
  const invoke=(method,payload={})=>{
    if(['play','restart','seek'].includes(method)){ledgerCalls=0;$('arenaMode').value='replay';controls();}
    return command(method,payload).catch(error);
  };
  const stopMatch=async()=>{
    const owner=broker.active;
    try{await command('stop');}finally{if(broker.active===owner)broker.stop();}
  };
  const seekRound=round=>void invoke('seek',{round});
  function loadScoreHistory(){
    const request=command('exportReplay');
    const attempt=operation;
    scoreHistoryRequest=request;
    void request.then(record=>{
      if(attempt===operation&&!scoreFrames)scoreFrames=replayRace(record,{collectFrames:true}).frames;
    }).catch(()=>{}).finally(()=>{if(scoreHistoryRequest===request)scoreHistoryRequest=null;});
  }
  frame.addEventListener('load',()=>{
    dispose();loaded=true;
    frame.contentWindow.postMessage({protocol:ARENA_FRAME_PROTOCOL,kind:'hello'},url.origin);
  });
  const handshake=event=>{
    if(!loaded || channel || event.source!==frame.contentWindow || event.origin!==url.origin || event.data?.protocol!==ARENA_FRAME_PROTOCOL || event.data.kind!=='ready' || Object.keys(event.data).sort().join(',')!=='kind,protocol')return;
    try{const actual=new URL(frame.contentWindow.location.href);if(actual.origin!==url.origin||actual.pathname!==url.pathname)return;}catch{return;}
    const session=generation();
    channel=new ArenaFrameChannel({local:window,peer:frame.contentWindow,origin:url.origin,session,prefix:'p',
      handlers:{recoverDecision:(payload,context)=>broker.recover(payload,context),decision:async(payload,context)=>{
        const owner=broker.active,side=owner?.snapshot.players[['A','B'].indexOf(payload?.side)]?.sourceSide;
        try {
          const result=await broker.decide(payload,context);
          if(broker.active===owner&&side)try{apiSettings.setStatus(side,'MODEL READY');}catch{/* Settings may have navigated. */}
          return result;
        } catch(reason){
          if(broker.active===owner&&side)try{apiSettings.setStatus(side,REQUEST_STATUSES[reason.code]||'ERROR');}catch{/* Status does not authorize requests. */}
          throw reason;
        }
      }},
      onEvent:(name,payload)=>{if(name==='state')consume(payload);}});
    frame.contentWindow.postMessage({protocol:ARENA_FRAME_PROTOCOL,kind:'init',session},url.origin);
    void command('presentation',{active}).catch(error);
    void command('preferences',preferences()).catch(error);
    controls();$('arenaStatus').textContent='OFFLINE · Ready for practice. No provider requests.';
    placeGraph();
    if($('arenaMode').value==='live')previewMatch();
    if(demoPending){
      demoPending=false;
      const demoChannel=channel;
      void (async()=>{
        const depth=query.get('depth')==='2'?2:1;
        const file=depth===2?'panis-ludi-demo-depth2.json':'panis-ludi-race.json';
        const response=await fetch(new URL('../../arena/replays/'+file,import.meta.url));
        if(!response.ok)throw Error('NOT_READY');
        const record=importMatchExport(await response.json()).recording;
        if(channel!==demoChannel||!active)return;
        $('arenaMode').value='replay';
        const demoPreferences={...preferences(),commentary:'video'};
        await command('recordingMode',{enabled:true});
        await loadRecord(record);
        await command('preferences',demoPreferences);
        await command('camera',{op:'options',settings:{profile:'arena',autoRotate:true,autoZoom:true,eventFocus:true}});
        if(playOnLoad&&active&&channel===demoChannel)await command('recordingStart',{muted:true});
      })().catch(error);
    }
  };
  window.addEventListener('message',handshake);
  const options=()=>arenaOverrides({challenge:$('arenaFormat').value,depth:Number($('arenaDepth').value),pieces:Number($('arenaPieces').value),seed:$('arenaSeed').value.trim(),targetScore:$('arenaFormat').value==='fixed-placement'?1000:Number($('arenaTarget').value),difficulty:$('arenaDifficulty').value});
  const previewMatch=()=>{
    if(busy||state.running)return;
    const mode=$('arenaMode').value,liveKind=$('arenaLiveKind').value,strategy=$('arenaStrategy').value;
    $('arenaMatchModeLabel').textContent=matchModeLabel(mode,mode==='live'?snapshotMatch(readSettings(),liveKind).players:[]);
    controls();
    if(!active||!channel||mode==='replay')return;
    try {
      const settings={...readSettings(),...options()};
      const snapshot=mode==='live'?snapshotMatch(settings,liveKind):practiceMatch(settings,strategy);
      void invoke('configure',{mode,strategy,liveKind,matchId:generation(),snapshot:publicMatchSnapshot(snapshot)});
    } catch(reason){error(reason);}
  };
  const startMatch=async()=>{
    if(busy||state.running||!channel)return;
    restartAutoMusic();
    const attempt=++operation;busy=true;controls();
    try {
      if(!panelLayout.arenaActive)panelLayout.setActiveView('arena');
      const arena=options(),mode=$('arenaMode').value,liveKind=$('arenaLiveKind').value;let matchId=generation();
      ledgerCalls=0;scoreFrames=null;
      let snapshot;
      if(mode==='live'&&!EDITION.liveArena)throw Error('PUBLIC_DISABLED');
      if(mode==='live') {
        const session=await apiSettings.createSession({mode:liveKind,arena});
        if(attempt!==operation || !active){session.adapters.forEach(a=>a?.clearCredentials?.());return;}
        snapshot=session.snapshot;matchId=session.matchId||matchId;broker.open(matchId,session);
      } else snapshot=practiceMatch({...readSettings(),...arena},$('arenaStrategy').value);
      await command('configure',{mode,strategy:$('arenaStrategy').value,liveKind,matchId,snapshot:publicMatchSnapshot(snapshot)});
      if(attempt!==operation)return;
      await command('start',{matchId});
    } catch(reason){if(attempt===operation){broker.stop();error(reason);}} finally {if(attempt===operation){busy=false;controls();}}
  };
  $('arenaRecordingView').addEventListener('click',()=>recordingView.set(!recordingView.active));
  $('arenaRecordingFullscreen').addEventListener('click',()=>recordingView.fullscreen());
  $('arenaRecordingStart').addEventListener('click',()=>{restartAutoMusic();recordingView.set(true);placeGraph();commentaryStarted=true;$('arenaCommentary').value='video';void invoke('preferences',preferences());void invoke('recordingStart');});
  $('arenaPlaybackMode').addEventListener('change',()=>void invoke('recordingMode',{enabled:$('arenaPlaybackMode').value==='recording'}));
  const contextPlay=()=>{
    if($('arenaMode').value==='replay'){
      if(state.replaying)void invoke('pause');
      else {
        if(state.round===0||state.round===state.rounds)restartAutoMusic();
        if(state.recordingMode&&!commentaryStarted&&state.round===0){commentaryStarted=true;void invoke('recordingStart');}
        else void invoke('play');
      }
    }else if(state.running)void invoke(state.paused?'resumeMatch':'pauseMatch');
    else void startMatch();
  };
  $('arenaContextPlay').addEventListener('click',contextPlay);
  function restartReplay(){
    restartAutoMusic();
    if(state.recordingMode&&!commentaryStarted){commentaryStarted=true;void invoke('recordingStart');}
    else void invoke('restart');
  }
  restart.addEventListener('click',()=>{if($('arenaMode').value==='replay')restartReplay();else $('arenaMatchRestart').click();});
  $('arenaContextRestart').addEventListener('click',()=>restart.click());
  const developer=$('arenaControlsToggle');developer.classList.add('arena-developer');$('arenaDeveloperFooter').append(developer);
  $('arenaStart').addEventListener('click',startMatch);
  $('toolbarArenaPause').addEventListener('click',contextPlay);
  for(const [id,direction] of [['toolbarArenaReplay',-1],['toolbarArenaNext',1]])$(id).addEventListener('click',()=>void invoke('scoreSeek',{direction}));
  $('arenaMatchPause').addEventListener('click',()=>void invoke('pauseMatch'));
  $('arenaMatchResume').addEventListener('click',()=>void invoke('resumeMatch'));
  $('arenaAuthorizeContinuation').addEventListener('click',()=>void invoke('authorizeContinuation'));
  $('arenaOpenSavedCheckpoint').addEventListener('click',async()=>{
    try {await command('openSavedCheckpoint');$('arenaMode').value='replay';controls();}
    catch{$('arenaReplayStatus').textContent='Saved gameplay could not be opened.';}
  });
  $('arenaMatchRestart').addEventListener('click',async()=>{if(busy)return;operation++;busy=true;controls();try{await stopMatch();state.running=false;}catch(reason){error(reason);busy=false;controls();return;}busy=false;await startMatch();});
  for(const id of ['arenaEffects','arenaCommentary'])$(id).addEventListener('change',()=>{const value=preferences();try{localStorage.setItem(preferenceKey,JSON.stringify(value));}catch{/* Private browsing may block storage. */}if(channel)void invoke('preferences',value);});
  $('arenaStop').addEventListener('click',()=>{operation++;busy=false;void stopMatch().catch(error);controls();});
  $('arenaConfigure').addEventListener('click',()=>panelLayout.setActiveView('api'));
  $('arenaControlsToggle').addEventListener('click',async()=>{if(document.fullscreenElement)await document.exitFullscreen();panelLayout.setActiveView('arena');$('settingsButton').click();});
  for(const id of ['arenaMode','arenaStrategy','arenaLiveKind'])$(id).addEventListener('change',()=>{
    if(channel)void invoke('pause');
    previewMatch();
  });
  const refreshSavedMatch=event=>{if(event.key===SETTINGS_KEY&&$('arenaMode').value==='live'&&!state.canExport)previewMatch();};
  window.addEventListener('storage',refreshSavedMatch);
  for(const id of ['arenaTarget','arenaDepth','arenaDifficulty','arenaPieces','arenaSeed'])$(id).addEventListener('change',controls);
  $('arenaFormat').addEventListener('change',()=>{const max=$('arenaFormat').value==='fixed-placement'?12:500;$('arenaPieces').max=max;$('arenaPieces').value=Math.min(max,Number($('arenaPieces').value));controls();});
  $('arenaPlay').addEventListener('click',contextPlay);
  $('arenaPause').addEventListener('click',()=>void invoke('pause'));
  $('arenaRestart').addEventListener('click',restartReplay);
  $('arenaSeek').addEventListener('input',()=>seekRound(Number($('arenaSeek').value)));
  $('arenaPace').addEventListener('change',()=>void invoke('pace',{milliseconds:Number($('arenaPace').value)}));
  $('arenaImport').addEventListener('change',async event=>{
    if(busy||state.running)return;
    busy=true;controls();const attempt=++operation;
    try {
      const file=event.target.files?.[0];if(!file||file.size>20000000)throw Error('BAD_PAYLOAD');
      const input=JSON.parse(await file.text());
      const record=importMatchExport(input).recording;
      if(attempt!==operation)return;
      broker.stop();ledgerCalls=0;await loadRecord(record);if(attempt===operation)$('arenaMode').value='replay';
      await archivePlayedGame(input).catch(()=>{$('arenaReplayStatus').textContent='Replay loaded. Played Games storage is unavailable.';});
    } catch{ $('arenaReplayStatus').textContent='Replay rejected: invalid or inconsistent local record.'; }
    finally{event.target.value='';if(attempt===operation){busy=false;controls();}}
  });
  $('arenaExport').addEventListener('click',async()=>{
    try {
      const record=await command('exportReplay');replayRace(record);
      downloadMatchExport(record,{legacy:true});
    } catch(reason){error(reason);}
  });
  $('arenaExportMatchReport').addEventListener('click',async()=>{try{downloadMatchExport(await command('exportReplay'));}catch(reason){error(reason);}});
  $('music-settings-container').addEventListener('tetrais-panel-view',event=>{
    const wasActive=active;active=event.detail.arenaActive??event.detail.view==='arena';stage.hidden=!active;stage.parentElement.classList.toggle('arena-active',active);
    if(active){
      for(const button of document.querySelectorAll('#controlGrid .pauseButton,#settingsRestartButton,#tutorialRestartButton,#controlGrid .duel-entry-button')){
        if(!gameButtons.has(button))gameButtons.set(button,button.disabled);button.disabled=true;
      }
    }else{for(const [button,disabled]of gameButtons)button.disabled=disabled;gameButtons.clear();}
    if(active){if(!wasActive){onOpen();$('settingsButton').click();}if(!frame.hasAttribute('src'))frame.src=url.href;else if(channel)void invoke('presentation',{active:true});}
    else {recordingView.set(false);operation++;busy=false;if(!state.suspended)broker.stop();commentaryAudible=false;autoMusicStarted=false;void Promise.resolve(getMusic()).then(music=>{music?.setCommentaryActive(false);if(!active&&musicMode==='auto')music?.pause();});if(channel){if(!state.suspended)void invoke('stop');void invoke('presentation',{active:false});}controls();}
    placeGraph();
  });
  window.addEventListener('pagehide',()=>{panelVisibility.disconnect();document.removeEventListener('fullscreenchange',placeGraph);recordingView.destroy();dispose();window.removeEventListener('storage',refreshSavedMatch);window.removeEventListener('message',handshake);});
  const saved=readSettings();$('arenaFormat').value=saved.challenge==='fixed-placement'?'fixed-placement':'race-1000';
  $('arenaTarget').value=saved.targetScore;$('arenaDifficulty').value=saved.difficulty;
  $('arenaDepth').value=saved.depth;$('arenaPieces').value=saved.pieces;$('arenaSeed').value=saved.seed;
  if(!EDITION.liveArena){$('arenaMode').querySelector('option[value="live"]')?.remove();if($('arenaMode').value==='live')$('arenaMode').value='practice';$('arenaConfigure').hidden=true;}
  controls();
  if(demo||query.get('panel')==='arena')queueMicrotask(()=>{graphOpen=panelLayout.desktop;panelLayout.setActiveView('arena');});
  return Object.freeze({
    selectLive:()=>{
      if(!EDITION.liveArena||busy||state.running)return;
      $('arenaMode').value='live';
      previewMatch();
    },
    stop:()=>stopMatch().catch(error),
    scoreContext:()=>state.mode==='replay'&&scoreFrames?.[state.round]?{frames:scoreFrames,round:state.round,players:state.players.map(({id,name,model})=>({name:id+' · '+(name||model)})),seek:seekRound}:null,
    loadReplay:async record=>{panelLayout.setActiveView('arena');$('arenaMode').value='replay';if(!channel)await new Promise((resolve,reject)=>{const began=Date.now(),timer=setInterval(()=>{if(channel){clearInterval(timer);resolve();}else if(Date.now()-began>10000){clearInterval(timer);reject(Error('Arena preview is not ready'));}},50);});await loadRecord(record);controls();}
  });
}
