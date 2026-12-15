import { validateCameraView } from '../render/camera-framing.js';

export function initializeCameraControls(container,{onCommand,onFullscreen,profile=true,autoZoom=true}={}) {
  const fieldset=document.createElement('fieldset');fieldset.className='camera-controls';fieldset.disabled=true;
  fieldset.innerHTML='<legend>Camera</legend><div class="camera-options">'+
    '<label data-camera-profile>Profile<select data-camera-option="profile"><option value="play">PLAY</option><option value="arena">ARENA</option></select></label>'+
    '<label data-camera-side>View<select data-camera-select><option value="0">A / Player</option><option value="1">B / Opponent</option></select></label>'+
    '<label data-camera-sync><input type="checkbox" data-camera-option="sync"> Sync view</label>'+
    '<label data-camera-autozoom><input type="checkbox" data-camera-option="autoZoom" checked> Auto Zoom</label>'+
    '<label><input type="checkbox" data-camera-option="autoRotate"> Auto Rotation</label>'+
    '<label data-camera-event><input type="checkbox" data-camera-option="eventFocus"> Auto Focus</label></div>'+
    '<div class="camera-quick"></div><details class="camera-advanced"><summary>More camera commands</summary><div class="camera-board-actions" hidden></div><div class="camera-actions"></div></details><output class="camera-status">Waiting for a board</output>'+
    '<details class="camera-help"><summary>Rendering statistics</summary><output class="camera-performance"></output></details>';
  container.append(fieldset);const disposers=[];let side=0;
  const listen=(node,type,callback)=>{node.addEventListener(type,callback);disposers.push(()=>node.removeEventListener(type,callback));};
  const send=async value=>{try{const result=await onCommand(value);if(result)update(result);}catch{fieldset.querySelector('.camera-status').textContent='Camera controls unavailable';}};
  const actions=[['left','←','Orbit left'],['right','→','Orbit right'],['up','↑','Orbit up'],['down','↓','Orbit down'],['zoom-in','+','Zoom in'],['zoom-out','−','Zoom out'],['focus-up','↥','Focus up'],['focus-down','↧','Focus down'],['stack','◎','Focus stack'],['balanced','▣','Balanced view'],['reset','↺','Reset view']];
  for(const [action,symbol,label]of actions){const button=document.createElement('button');button.type='button';button.dataset.cameraAction=action;button.textContent=symbol;button.title=label;button.setAttribute('aria-label',label);fieldset.querySelector(action==='reset'?'.camera-quick':'.camera-actions').append(button);listen(button,'click',()=>void send({op:'action',action,side}));}
  const boardActions=fieldset.querySelector('.camera-board-actions');
  const actionHome=document.createComment('Camera board controls position');
  boardActions.before(actionHome);
  let held=null;
  const stopHold=()=>{
    if(!held)return;
    const previous=held;held=null;
    void send({op:'hold',action:null,side:previous.side});
  };
  listen(window,'blur',stopHold);
  disposers.push(stopHold);
  for(const [index,name] of ['A','B'].entries()){
    const row=document.createElement('div');row.className='camera-actions';
    const label=document.createElement('span');label.textContent=name;row.append(label);
    for(const action of ['left','right','zoom-in','reset','zoom-out']){
      const [,symbol,title]=actions.find(entry=>entry[0]===action);
      const button=document.createElement('button');button.type='button';button.dataset.cameraAction=action;
      button.textContent=symbol;button.title=name+' · '+title;button.setAttribute('aria-label',button.title);
      const run=()=>void send({op:'action',action,side:index});
      if(action!=='reset'){
        listen(button,'pointerdown',event=>{
          if(event.button!==0)return;
          stopHold();button.setPointerCapture(event.pointerId);
          held={side:index,pointerId:event.pointerId};
          void send({op:'hold',action,side:index});
        });
        for(const type of ['lostpointercapture','pointerup','pointercancel'])listen(button,type,event=>{if(held?.pointerId===event.pointerId)stopHold();});
      }
      listen(button,'click',event=>{if(action==='reset'||event.detail===0)run();});
      row.append(button);
    }
    boardActions.append(row);
  }
  if(onFullscreen){const button=document.createElement('button');button.type='button';button.dataset.cameraFullscreen='';button.textContent='⛶';button.title='Fullscreen';button.setAttribute('aria-label','Fullscreen');fieldset.querySelector('.camera-quick').append(button);listen(button,'click',async()=>{try{await onFullscreen();}catch{fieldset.querySelector('.camera-status').textContent='Use your browser fullscreen control';}});}
  for(const input of fieldset.querySelectorAll('[data-camera-option]'))listen(input,'change',()=>void send({op:'options',settings:{[input.dataset.cameraOption]:input.type==='checkbox'?input.checked:input.value}}));
  listen(fieldset.querySelector('[data-camera-select]'),'change',event=>{side=Number(event.target.value);void send({op:'select',side});});
  if(!profile){fieldset.querySelector('[data-camera-profile]').hidden=true;fieldset.querySelector('[data-camera-event]').hidden=true;}
  if(!autoZoom)fieldset.querySelector('[data-camera-autozoom]').hidden=true;
  function update(state) {
    try{if(!state||!Array.isArray(state.views)||state.views.length<1||state.views.length>2||!state.views.every(view=>validateCameraView(view))||!Number.isInteger(state.side)||state.side<0||state.side>=state.views.length)throw Error();}catch{return;}
    fieldset.disabled=false;side=state.side;
    for(const button of boardActions.querySelectorAll('button'))button.disabled=false;
    for(const input of fieldset.querySelectorAll('[data-camera-option]')){const value=state[input.dataset.cameraOption];if(input.type==='checkbox')input.checked=!!value;else input.value=value;}
    fieldset.querySelector('[data-camera-select]').value=String(side);
    fieldset.querySelector('[data-camera-side]').hidden=state.views.length<2;fieldset.querySelector('[data-camera-sync]').hidden=state.views.length<2;
    boardActions.hidden=state.views.length<2||state.sync;
    fieldset.classList.toggle('camera-separate',!boardActions.hidden);
    fieldset.querySelector('[data-camera-option="eventFocus"]').disabled=state.profile!=='arena';
    fieldset.querySelector('.camera-status').textContent=(state.sync&&state.views.length>1?'Synchronized':state.views.length>1?'Independent · view '+['A','B'][side]:'Single view')+(state.manual?' · Manual priority':'');
    fieldset.querySelector('.camera-performance').textContent=(state.performance||[]).map((p,index)=>['A','B'][index]+': '+p.frames+' frames · '+p.drawCalls+' draws · '+p.triangles+' triangles · '+Number(p.cpuMs||0).toFixed(2)+' ms CPU render submission').join('\n');
  }
  return Object.freeze({
    update,
    placeBoardActions(host){
      if(host&&boardActions.parentElement!==host){stopHold();host.prepend(boardActions);}
      if(!host&&boardActions.previousSibling!==actionHome){stopHold();actionHome.after(boardActions);}
    },
    setEnabled:value=>{if(!value)stopHold();fieldset.disabled=!value;for(const button of boardActions.querySelectorAll('button'))button.disabled=!value;},
    destroy:()=>{disposers.forEach(dispose=>dispose());boardActions.remove();fieldset.remove();}
  });
}

export function initializeGameCameraPanel(getManager) {
  const container=document.getElementById('gameCameraControls');
  const controls=initializeCameraControls(container,{profile:false,autoZoom:false,onCommand:value=>getManager()?.command(value),onFullscreen:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()});
  const update=()=>{const manager=getManager();if(!manager||manager.destroyed){controls.setEnabled(false);return;}const state=manager.snapshot();controls.update(state);const auto=document.getElementById('autoZoomToggle');if(auto)auto.checked=state.autoZoom;};
  window.addEventListener('tetrais-camera-change',update);window.addEventListener('pagehide',()=>{window.removeEventListener('tetrais-camera-change',update);controls.destroy();},{once:true});update();
}
