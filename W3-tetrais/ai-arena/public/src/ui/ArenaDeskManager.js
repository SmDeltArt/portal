import {readSettings,saveConfiguration} from '../../arena/settings/match-configuration.js';
import {SettingsHelpManager} from '../SettingsHelpManager.js';
import {SETTINGS_HELP} from '../settings-help-data.js';
import {ArenaRecordingView} from './ArenaRecordingManager.js';

// Reparents existing controls rather than cloning them: all original listeners and IDs survive.
export function initializeArenaDesk({get,transport,onRecordingStart,onRecordingMode,onMatchSettings,onRecordingView,onStep,onDemoDepth}){
  const main=document.querySelector('main'),boards=document.querySelector('.boards'),header=main.querySelector('header');
  main.classList.add('arena-workspace');header.classList.add('arena-broadcast-heading');
  const playfield=document.createElement('section');playfield.className='arena-playfield';playfield.setAttribute('aria-label','Arena boards and commentator');
  boards.before(playfield);playfield.append(boards);
  const panel=document.createElement('aside');panel.className='arena-control-panel';panel.setAttribute('aria-label','Arena Control Panel');
  const icon = (action, symbol, label) =>
    '<button type="button" class="settings-action-button" data-action="'+action+'" aria-label="'+label+'" title="'+label+'"><i class="fa-solid fa-'+symbol+'" aria-hidden="true"></i></button>';
  panel.innerHTML=`<div class="arena-panel-heading"></div>
    <nav class="arena-desk-toolbar" aria-label="Arena Control Panel">
      ${icon('play','play','Start')}${icon('settings','gear','Arena Settings')}${icon('score','trophy','Arena Score')}
      ${icon('restart','rotate-right','Restart')}${icon('recording','video','Recording View')}${icon('fullscreen','expand','Fullscreen')}<div data-slot="stop"></div>
    </nav>
    <div data-slot="status"></div>
    <section class="arena-desk-settings" aria-label="Arena settings">
      <section id="musicSettings" class="audio-card" aria-label="Music">
        <div class="music-playback-controls">
          <span id="musicPlaylistLabel">Music</span>
          <button type="button" id="tutorialMusicButton" aria-label="Play music" disabled><i class="fa-solid fa-play" aria-hidden="true"></i></button>
          <button type="button" id="musicNextButton" aria-label="Next selected track" disabled><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>
          <span data-help-for="musicTrack"></span>
        </div>
        <div id="musicTrack" role="group" aria-labelledby="musicPlaylistLabel"></div>
        <p id="musicStatus" role="status">Music paused</p><p id="musicError" role="status"></p>
        <div class="arena-desk-setting"><label for="volumeControl">Music volume</label><input id="volumeControl" type="range" min="0" max="1" step=".01" value=".2"><span data-help-for="volumeControl"></span></div>
        <audio id="backgroundMusic" preload="metadata"></audio>
      </section>
      <details class="arena-settings-group" data-group="commentary" open><summary>Commentary and Sound</summary><div data-slot="commentary"></div><div id="commentatorDesk"></div></details>
      <details class="arena-settings-group" data-group="match"><summary>Match</summary><div data-slot="mode"></div><div data-slot="match"></div></details>
      <details class="arena-settings-group" data-group="replay" open><summary>Replay</summary>
        <button type="button" data-action="sound-start">Start replay with sound</button>
        <div class="arena-replay-actions" data-slot="replay-actions"></div>
        <div data-slot="replay"></div><label>Playback<select id="arenaDeskPacing" data-action="pacing"><option value="normal">Normal replay</option><option value="recording">Recording · wait for commentary</option></select></label>
      </details>
      <details class="arena-settings-group" data-group="presentation"><summary>Display and Camera</summary>
        <label class="arena-toggle"><input type="checkbox" id="arenaMinimumView"> Minimum display</label>
        <div data-slot="presentation"></div><div id="arenaCameraDesk"></div>
      </details>
      <div data-slot="diagnostics"></div>
    </section>
    <section class="score-graph-card" id="scoreGraphPanel" aria-label="Arena Score" hidden>
      <header><h2>Arena Score</h2><span data-help-for="scoreGraphPanel"></span></header>
      <div class="score-log-options"><label>Metric<select id="scoreLogMetric"><option value="score">Score</option><option value="lines">Clear units</option><option value="pieces">Placements</option></select></label><button id="scoreLogMotion" type="button" aria-label="Toggle chart animation" aria-pressed="true" title="Toggle chart animation">◉</button></div>
      <div id="scoreLogTotals"></div><svg id="scoreLogChart" viewBox="0 0 360 190" role="img" aria-label="Arena score history"></svg>
      <label class="score-log-scrub">Inspect<input id="scoreLogScrub" type="range" min="0" max="0" value="0"></label>
      <output id="scoreLogReadout"></output><p id="scoreLogOrigin"></p>
    </section>
    <div class="arena-legacy-actions" hidden></div>`;
  panel.querySelector('.arena-panel-heading').append(header.querySelector('.arena-brand'));
  main.append(panel);
  const move=(slot,node)=>{if(node)panel.querySelector('[data-slot="'+slot+'"]').append(node);};
  move('mode',get('mode').parentElement);move('stop',get('stop'));move('status',get('status'));
  for(const id of ['practiceChoice','liveChoice','configSummary','settingsLink'])move('match',get(id));
  const playReplay=get('playReplay'),pauseReplay=get('pauseReplay');
  playReplay.textContent='Play replay';
  pauseReplay.textContent='Pause replay';
  move('replay-actions',playReplay);
  move('replay-actions',pauseReplay);
  move('replay',get('replayRound').closest('.replay-timeline'));
  for(const id of ['importReplay','replayPace'])move('replay',get(id).parentElement);
  for(const id of ['export','exportMatchReport'])move('replay',get(id));
  move('presentation',get('presentationEffects').parentElement);
  const lighting=document.createElement('label');lighting.className='arena-toggle';lighting.innerHTML='<input type="checkbox" id="standaloneModelLighting" checked> Model lighting';move('presentation',lighting);
  move('commentary',get('presentationCommentary').parentElement);
  move('diagnostics',get('advancedResults'));
  const extra=document.createElement('details');extra.innerHTML='<summary>Import and export</summary>';panel.querySelector('[data-slot="replay"]').append(extra);
  for(const node of [get('importReplay').parentElement,get('export'),get('exportMatchReport')])extra.append(node);
  const advanced=document.createElement('details');advanced.innerHTML=`<summary>Advanced Match Settings</summary><div class="arena-fields"><label>Format<select data-setting="challenge"><option value="race-1000">Race to target</option><option value="fixed-placement">Fixed placement</option></select></label><label>Target score<input data-setting="targetScore" type="number" min="100" max="100000" step="100"></label><label>Depth<input data-setting="depth" type="number" min="1" max="10"></label><label>Difficulty<select data-setting="difficulty"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></label><label>Placement cap<input data-setting="pieces" type="number" min="1" max="500"></label><label>Seed<input data-setting="seed" maxlength="60"></label></div>`;
  move('match',advanced);const matchInputs=[...advanced.querySelectorAll('[data-setting]')],saved=readSettings();
  for(const input of matchInputs){input.value=saved[input.dataset.setting];input.addEventListener('change',()=>{
    const next={...readSettings()};for(const field of matchInputs)next[field.dataset.setting]=field.type==='number'?Number(field.value):field.value;
    saveConfiguration(next);onMatchSettings();
  });}
  const legacy=panel.querySelector('.arena-legacy-actions');
  for(const id of ['start','pauseMatch','resumeMatch','restartMatch','restartReplay','fullscreen'])legacy.append(get(id));
  for(const node of main.querySelectorAll(':scope>.arena-toolbar,:scope>.replay-timeline,:scope>footer'))node.remove();
  const pinned = document.createElement('div');
  pinned.className = 'arena-panel-pinned';
  pinned.append(...panel.querySelectorAll('.arena-panel-heading,.arena-desk-toolbar,[data-slot="status"]'));
  const settings = document.createElement('div');
  settings.className = 'arena-panel-settings';
  settings.append(...panel.children);
  panel.append(pinned, settings);

  const mobile = document.createElement('nav');
  mobile.className = 'arena-mobile-controls';
  mobile.setAttribute('aria-label', 'Arena mobile controls');
  mobile.innerHTML = `<div class="arena-mobile-row">
    ${icon('previous','backward-step','Previous score')}${icon('play','play','Play')}${icon('next','forward-step','Next score')}
    <output class="arena-mobile-round"></output>
    <select aria-label="Demo depth" data-action="depth" hidden><option value="1">Depth 1</option><option value="2">Depth 2</option></select>
    ${icon('settings','gear','Arena Settings')}
  </div><div class="arena-mobile-row">
    ${icon('previous-track','chevron-left','Previous music track')}
    <select aria-label="Music track" data-action="track" disabled></select>
    ${icon('next-track','chevron-right','Next music track')}
    <button type="button" data-action="music-mode" disabled>Music off</button>
    <button type="button" data-action="playlist">Playlist</button>
  </div>`;
  main.insertBefore(mobile,panel);
  const mobileAction = key => mobile.querySelector('[data-action="'+key+'"]');
  const mobileSettings = mobileAction('settings');
  const settingsPage = panel.querySelector('.arena-desk-settings');
  const scorePage = panel.querySelector('#scoreGraphPanel');
  const settingsButton = panel.querySelector('[data-action="settings"]');
  const scoreButton = panel.querySelector('[data-action="score"]');
  function selectPage(score) {
    panel.classList.add('arena-mobile-open');
    mobileSettings.setAttribute('aria-expanded','true');
    settingsPage.hidden = score;
    scorePage.hidden = !score;
    settingsButton.setAttribute('aria-pressed',String(!score));
    scoreButton.setAttribute('aria-pressed',String(score));
    settings.scrollTop = 0;
  }
  selectPage(false);
  panel.classList.remove('arena-mobile-open');
  mobileSettings.setAttribute('aria-expanded','false');
  mobileSettings.addEventListener('click',() => {
    const open = !panel.classList.contains('arena-mobile-open');
    panel.classList.toggle('arena-mobile-open',open);
    mobileSettings.setAttribute('aria-expanded',String(open));
    if(open)selectPage(false);
  });
  const minimum = panel.querySelector('#arenaMinimumView');
  minimum.checked = localStorage.getItem('tetrais:arena:minimal-display') === 'true';
  const display = () => {
    main.classList.toggle('arena-minimum-view',minimum.checked);
    localStorage.setItem('tetrais:arena:minimal-display',String(minimum.checked));
  };
  minimum.addEventListener('change',display);
  display();

  const help = [
    ['mode','Mode',get('settingsLink')?'Choose offline practice, a configured live match, or replay.':'Choose offline practice or replay.'],
    ['liveKind','Live match','Choose human or local pilot controls for the live side.'],
    ['practiceStrategy','Local opponents','Select the local pilot pairing.'],
    ['replayRound','Round','Seek to a validated round. Seeking pauses commentary.'],
    ['replayPace','Playback speed','Sets the pace between recorded actions.'],
    ['arenaDeskPacing','Playback','Recording waits for each applicable commentator clip to finish.'],
    ['presentationCommentary','Commentary','Choose captions or video. Enable commentary audio separately.'],
    ['panisVolume','Cyborg volume','Sets the Cyborg MP4 volume separately from the soundtrack.'],
    ['arenaMinimumView','Minimum display','Keep the competitor names and scores and hide secondary HUD details.'],
    ['standaloneModelLighting','Model lighting','Toggle lighting that identifies each model.'],
    ['presentationEffects','Visual effects','Toggle the visual event effects.'],
    ['scoreGraphPanel','Arena Score','Inspect scores, clear units or placements through the current round.']
  ].map(([id,label,summary]) => ({id,label,summary,group:'Arena',state:'working',def:'',modes:'Arena'}));
  for (const [index,input] of matchInputs.entries()) {
    input.id='arenaDeskMatch'+index;
    help.push({id:input.id,label:input.parentElement.firstChild.textContent.trim(),summary:'Sets the configuration for the next local practice match.',group:'Match',state:'working',def:'',modes:'Practice'});
  }
  function mountHelp(){
    const cameraHelp=[
      ['[data-camera-option="profile"]','Profile','Switch between the Play and Arena camera profiles.'],
      ['[data-camera-select]','View','Choose which board the manual camera controls affect.'],
      ['[data-camera-option="sync"]','Sync view','Apply camera movements to both boards.'],
      ['[data-camera-option="autoZoom"]','Auto Zoom','Keep the visible pieces framed as stacks grow.'],
      ['[data-camera-option="autoRotate"]','Auto Rotation','Rotate the board automatically.'],
      ['[data-camera-option="eventFocus"]','Auto Focus','Frame events automatically in the Arena profile.']
    ];
    for (const [index,[selector,label,summary]] of cameraHelp.entries()) {
      const control=panel.querySelector(selector);
      if(!control)continue;
      control.id='arenaDeskCamera'+index;
      help.push({id:control.id,label,summary,group:'Camera',state:'working',def:'',modes:'Arena'});
    }
    const items = [...SETTINGS_HELP.filter(item=>['musicTrack','volumeControl'].includes(item.id)),...help];
    for(const {id} of help){
      const label = panel.querySelector('#'+id)?.closest('label');
      if(!label)continue;
      const row=document.createElement('div');
      row.className='arena-help-row';
      label.before(row);
      const slot=document.createElement('span');
      slot.dataset.helpFor=id;
      row.append(label,slot);
    }
    new SettingsHelpManager({root:panel,items});
  }
  const view=new ArenaRecordingView(main,{onChange:active=>{
    onRecordingView(active);
    if(active)for(const group of panel.querySelectorAll('.arena-settings-group[data-group]'))group.open=['replay','commentary'].includes(group.dataset.group);
    panel.querySelector('[data-action="recording"]').setAttribute('aria-pressed',String(active));
    const button=panel.querySelector('[data-action="recording"]');
    button.setAttribute('aria-label',active?'Exit Recording View':'Recording View');
    button.title=button.getAttribute('aria-label');
  }});
  const action=(key,fn)=>panel.querySelector('[data-action="'+key+'"]').addEventListener('click',fn);
  const playButtons = [panel.querySelector('[data-action="play"]'),mobileAction('play')];
  let music = null;
  let musicMode = 'off';
  let lastPlaying = false;
  let autoStarted=false,atStart=true;
  function restartMusic(){
    if(musicMode==='auto'){autoStarted=true;music?.restart();}
  }
  function applyMusic(){
    if(musicMode==='on'||musicMode==='auto'&&autoStarted)music?.play();
    else music?.pause();
  }
  for(const button of playButtons)button.addEventListener('click',event=>{if(!lastPlaying&&atStart)restartMusic();transport('play',event.isTrusted);});
  action('restart',event=>{restartMusic();transport('restart',event.isTrusted);});
  action('settings',()=>selectPage(false));
  action('score',()=>selectPage(true));
  action('recording',()=>view.set(!view.active));
  action('fullscreen',()=>view.fullscreen());
  if(onRecordingStart)action('sound-start',event=>{restartMusic();view.set(true);onRecordingStart(event.isTrusted);});
  else {
    panel.querySelector('[data-action="sound-start"]').hidden=true;
    panel.querySelector('[data-action="pacing"]').closest('label').hidden=true;
  }
  mobileAction('previous').addEventListener('click',event=>onStep(-1,event.isTrusted));
  mobileAction('next').addEventListener('click',event=>onStep(1,event.isTrusted));
  mobileAction('depth').addEventListener('change',event=>onDemoDepth(Number(event.target.value)));
  mobileAction('playlist').addEventListener('click',()=>{
    selectPage(false);
    document.getElementById('musicPlaylistLabel').scrollIntoView({block:'nearest'});
  });
  mobileAction('music-mode').addEventListener('click',()=>{
    musicMode={off:'on',on:'auto',auto:'off'}[musicMode];
    autoStarted=musicMode==='auto'&&lastPlaying;
    const button=mobileAction('music-mode');
    button.textContent={off:'Music off',on:'Music on',auto:'A Auto'}[musicMode];
    button.setAttribute('aria-label',button.textContent+' · Cycle soundtrack mode');
    applyMusic();
  });
  panel.querySelector('[data-action="pacing"]').addEventListener('change',event=>onRecordingMode(event.target.value==='recording'));
  return {
    panel,view,mountHelp,
    openRecordingScore(){
      view.set(true);
      selectPage(true);
    },
    musicControls:{picker:mobileAction('track'),previous:mobileAction('previous-track'),following:mobileAction('next-track')},
    connectMusic(controller){
      music=controller;
      mobileAction('music-mode').disabled=!controller;
    },
    setDemoDepth(depth){
      const control=mobileAction('depth');
      control.value=String(depth);
      control.hidden=false;
    },
    update({replay,playing,ready,running,paused,live,round,rounds,commentaryAudible}){
      music?.setCommentaryActive(commentaryAudible);
      for(const field of matchInputs)field.disabled=replay||running;
      const label=replay?(playing?'Pause replay':'Play replay'):(running?(paused?'Resume match':'Pause match'):'Start');
      for(const button of playButtons){
        button.disabled=replay&&!ready;
        if(button.title!==label){
          button.title=label;
          button.setAttribute('aria-label',label);
          button.firstElementChild.className='fa-solid '+(label.startsWith('Pause')?'fa-pause':'fa-play');
        }
      }
      panel.querySelector('[data-action="restart"]').disabled=replay&&!ready;
      get('stop').hidden=!live||!running;
      panel.querySelector('[data-action="sound-start"]').disabled=!ready||running;
      playReplay.disabled=!ready||running||playing;
      pauseReplay.disabled=!playing;
      mobileAction('previous').disabled=!replay||!ready||!round;
      mobileAction('next').disabled=!replay||!ready||round>=rounds;
      mobile.querySelector('.arena-mobile-round').textContent=replay&&ready?round+' / '+rounds:'Arena';
      atStart=replay?round===0||round===rounds:!running;
      lastPlaying=playing||running&&!paused;
      if(lastPlaying&&!autoStarted)restartMusic();
    },
    destroy(){view.destroy();}
  };
}
